import sys, torch, os
from transformers import BertForTokenClassification
from onnxruntime.quantization import quantize_dynamic, QuantType
work, target = sys.argv[1], sys.argv[2]
model = BertForTokenClassification.from_pretrained(f"{work}/out/model", attn_implementation="eager").eval()
class Net(torch.nn.Module):
    def __init__(self, m): super().__init__(); self.m = m
    def forward(self, input_ids, attention_mask): return self.m(input_ids=input_ids, attention_mask=attention_mask).logits
x = torch.ones(1, 24, dtype=torch.long)
torch.onnx.export(Net(model), (x, x), f"{work}/out/model.onnx", input_names=["input_ids","attention_mask"], output_names=["logits"], dynamic_axes={"input_ids":{1:"n"},"attention_mask":{1:"n"},"logits":{1:"n"}}, opset_version=17, dynamo=False)
quantize_dynamic(f"{work}/out/model.onnx", f"{target}/compact.int8.onnx", weight_type=QuantType.QInt8, per_channel=True, reduce_range=True)
open(f"{target}/vocab.json","w").write(open(f"{work}/out/vocab.json").read())
print(os.path.getsize(f"{target}/compact.int8.onnx")/1e6, "MB")
