import catalog from "./catalog.json" with { type: "json" };
import type { SpeechModel } from "../model.ts";

export const TINYASR_MODEL_ID = "TelegramMessenger/TinyASR";
const PACK_SUFFIX = ".tzf.gz";

/** Whether an installed file belongs to TinyASR, which has its own worker. */
export const isTinyAsrPack = (path: string) => path.endsWith(PACK_SUFFIX);

/** Telegram's on-device models. Each entry is one or more language packs plus shared helpers. */
export const TINYASR_MODELS: readonly SpeechModel[] = catalog.models.map((model) => {
  const parts = model.parts.map((part) => ({
    ...part,
    id: TINYASR_MODEL_ID,
    revision: catalog.revision,
  }));
  return {
    id: model.id,
    revision: catalog.revision,
    name: model.name,
    description: model.description,
    filename: parts[0]!.filename,
    sha256: parts[0]!.sha256,
    size: parts.reduce((sum, part) => sum + part.size, 0),
    parts,
    languages: model.languages,
    accuracy: 0,
    speed: 0,
    benchmark: {
      accuracy: model.accuracy,
      // One CPU core of an Apple laptop; the engine does not use a GPU.
      secondsPer30s: { cpu: 1.7, accelerated: 1.7 },
    },
    recommended: model.recommended,
    supportsStreaming: true,
    supportsLanguageDetection: model.languages.length > 1,
    supportsTranslation: false,
  };
});
