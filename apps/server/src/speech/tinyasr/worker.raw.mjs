// Runs TinyASR (Apache-2.0, github.com/dkaraush/tinyasr) in this isolated process as WebAssembly,
// so the same engine serves macOS, Windows and Linux without a native library.
import * as NodeFS from "node:fs";
import * as NodeZlib from "node:zlib";

const RATE = 16_000;
// Language detection wants a sentence start; it decides anyway once this much audio is in.
const DETECT_FIRST = 2 * RATE;
const DETECT_STEP = RATE;
const DETECT_LIMIT = 6 * RATE;
const DETECT_SURE = 0.8;
// Below this, one word sounds alike in several languages ("ja" and Russian "я").
const DETECT_RELIABLE = 2 * RATE;
// Speech that starts or ends with the recording loses words in the full-context pass without this.
const SILENCE = new Float32Array(RATE * 0.2);

const encoder = new TextEncoder();
const decoder = new TextDecoder();
let engine;
let errorAt;
let vad;
let para;
let detector;
// One entry per language pack. A pack is unpacked when its language is first spoken.
let packs = [];
let live;
// The language this person last spoke for sure, else the one their computer is set to.
const homeLanguage = Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0];
let familiar = homeLanguage;

const memory = () => new Uint8Array(engine.memory.buffer);
/** Copies bytes into the engine for one call. The engine keeps its own copy of what it needs. */
const withBytes = (chunks, use) => {
  const placed = chunks.map((bytes) => {
    const at = engine.tinyasr_alloc(bytes.length);
    memory().set(bytes, at);
    return [at, bytes.length];
  });
  try {
    return use(...placed.map(([at]) => at));
  } finally {
    for (const [at, length] of placed) engine.tinyasr_dealloc(at, length);
  }
};
const cString = (text) => encoder.encode(`${text}\0`);
const readString = (at) => {
  if (!at) return "";
  const bytes = memory();
  return decoder.decode(bytes.slice(at, bytes.indexOf(0, at)));
};
const pcmBytes = (pcm) => new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
const unpack = (path) => NodeZlib.gunzipSync(NodeFS.readFileSync(path));
const fail = () => {
  throw new Error(readString(errorAt) || "TinyASR failed.");
};

const packFor = (language) => {
  const pack = packs.find((entry) => entry.languages.includes(language)) ?? packs[0];
  if (!pack.model) {
    const bytes = unpack(pack.path);
    pack.model = withBytes([bytes, vad], (model, silence) =>
      engine.tinyasr_load(model, bytes.length, silence, vad.length, errorAt, 512),
    );
    if (!pack.model) fail();
    if (para)
      withBytes([para], (at) => engine.tinyasr_set_para(pack.model, at, para.length, errorAt, 512));
  }
  return pack.model;
};
/** The pack's own spelling of a code, such as "uz-Latn" for "uz". */
const packLanguage = (model, language) => {
  const codes = Array.from({ length: engine.tinyasr_lang_count(model) }, (_, index) =>
    readString(engine.tinyasr_lang(model, index)),
  );
  return (
    codes.find((code) => code.toLowerCase() === language.toLowerCase()) ??
    codes.find((code) => code.split("-")[0].toLowerCase() === language.toLowerCase()) ??
    codes[0]
  );
};

const detectAmong = (pcm, languages) =>
  withBytes(
    [pcmBytes(pcm), cString(languages.join(",")), new Uint8Array(36)],
    (audio, codes, result) => {
      const found = engine.tinylid_detect(
        detector,
        audio,
        pcm.length,
        codes,
        result,
        32,
        result + 32,
      );
      if (found !== 1) return undefined;
      return {
        language: readString(result),
        probability: new DataView(engine.memory.buffer).getFloat32(result + 32, true),
      };
    },
  );
/** The spoken language, or undefined when nobody speaks. */
const detect = (pcm) => {
  const languages = [...new Set(packs.flatMap((pack) => pack.languages))];
  if (!detector || languages.length < 2) return { language: languages[0], probability: 1 };
  const found = detectAmong(pcm, languages);
  const long = pcm.length >= DETECT_RELIABLE;
  if (found && long && found.probability >= DETECT_SURE) {
    familiar = found.language;
    return found;
  }
  const likely = [...new Set([familiar, homeLanguage, "en"])].filter((language) =>
    languages.includes(language),
  );
  // Too short to call it silence: the recognizer's own voice detection decides.
  if (!found)
    return long || likely.length === 0 ? undefined : { language: likely[0], probability: 0 };
  return likely.length === 0 ? found : (detectAmong(pcm, likely) ?? found);
};

const joinWords = (words) => {
  let text = "";
  for (const word of words) {
    text += (word.join || text === "" || text.endsWith("\n") ? "" : " ") + word.text;
  }
  return text;
};
const setContext = (setter, target, hints) => {
  if (hints)
    withBytes([cString(hints), cString("")], (title, empty) =>
      setter(target, title, empty, empty, 0),
    );
};
const hintText = (options) => (options.vocabulary ?? []).join(", ").slice(0, 2_000);

/** The full-context pass over a whole recording. */
const transcribe = (pcm, language, hints) => {
  if (pcm.length === 0) return "";
  const model = packFor(language);
  const file = withBytes([cString(packLanguage(model, language))], (code) =>
    engine.tinyasr_file_new(model, code, 0, errorAt, 512),
  );
  if (!file) fail();
  try {
    setContext(engine.tinyasr_file_set_context, file, hints);
    const words = [];
    const pushFile = (chunk) =>
      withBytes([pcmBytes(chunk)], (audio) => engine.tinyasr_file_push(file, audio, chunk.length));
    pushFile(SILENCE);
    const drain = () => {
      for (let next = engine.tinyasr_file_next(file); next; next = engine.tinyasr_file_next(file))
        words.push(...JSON.parse(readString(next)));
    };
    for (let at = 0; at < pcm.length; at += RATE * 30) {
      pushFile(pcm.subarray(at, at + RATE * 30));
      drain();
    }
    pushFile(SILENCE);
    engine.tinyasr_file_finish(file);
    drain();
    return joinWords(words).trim();
  } finally {
    engine.tinyasr_file_free(file);
  }
};

/** A recording whose language is not given. A word too short to place is tried in the likely ones. */
const transcribeAuto = (pcm, hints) => {
  const found = detect(pcm);
  if (!found) return "";
  const text = transcribe(pcm, found.language, hints);
  if (text !== "" || pcm.length >= DETECT_RELIABLE) return text;
  const supported = packs.flatMap((pack) => pack.languages);
  for (const language of new Set([homeLanguage, familiar, "en"])) {
    if (language === found.language || !supported.includes(language)) continue;
    const retried = transcribe(pcm, language, hints);
    if (retried !== "") return retried;
  }
  return "";
};

const recording = (stream) => {
  const pcm = new Float32Array(stream.samples);
  let at = 0;
  for (const chunk of stream.chunks) {
    pcm.set(chunk, at);
    at += chunk.length;
  }
  return pcm;
};
const closeLive = () => {
  if (live?.session) engine.tinyasr_session_free(live.session);
  live = undefined;
};
const openSession = (stream, language) => {
  const model = packFor(language);
  stream.language = language;
  stream.session = withBytes([cString(packLanguage(model, language))], (code) =>
    engine.tinyasr_session_new(model, code, engine.tinyasr_clock(), 0, 0, errorAt, 512),
  );
  if (!stream.session) fail();
  setContext(engine.tinyasr_session_set_context, stream.session, stream.hints);
  push(stream, SILENCE);
};
const apply = (stream, events) => {
  let changed = false;
  for (const event of events) {
    if (event.type === "commit") stream.committed.push(...event.words);
    else if (event.type === "replace") stream.committed = event.words;
    else if (event.type === "partial") stream.tentative = [...event.open, ...event.tail];
    else continue;
    if (event.type !== "partial") stream.tentative = [];
    changed = true;
  }
  return changed;
};
const push = (stream, pcm) =>
  apply(
    stream,
    JSON.parse(
      withBytes([pcmBytes(pcm)], (audio) =>
        readString(engine.tinyasr_session_push(stream.session, audio, pcm.length)),
      ) || "[]",
    ),
  );
const feed = (stream, pcm) => {
  if (stream.auto) {
    stream.chunks.push(pcm);
    stream.samples += pcm.length;
  }
  let changed = false;
  if (stream.session) changed = push(stream, pcm);
  else if (stream.samples >= stream.detectAt) {
    const heard = recording(stream);
    const found = detect(heard);
    if (found && (found.probability >= DETECT_SURE || stream.samples >= DETECT_LIMIT)) {
      openSession(stream, found.language);
      changed = push(stream, heard);
    } else stream.detectAt = stream.samples + DETECT_STEP;
  }
  if (!changed) return null;
  const committed = joinWords(stream.committed).trim();
  const tentative = joinWords(stream.tentative);
  return { committed, tentative: committed && tentative ? ` ${tentative}` : tentative };
};
const finish = (stream) => {
  if (stream.auto && stream.samples > 0) {
    const heard = recording(stream);
    if (!stream.session) return transcribeAuto(heard, stream.hints);
    // The whole recording settles the language; the live guess had only its first seconds.
    const found = detect(heard);
    if (found?.probability >= DETECT_SURE && found.language !== stream.language)
      return transcribe(heard, found.language, stream.hints);
  }
  if (!stream.session) return "";
  push(stream, SILENCE);
  apply(stream, JSON.parse(readString(engine.tinyasr_session_finish(stream.session)) || "[]"));
  return joinWords(stream.committed).trim();
};

const handlers = {
  async load(message) {
    const { instance } = await WebAssembly.instantiate(
      NodeZlib.gunzipSync(Buffer.from(message.wasm, "base64")),
      { env: { now: () => performance.now() / 1000 } },
    );
    engine = instance.exports;
    errorAt = engine.tinyasr_alloc(512);
    const paths = [message.path, ...message.companions];
    const named = (suffix) => paths.find((path) => path.endsWith(suffix));
    vad = unpack(named("silero_vad.onnx.gz"));
    const paraPath = named(".tpar.gz");
    para = paraPath && unpack(paraPath);
    const detectorPath = named("tinylid.bin.gz");
    if (detectorPath) {
      const bytes = unpack(detectorPath);
      detector = withBytes([bytes], (at) => engine.tinylid_load(at, bytes.length));
    }
    packs = paths
      .filter((path) => path.endsWith(".tzf.gz"))
      .map((path) => ({
        path,
        languages: path
          .split(/[\\/]/)
          .at(-1)
          .replace(/\.tzf\.gz$/, "")
          .split("-"),
      }));
    // A lone pack is certain to be needed.
    if (packs.length === 1) packFor(packs[0].languages[0]);
    return {
      backend: "cpu",
      languages: [...new Set(packs.flatMap((pack) => pack.languages))],
      supportsStreaming: true,
      supportsLongForm: true,
      supportsTranslation: false,
      supportsVocabulary: false,
      supportsHints: true,
    };
  },
  begin({ options }) {
    closeLive();
    live = {
      auto: !options.language,
      hints: hintText(options),
      detectAt: DETECT_FIRST,
      chunks: [],
      samples: 0,
      revision: 0,
      committed: [],
      tentative: [],
    };
    if (options.language) openSession(live, options.language);
  },
  feed: ({ pcm }) => ({ preview: feed(live, pcm), revision: ++live.revision }),
  finish() {
    const text = finish(live);
    closeLive();
    return { text };
  },
  reset: closeLive,
  transcribe({ pcm, options }) {
    const hints = hintText(options);
    return {
      text: options.language
        ? transcribe(pcm, options.language, hints)
        : transcribeAuto(pcm, hints),
    };
  },
};

process.on("message", async (message) => {
  try {
    const reply = await handlers[message.kind](message);
    process.send({ type: "t3-speech-reply", ok: true, ...reply });
  } catch (error) {
    process.send({
      type: "t3-speech-reply",
      ok: false,
      error: error instanceof Error ? (error.stack ?? error.message) : String(error),
    });
  }
});
process.on("disconnect", () => process.exit());
