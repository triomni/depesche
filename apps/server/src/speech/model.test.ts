import { expect, it } from "vite-plus/test";

import catalog from "./catalog.json" with { type: "json" };
import { TINYASR_MODEL_ID, TINYASR_MODELS } from "./tinyasr/catalog.ts";
import { DEFAULT_SPEECH_MODEL_ID, getSpeechModel, SPEECH_MODELS } from "./model.ts";

it("offers the full eligible catalog through one canonical registry", () => {
  const ids = new Set(SPEECH_MODELS.map((model) => model.id));
  expect(ids).toEqual(new Set([...catalog.models, ...TINYASR_MODELS].map((model) => model.id)));
  expect(ids.size).toBe(SPEECH_MODELS.length);
  expect(new Set(SPEECH_MODELS.map((model) => model.filename)).size).toBe(SPEECH_MODELS.length);
  expect(getSpeechModel(DEFAULT_SPEECH_MODEL_ID)).toBeDefined();
  for (const id of ["parakeet-ultra", "orukeet", "granite-speech-5.0-470m-turboctc"]) {
    expect(getSpeechModel(`handy-computer/${id}-gguf`)).toBeDefined();
  }
  for (const id of [
    "canary-1b",
    "granite-speech-5.0-470m-turboctc-nc",
    "lang-id-voxlingua107-ecapa",
    "silero-vad-v6.2",
    "diar_streaming_sortformer_4spk-v2.1",
  ]) {
    expect(getSpeechModel(`handy-computer/${id}-gguf`)).toBeUndefined();
  }
});

it("starts with TinyASR, whose packs are pinned and shared between its entries", () => {
  expect(DEFAULT_SPEECH_MODEL_ID).toBe(TINYASR_MODEL_ID);
  const main = getSpeechModel(TINYASR_MODEL_ID)!;
  expect(main.languages).toEqual(expect.arrayContaining(["de", "en", "fr"]));
  const digests = new Map<string, string>();
  for (const model of TINYASR_MODELS) {
    expect(model.parts!.reduce((sum, part) => sum + part.size, 0)).toBe(model.size);
    for (const part of model.parts!) {
      expect(part.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(digests.get(part.filename) ?? part.sha256).toBe(part.sha256);
      digests.set(part.filename, part.sha256);
    }
  }
});
