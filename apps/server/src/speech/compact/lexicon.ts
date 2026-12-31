/** The languages the model was trained on. Other languages keep the speaker's words. */
export type CompactLanguage = "de" | "en";

interface Lexicon {
  /** Words and phrases that may go. The model decides whether they mean something here. */
  readonly empty: ReadonlyArray<string>;
  /** Empty only when set apart by pauses: "it is, like, slow", not "do it like this". */
  readonly aside: ReadonlyArray<string>;
  /** Empty only inside a phrase: "mach das mal", not "Halt dich daran" or "mal so, mal so". */
  readonly particles: ReadonlyArray<string>;
  /** Empty only where a sentence opens: "so", "also" or "right" carry meaning later on. */
  readonly openers: ReadonlyArray<string>;
  /**
   * Polite wrapping of a request, only at the start of a sentence. "Can you …" stays: it may ask
   * whether something is possible, and an agent must not start doing it.
   */
  readonly requests: ReadonlyArray<string>;
  /** What a speaker says to take back the words before it. */
  readonly cues: ReadonlyArray<string>;
}

const list = (text: string) =>
  text
    .split("|")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");

export const LEXICONS: Readonly<Record<CompactLanguage, Lexicon>> = {
  de: {
    empty: list(
      `äh|ähm|öh|ähh|hm|hmm|bitte|sozusagen|naja|na ja|achso|ach so|ach ja|sag ich mal|oder so was|und äh|und ähm`,
    ),
    aside: list(`okay|ok|ne|weißt du|weisst du|pass auf|hör mal`),
    particles: list(`halt|mal|denn|ja`),
    openers: list(`ja|so|also|gut|im`),
    requests: list(`könntest du|würdest du|könntest du mir|würdest du mir|könntest du vielleicht`),
    cues: list(
      `nein|nee|ne|quatsch|warte|moment|sorry|entschuldigung|ich meine|ich mein|besser gesagt|halt|stopp|korrektur|ach quatsch|ach nee|doch lieber|nochmal`,
    ),
  },
  en: {
    empty: list(`um|uh|er|hmm|hm|basically|please|sort of like|oh and|and um`),
    aside: list(`okay|ok|yeah|like|you know|i mean`),
    particles: [],
    openers: list(`so|well|alright|right|look|hey`),
    requests:
      list(`could you|would you|could you maybe|i would like you to|i'd like you to|i want you to|i need you to
      |i was wondering if you could|it would be great if you could|it would be nice if you could|could you go ahead and|go ahead and
      |what i want you to do is|i'd love for you to`),
    cues: list(
      `no|nope|wait|sorry|i mean|scratch that|oh wait|actually|or rather|make that|correction`,
    ),
  },
};

const words = (text: string) => new Set(text.split(" "));
const TELLS: Readonly<Record<CompactLanguage, ReadonlySet<string>>> = {
  de: words(
    "der die das den dem ein eine einen ich du wir und nicht ist sind soll bitte mit auf für wenn dass kannst mach auch von zu im",
  ),
  en: words(
    "the a an i you we and not is are should please with on for if that can make also of to in it this",
  ),
};

/** The language a transcript is written in, or undefined when the model does not know it. */
export function compactLanguage(text: string): CompactLanguage | undefined {
  const spoken = text.toLowerCase().match(/[\p{L}']+/gu) ?? [];
  const share = (language: CompactLanguage) =>
    spoken.filter((word) => TELLS[language].has(word)).length / Math.max(1, spoken.length);
  const [de, en] = [share("de"), share("en")];
  if (Math.max(de, en) < 0.12) return undefined;
  return de >= en ? "de" : "en";
}
