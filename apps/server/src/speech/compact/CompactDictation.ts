import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

import { type CompactModel, loadCompactModel } from "./model.ts";

const IDLE_TIMEOUT = Duration.minutes(5);
const RETRY_AFTER_MS = 10 * 60_000;

/** The model sits beside this module in the sources and beside the bundle in the app. */
const modelDirectory = () =>
  import.meta.url.endsWith(".ts")
    ? new URL("./model/", import.meta.url)
    : new URL("./speech-compact/", import.meta.url);

class CompactDictationError extends Schema.TaggedError<CompactDictationError>()(
  "CompactDictationError",
  { cause: Schema.Defect() },
) {
  override get message(): string {
    return "The dictation could not be shortened.";
  }
}

export class CompactDictation extends Context.Service<
  CompactDictation,
  {
    /**
     * Drops empty words, false starts and values the speaker took back, on this machine. Any
     * failure returns the transcript as it is: compacting is never worth losing a dictation.
     */
    readonly compact: (transcript: string) => Effect.Effect<string>;
  }
>()("t3/speech/compact/CompactDictation") {}

const make = Effect.gen(function* () {
  const clock = yield* Clock.Clock;
  const scope = yield* Effect.scope;
  const now = () => clock.currentTimeMillisUnsafe();
  let loading: Promise<CompactModel> | undefined;
  let retryAt = 0;
  let uses = 0;

  const release = Effect.promise(async () => {
    const model = await loading?.catch(() => undefined);
    loading = undefined;
    await model?.dispose().catch(() => undefined);
  });
  yield* Effect.addFinalizer(() => release);

  const compact = Effect.fn("CompactDictation.compact")(function* (transcript: string) {
    if (now() < retryAt) return transcript;
    const use = ++uses;
    const text = yield* Effect.tryPromise({
      try: async () => {
        loading ??= loadCompactModel(modelDirectory(), import.meta.url);
        return (await loading).compact(transcript);
      },
      catch: (cause) => new CompactDictationError({ cause }),
    }).pipe(
      Effect.catch((error) =>
        Effect.logWarning("Compacting a dictation failed.", error).pipe(
          Effect.andThen(release),
          Effect.andThen(
            Effect.sync(() => {
              retryAt = now() + RETRY_AFTER_MS;
              return transcript;
            }),
          ),
        ),
      ),
    );
    yield* Effect.sleep(IDLE_TIMEOUT).pipe(
      Effect.andThen(Effect.suspend(() => (use === uses ? release : Effect.void))),
      Effect.forkIn(scope),
    );
    return text.trim() === "" ? transcript : text;
  });
  return CompactDictation.of({ compact });
});

export const layer = Layer.effect(CompactDictation, make);
