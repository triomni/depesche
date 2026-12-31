# Dictation tagger

The model behind **Settings → Voice → Shorten dictations**. For every spoken word it says whether to keep it, drop it, or use it to replace something the speaker took back. It cannot write words, so it cannot answer, invent or summarize.

- **Model:** 32.6 million parameters, 33 MB as int8 ONNX, about 5 ms per dictation on one laptop CPU.
- **Languages:** German and English. A transcript in another language stays as it is.
- **Quality before tokens:** `apps/server/src/speech/compact/apply.ts` checks every proposal. Words leave only when they are a known empty phrase in a harmless place, an immediate repetition, or were taken back out loud. A number is only ever replaced by a number.

## Results

`heldout.json`, `heldout2.json` and `heldout3.json` hold 112 hand-written dictations that are not in the training data. The safety rules were tightened after reading errors on each file, so the numbers are not a blind test.

| Outcome                             | Dictations |
| ----------------------------------- | ---------- |
| Same words as the hand-written goal | 96         |
| Longer than the goal, nothing lost  | 15         |
| A word missing ("bitte" said twice) | 1          |

The text gets about 10% shorter. Dictations with many false starts gain more, clean ones gain nothing.

```bash
node tools/dictation-tagger/evaluate.mts tools/dictation-tagger/heldout.json
```

## Train again

1. Put the German and English sentences from [Tatoeba](https://tatoeba.org/en/downloads) in `<work>/data` as `deu.tsv.bz2` and `eng.tsv.bz2`, and the base model in `<work>/base2`.
2. `python train.py <work> 6000` takes about 27 minutes on an M-series Mac.
3. `python export.py <work> ../../apps/server/src/speech/compact/model`

## Sources

- Base model: [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2), Apache-2.0, with its vocabulary cut to 29,023 pieces.
- Training sentences: [Tatoeba](https://tatoeba.org), CC BY 2.0, with synthetic fillers, repetitions and corrections added by `data.py`.
