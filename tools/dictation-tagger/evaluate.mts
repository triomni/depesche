// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-console -- A command-line report.
// node tools/dictation-tagger/evaluate.mts [file.json]: how the shipped model does on hand-written pairs.
import * as NodeFS from "node:fs";
import { loadCompactModel } from "../../apps/server/src/speech/compact/model.ts";

const base = new URL("../../apps/server/src/speech/compact/", import.meta.url);
const model = await loadCompactModel(new URL("model/", base), new URL("model.ts", base).href);
const pairs: ReadonlyArray<readonly [string, string]> = JSON.parse(
  NodeFS.readFileSync(process.argv[2] ?? new URL("heldout.json", import.meta.url), "utf8"),
);
const plain = (text: string) =>
  text
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""));
const tally = { exact: 0, wordier: 0, lost: 0 };
let [before, after, wanted, ms] = [0, 0, 0, 0];
for (const [said, gold] of pairs) {
  const started = performance.now();
  const got = await model.compact(said);
  ms += performance.now() - started;
  const left = plain(got);
  const lost = plain(gold).filter((word) => {
    const at = left.indexOf(word);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  const kind = lost.length > 0 ? "lost" : left.length > 0 ? "wordier" : "exact";
  tally[kind] += 1;
  before += said.length;
  after += got.length;
  wanted += gold.length;
  if (kind !== "exact" || process.env.ALL)
    console.log(`${kind.toUpperCase()} ${lost.join(" ")}\n  said ${said}\n  got  ${got}`);
}
console.log(
  tally,
  `chars ${before} -> ${after} (ideal ${wanted}), ${(ms / pairs.length).toFixed(1)} ms each`,
);
await model.dispose();
