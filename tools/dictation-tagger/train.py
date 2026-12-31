import sys, json, time, math, random, collections, os
import numpy as np, torch, torch.nn as nn, sentencepiece as spm
from transformers import BertConfig, BertForTokenClassification, get_linear_schedule_with_warmup
from safetensors.torch import load_file
from data import Source, KEEP, SKIP, NOUNS, INF_DE, IMP_DE, IMP_EN, TECH, FILES, IDENTS
work = sys.argv[1]; steps = int(sys.argv[2]); os.makedirs(f"{work}/out", exist_ok=True)
sp = spm.SentencePieceProcessor(model_file=f"{work}/base2/sentencepiece.bpe.model")
src = Source(f"{work}/data")
counts = collections.Counter()
for l in ("de","en"):
    for t in src.rows[l]: counts.update(sp.encode(t))
for t in TECH+FILES+IDENTS+INF_DE+IMP_DE+IMP_EN: counts.update(sp.encode(t))
single = [i for i in range(sp.get_piece_size()) if len(sp.id_to_piece(i).strip("▁")) <= 1 and (sp.id_to_piece(i).strip("▁") == "" or ord(sp.id_to_piece(i).strip("▁")) < 0x250 or sp.id_to_piece(i).strip("▁") in "„“”‘’–—…€")]
# Common Latin-script pieces beyond the corpus: technical words the everyday sentences never use.
latin = [i for i in range(3, 60000) if all(ord(c) < 0x180 or c == "▁" for c in sp.id_to_piece(i))]
keep = sorted(set(i for i, c in counts.items() if c >= 3) | set(single) | set(latin[:16000]) - {0,1,2})
keep = [i for i in keep if i > 2]
pieces = ["<s>","<pad>","</s>","<unk>"] + [sp.id_to_piece(i) for i in keep]
index = {i: n + 4 for n, i in enumerate(keep)}
state = load_file(f"{work}/base2/model.safetensors")
config = BertConfig.from_pretrained(f"{work}/base2", num_labels=4)
prefix = next((p for p in ("bert.","roberta.","") if p + "embeddings.word_embeddings.weight" in state))
state = {k[len(prefix):]: v for k, v in state.items() if k.startswith(prefix)}
emb = state["embeddings.word_embeddings.weight"]
# XLM-R ids are sentencepiece ids plus one; specials are 0 <s>, 1 <pad>, 2 </s>, 3 <unk>.
state["embeddings.word_embeddings.weight"] = torch.cat([emb[:4], emb[torch.tensor(keep) + 1]])
config.vocab_size = len(pieces); config.pad_token_id = 1
model = BertForTokenClassification(config)
print("vocab", len(pieces), model.bert.load_state_dict(state, strict=False))
print("params", sum(p.numel() for p in model.parameters()) / 1e6)
json.dump(dict(pieces=pieces, scores=[0,0,0,0]+[round(sp.get_score(i), 4) for i in keep]), open(f"{work}/out/vocab.json","w"), ensure_ascii=False)
def encode(words):
    ids, first = [0], []
    for w in words:
        first.append(len(ids)); ids += [index.get(i, 3) for i in sp.encode(w)] or [3]
    return ids + [2], first
def batch(n):
    rows = []
    for _ in range(n):
        ex = src.example(); ids, first = encode([w for w, _ in ex]); lab = [SKIP] * len(ids)
        for at, (_, l) in zip(first, ex): lab[at] = l
        rows.append((ids[:192], lab[:192]))
    m = max(len(r[0]) for r in rows); m = (m + 15) // 16 * 16
    x = torch.full((n, m), 1); y = torch.full((n, m), SKIP); a = torch.zeros((n, m), dtype=torch.long)
    for i, (ids, lab) in enumerate(rows): x[i,:len(ids)] = torch.tensor(ids); y[i,:len(ids)] = torch.tensor(lab); a[i,:len(ids)] = 1
    return x, a, y
dev = "mps"; model.to(dev).train()
opt = torch.optim.AdamW(model.parameters(), lr=1.2e-4, weight_decay=.01); sched = get_linear_schedule_with_warmup(opt, steps // 15, steps)
# Deleting a word that mattered is worse than keeping one that did not.
loss_fn = nn.CrossEntropyLoss(weight=torch.tensor([2.0, 1.0, 1.0, 1.0], device=dev), ignore_index=SKIP)
t = time.time(); avg = None
for step in range(1, steps + 1):
    x, a, y = batch(32); x, a, y = x.to(dev), a.to(dev), y.to(dev)
    loss = loss_fn(model(input_ids=x, attention_mask=a).logits.view(-1, 4), y.view(-1)); loss.backward()
    nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); sched.step(); opt.zero_grad(set_to_none=True)
    if step % 50 == 0: v = loss.item(); avg = v if avg is None else .8*avg+.2*v
    if step % 250 == 0: print(step, round(avg, 4), f"{(time.time()-t)/step*1000:.0f}ms/step", flush=True)
model.eval().cpu(); model.save_pretrained(f"{work}/out/model"); print("done", flush=True)
