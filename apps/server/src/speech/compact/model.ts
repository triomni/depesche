// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-timers -- the ONNX worker thread and its deadline live outside the Effect runtime, like cleanup/runtime.ts.
import * as NodeFSP from "node:fs/promises";
import * as NodeModule from "node:module";
import * as NodeURL from "node:url";
import * as NodeWorkerThreads from "node:worker_threads";

import { rawAsset } from "../../rawAsset.ts";
import { applyLabels, Label } from "./apply.ts";
import { compactLanguage } from "./lexicon.ts";
import { loadTokenizer } from "./tokenizer.ts";

const ORDER = [Label.Keep, Label.Drop, Label.Old, Label.New];
const LABELS = ORDER.length;
const START_TIMEOUT_MS = 20_000;
const RUN_TIMEOUT_MS = 3_000;
/** Pieces per pass. Longer dictations are read sentence group by sentence group. */
const MAX_PIECES = 180;
// How sure the model must be. Below this the speaker's word stays.
const MIN_DROP = 0.8;
const MIN_CORRECTION = 0.8;

interface Head {
  readonly dims: ReadonlyArray<number>;
  readonly data: Float32Array;
}
type Reply =
  | { readonly type: "ready" }
  | { readonly type: "failed"; readonly error: string }
  | { readonly type: "heads"; readonly id: number; readonly heads: ReadonlyArray<Head> }
  | { readonly type: "error"; readonly id: number; readonly error: string };

export interface CompactModel {
  readonly compact: (text: string) => Promise<string>;
  readonly dispose: () => Promise<void>;
}

function labelOf(row: Float32Array): Label {
  const peak = Math.max(...row);
  const weights = Array.from(row, (value) => Math.exp(value - peak));
  const total = weights.reduce((sum, value) => sum + value, 0);
  const label = ORDER.find((_, index) => weights[index] === 1) ?? Label.Keep;
  if (label === Label.Keep) return label;
  return 1 / total >= (label === Label.Drop ? MIN_DROP : MIN_CORRECTION) ? label : Label.Keep;
}

/** The WebAssembly runtime: a package in the sources, copied beside the model in the app. */
const wasmRuntime = (directory: URL) =>
  import.meta.url.endsWith(".ts")
    ? new URL(
        "ort.node.min.mjs",
        NodeURL.pathToFileURL(NodeModule.createRequire(import.meta.url).resolve("onnxruntime-web")),
      ).href
    : new URL("ort.node.min.mjs", directory).href;

/** Loads the keep-or-delete model that ships with the app. */
export async function loadCompactModel(directory: URL, baseUrl: string): Promise<CompactModel> {
  const [vocabulary, weights] = await Promise.all([
    NodeFSP.readFile(new URL("vocab.json", directory), "utf8"),
    NodeFSP.readFile(new URL("compact.int8.onnx", directory)),
  ]);
  const encode = loadTokenizer(vocabulary);
  const worker = new NodeWorkerThreads.Worker(rawAsset("speech/cleanup/inference.raw.cjs"), {
    eval: true,
    // Bytes instead of a path: native code cannot open files inside the app's archive.
    workerData: {
      baseUrl,
      fallbackUrl: wasmRuntime(directory),
      modelPath: new Uint8Array(weights),
      outputs: ["logits"],
    },
  });
  const pending = new Map<number, ReturnType<typeof Promise.withResolvers<Head>>>();
  const ready = Promise.withResolvers<void>();
  ready.promise.catch(() => undefined);
  let stopped: Error | undefined;
  let nextId = 0;
  const stop = (error: Error) => {
    stopped ??= error;
    ready.reject(error);
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  };
  worker.on("error", stop);
  worker.on("exit", (code) => stop(new Error(`The compaction worker exited (${code}).`)));
  worker.on("message", (reply: Reply) => {
    if (reply.type === "ready") return ready.resolve();
    if (reply.type === "failed") return stop(new Error(reply.error));
    const request = pending.get(reply.id);
    pending.delete(reply.id);
    if (reply.type === "error") request?.reject(new Error(reply.error));
    else request?.resolve(reply.heads[0]!);
  });
  worker.unref();
  const dispose = async () => {
    stop(new Error("The compaction model was released."));
    await worker.terminate();
  };
  const within = async <A>(work: Promise<A>, ms: number): Promise<A> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("The compaction model took too long.")), ms);
    });
    return Promise.race([work, late]).finally(() => clearTimeout(timer));
  };
  const run = async (words: ReadonlyArray<string>): Promise<Label[]> => {
    if (stopped) throw stopped;
    const { ids, first } = encode(words);
    const id = nextId++;
    const request = Promise.withResolvers<Head>();
    pending.set(id, request);
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker thread has no origin.
    worker.postMessage({ id, ids });
    const { data } = await within(request.promise, RUN_TIMEOUT_MS);
    if (data.length !== ids.length * LABELS || !data.every(Number.isFinite))
      throw new Error("The compaction model answered in an unknown shape.");
    return first.map((at) => labelOf(data.subarray(at * LABELS, (at + 1) * LABELS)));
  };

  try {
    await within(ready.promise, START_TIMEOUT_MS);
  } catch (error) {
    void dispose().catch(() => undefined);
    throw error;
  }

  const compactLine = async (line: string): Promise<string> => {
    const language = compactLanguage(line);
    const words = line.split(/\s+/u).filter((word) => word !== "");
    if (!language || words.length < 3) return line;
    const parts: string[] = [];
    let group: string[] = [];
    const flush = async () => {
      if (group.length > 0) parts.push(applyLabels(group, await run(group), language));
      group = [];
    };
    for (const sentence of line.split(/(?<=[.!?…]["'”“)]*)\s+/u)) {
      const next = sentence.split(/\s+/u).filter((word) => word !== "");
      if (group.length > 0 && encode([...group, ...next]).ids.length > MAX_PIECES) await flush();
      group.push(...next);
      // One endless sentence: the model has 512 positions, so leave the rest as spoken.
      if (encode(group).ids.length > 500) {
        parts.push(group.join(" "));
        group = [];
      }
    }
    await flush();
    return parts.join(" ");
  };
  return {
    compact: async (text) => {
      const lines: string[] = [];
      for (const line of text.split("\n")) lines.push(await compactLine(line));
      return lines.join("\n");
    },
    dispose,
  };
}
