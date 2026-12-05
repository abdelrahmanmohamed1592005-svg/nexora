# LoRA fine-tuning of an open-weights model on nexora-sft.jsonl  (NOT RUN in my sandbox: no GPU here.)
# Needs a CUDA GPU (e.g. a free Colab T4 for ~1.5-3B models with 4-bit; 16-24 GB VRAM for 7B QLoRA).
#   pip install -U transformers trl peft datasets bitsandbytes accelerate
#   python train_lora.py --base Qwen/Qwen2.5-7B-Instruct --data nexora-sft.jsonl --out nexora-lora
# Check the base model's license before shipping a derivative.
import argparse
from datasets import load_dataset
from peft import LoraConfig
from transformers import AutoTokenizer, AutoModelForCausalLM, BitsAndBytesConfig
from trl import SFTTrainer, SFTConfig
import torch

ap = argparse.ArgumentParser()
ap.add_argument("--base", required=True); ap.add_argument("--data", required=True); ap.add_argument("--out", default="nexora-lora")
ap.add_argument("--epochs", type=float, default=2); ap.add_argument("--lr", type=float, default=2e-4)
a = ap.parse_args()

ds = load_dataset("json", data_files=a.data, split="train").train_test_split(test_size=0.1, seed=7)   # hold out 10% to measure
tok = AutoTokenizer.from_pretrained(a.base)
model = AutoModelForCausalLM.from_pretrained(
    a.base, device_map="auto", torch_dtype=torch.bfloat16,
    quantization_config=BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.bfloat16))
trainer = SFTTrainer(
    model=model, train_dataset=ds["train"], eval_dataset=ds["test"], processing_class=tok,
    peft_config=LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, target_modules="all-linear", task_type="CAUSAL_LM"),
    args=SFTConfig(output_dir=a.out, num_train_epochs=a.epochs, learning_rate=a.lr, per_device_train_batch_size=1,
                   gradient_accumulation_steps=8, logging_steps=10, eval_strategy="epoch", save_strategy="epoch", bf16=True,
                   max_length=4096))
trainer.train(); trainer.save_model(a.out)
print("Saved LoRA adapter to", a.out, "- merge it, convert to GGUF with llama.cpp, then `ollama create nexora -f Modelfile` (see SELF_HOSTED_MODEL.md).")
