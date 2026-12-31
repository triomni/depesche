import * as Schema from "effect/Schema";

const VocabularyFile = Schema.fromJsonString(
  Schema.Struct({ pieces: Schema.Array(Schema.String), scores: Schema.Array(Schema.Finite) }),
);
const decodeVocabulary = Schema.decodeUnknownSync(VocabularyFile);

const START = 0;
const END = 2;
const UNKNOWN = 3;
const SPECIALS = 4;
// Worse than any real piece, so an unknown letter is a last resort, as in SentencePiece.
const UNKNOWN_PENALTY = 10;

export interface EncodedWords {
  readonly ids: ReadonlyArray<number>;
  /** Where each word's first piece sits in `ids`. */
  readonly first: ReadonlyArray<number>;
}

/** SentencePiece unigram segmentation, one word at a time, as the model was trained. */
export function loadTokenizer(json: string): (words: ReadonlyArray<string>) => EncodedWords {
  const { pieces, scores } = decodeVocabulary(json);
  if (pieces.length !== scores.length || pieces.length <= SPECIALS)
    throw new Error("The compaction vocabulary is damaged.");
  const known = new Map(pieces.slice(SPECIALS).map((piece, index) => [piece, index + SPECIALS]));
  const longest = pieces.reduce((most, piece) => Math.max(most, piece.length), 0);
  const unknownScore = scores.reduce((least, score) => Math.min(least, score), 0) - UNKNOWN_PENALTY;

  const encodeWord = (word: string): number[] => {
    const text = `▁${word.normalize("NFKC")}`;
    const best = Array.from({ length: text.length + 1 }, () => Number.NEGATIVE_INFINITY);
    const from = Array.from({ length: text.length + 1 }, () => ({ at: 0, id: UNKNOWN }));
    best[0] = 0;
    for (let at = 0; at < text.length; at += 1) {
      if (best[at] === Number.NEGATIVE_INFINITY) continue;
      const step = text.codePointAt(at)! > 0xffff ? 2 : 1;
      const offer = (end: number, id: number, score: number) => {
        if (best[at]! + score <= best[end]!) return;
        best[end] = best[at]! + score;
        from[end] = { at, id };
      };
      for (let end = at + 1; end <= Math.min(text.length, at + longest); end += 1) {
        const id = known.get(text.slice(at, end));
        if (id !== undefined) offer(end, id, scores[id]!);
      }
      offer(at + step, UNKNOWN, unknownScore);
    }
    const ids: number[] = [];
    for (let end = text.length; end > 0; end = from[end]!.at) {
      const { id } = from[end]!;
      // A run of unknown letters is one unknown piece.
      if (id !== UNKNOWN || ids[0] !== UNKNOWN) ids.unshift(id);
    }
    return ids;
  };

  return (words) => {
    const ids = [START];
    const first = words.map((word) => {
      const at = ids.length;
      ids.push(...encodeWord(word));
      return at;
    });
    ids.push(END);
    return { ids, first };
  };
}
