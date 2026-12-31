import { LEXICONS, type CompactLanguage } from "./lexicon.ts";

/** What the model says about one spoken word, in the order of its outputs. */
export const Label = {
  Keep: 0,
  /** An empty word, a false start, or the "no, wait" of a correction. */
  Drop: 1,
  /** Taken back by the speaker. */
  Old: 2,
  /** Said later in place of the words taken back. */
  New: 3,
} as const;
export type Label = (typeof Label)[keyof typeof Label];

const LONGEST_VALUE = 5;
const LONGEST_REST = 6;
const SENTENCE_END = /[.!?…]["'”“)]*$/u;

const PAUSE = /[,;:.!?…–-]["'”“)]*$/u;

const bare = (word: string) =>
  word
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/** Whether `run` consists only of `phrases`, one after another. */
function madeOf(run: ReadonlyArray<string>, phrases: ReadonlySet<string>): boolean {
  if (run.length === 0) return true;
  for (let size = Math.min(run.length, 7); size > 0; size -= 1)
    if (phrases.has(run.slice(0, size).join(" ")) && madeOf(run.slice(size), phrases)) return true;
  return false;
}

const hasNumber = (values: ReadonlyArray<string>) => values.some((value) => /\p{N}/u.test(value));

/**
 * Turns labels into text. The model only proposes: a word leaves the message when it is a known
 * empty phrase, is repeated right after, or was taken back out loud. Everything else stays, so a
 * wrong label costs a few tokens and never a requirement.
 */
export function applyLabels(
  words: ReadonlyArray<string>,
  proposed: ReadonlyArray<Label>,
  language: CompactLanguage,
): string {
  const { empty, aside, particles, openers, requests, cues } = LEXICONS[language];
  const emptySet = new Set(empty);
  const asideSet = new Set(aside);
  const particleSet = new Set(particles);
  const openerSet = new Set(openers);
  const hollowSet = new Set([...empty, ...aside, ...particles, ...openers]);
  const requestSet = new Set(requests);
  const cueSet = new Set([...cues, ...hollowSet]);
  const spoken = words.map(bare);
  const count = words.length;
  const drop = Array.from({ length: count }, () => false);
  /** Replacement words to say at this position instead. */
  const moved = new Map<number, { readonly start: number; readonly end: number }>();
  const runEnd = (start: number, label: Label) => {
    let end = start;
    while (end < count && proposed[end] === label) end += 1;
    return end;
  };
  const startsSentence = (index: number) => {
    let before = index - 1;
    while (before >= 0 && drop[before] && !SENTENCE_END.test(words[before]!)) before -= 1;
    return before < 0 || SENTENCE_END.test(words[before]!);
  };

  const pauseAfter = (index: number) =>
    index + 1 >= count || PAUSE.test(words[index]!) || proposed[index + 1] === Label.Drop;
  const pauseBefore = (index: number) =>
    startsSentence(index) || PAUSE.test(words[index - 1]!) || drop[index - 1]!;
  /** Whether the words mean nothing in this place, whatever the model thinks. */
  const isHollow = (start: number, end: number) => {
    const phrase = spoken.slice(start, end).join(" ");
    if (emptySet.has(phrase)) return true;
    if (openerSet.has(phrase) && startsSentence(start)) return true;
    if (asideSet.has(phrase)) return pauseBefore(start) && pauseAfter(end - 1);
    return (
      particleSet.has(phrase) &&
      !startsSentence(start) &&
      !PAUSE.test(words[start - 1]!) &&
      !PAUSE.test(words[start]!) &&
      spoken.indexOf(phrase) === spoken.lastIndexOf(phrase)
    );
  };

  // Corrections: "blue, no, wait, green" and "should be blue. No, wait, green."
  const settled = Array.from({ length: count }, () => false);
  for (let start = 0; start < count; start += 1) {
    if (proposed[start] !== Label.Old) continue;
    const oldEnd = runEnd(start, Label.Old);
    const cueStart = (() => {
      let at = oldEnd;
      while (at < count && at - oldEnd < LONGEST_REST && proposed[at] === Label.Keep) at += 1;
      return at;
    })();
    const cueEnd = runEnd(cueStart, Label.Drop);
    const cue = spoken.slice(cueStart, cueEnd).filter((word) => word !== "");
    const newEnd = runEnd(cueEnd, Label.New);
    const detached = cueStart > oldEnd;
    const value = detached
      ? spoken.slice(cueEnd, newEnd)
      : spoken.slice(cueEnd, cueEnd + LONGEST_VALUE);
    const valid =
      oldEnd - start <= LONGEST_VALUE &&
      cue.length > 0 &&
      madeOf(cue, cueSet) &&
      !madeOf(cue, hollowSet) &&
      value.length > 0 &&
      (detached ? value.length <= LONGEST_VALUE : newEnd === cueEnd) &&
      // A number is only ever replaced by a number.
      (!hasNumber(spoken.slice(start, oldEnd)) || hasNumber(value) || hasSpelledNumber(value));
    if (valid) {
      for (let at = start; at < oldEnd; at += 1) drop[at] = true;
      for (let at = cueStart; at < newEnd; at += 1) drop[at] = true;
      if (detached) moved.set(start, { start: cueEnd, end: newEnd });
      // The speaker repeats what surrounds the correction: "on Monday, no, on Tuesday".
      const same = (left: number, right: number, size: number) =>
        spoken.slice(left, left + size).every((word, index) => word === spoken[right + index]);
      if (detached) {
        const rest = cueStart - oldEnd;
        if (same(oldEnd, newEnd, rest))
          for (let at = newEnd; at < newEnd + rest; at += 1) drop[at] = settled[at] = true;
      } else {
        for (let size = Math.min(start, LONGEST_VALUE); size > 0; size -= 1) {
          if (drop[start - size] || !same(start - size, cueEnd, size)) continue;
          for (let at = start - size; at < start; at += 1) drop[at] = settled[at] = true;
          break;
        }
      }
    }
    for (let at = start; at < newEnd; at += 1) settled[at] = true;
    start = Math.max(start, newEnd - 1);
  }

  const requestAt = new Set<number>();
  for (let start = 0; start < count; start += 1) {
    if (proposed[start] !== Label.Drop || settled[start]) continue;
    let end = start;
    while (end < count && proposed[end] === Label.Drop && !settled[end]) end += 1;
    // Longest known phrase or repetition from each position; unknown words stay.
    for (let at = start; at < end;) {
      let size = Math.min(end - at, 8);
      for (; size > 0; size -= 1) {
        const run = spoken.slice(at, at + size);
        const request = requestSet.has(run.join(" ")) && startsSentence(at);
        const repeated =
          run.every((word) => word !== "") &&
          !hasNumber(run) &&
          // "Very, very slow" is emphasis, "the the" is not.
          !/[,;:.!?]$/u.test(words[at + size - 1]!) &&
          run.every((word, index) => word === spoken[at + size + index]);
        const hollow = isHollow(at, at + size);
        if (!request && !repeated && !hollow) continue;
        if (request) requestAt.add(at);
        for (let index = at; index < at + size; index += 1) drop[index] = true;
        break;
      }
      at += Math.max(size, 1);
    }
    start = end - 1;
  }
  // Nothing but empty words is an answer: "Okay." and "Ja, bitte."
  if (drop.every(Boolean)) return words.join(" ");

  const out: string[] = [];
  let opens = true;
  let request = false;
  let changedStart = false;
  const append = (raw: string) => {
    let word = raw;
    if (opens && changedStart && /^\p{Ll}[\p{Ll}'’-]*[^\p{L}\p{N}_/.]*$/u.test(word))
      word = word[0]!.toLocaleUpperCase() + word.slice(1);
    if (request && /\?["'”“)]*$/u.test(word)) word = word.replace("?", ".");
    out.push(word);
    opens = SENTENCE_END.test(word);
    if (opens) request = false;
    changedStart = false;
  };
  for (let at = 0; at < count; at += 1) {
    const replacement = moved.get(at);
    if (replacement) {
      const value = words.slice(replacement.start, replacement.end);
      value[value.length - 1] = value.at(-1)!.replace(/[.,!?;:]+$/u, "");
      for (const word of value) append(word);
    }
    if (!drop[at]) {
      append(words[at]!);
      continue;
    }
    if (requestAt.has(at)) request = true;
    if (opens) changedStart = true;
    const last = out.at(-1);
    if (last === undefined) continue;
    if (SENTENCE_END.test(words[at]!) && !opens && (at + 1 === count || !drop[at + 1])) {
      // The sentence ended on a dropped word: ", okay?" leaves a full stop.
      const next = words[at + 1];
      const cueOnly = next !== undefined && /^\p{Ll}/u.test(next);
      if (!cueOnly) {
        out[out.length - 1] = last.replace(/[,;:–-]*$/u, "") + ".";
        opens = true;
        request = false;
      }
    } else if (/^(?:und|oder|aber|and|or|but),$/iu.test(last))
      out[out.length - 1] = last.slice(0, -1);
  }
  return out.join(" ");
}

const SPELLED_NUMBERS = new Set(
  "null eins ein eine zwei drei vier fünf sechs sieben acht neun zehn elf zwölf zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig hundert tausend zero one two three four five six seven eight nine ten eleven twelve fifteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand".split(
    " ",
  ),
);
const hasSpelledNumber = (values: ReadonlyArray<string>) =>
  values.some((value) => SPELLED_NUMBERS.has(value));
