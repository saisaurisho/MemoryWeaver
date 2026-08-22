from transformers import AutoProcessor, AutoModelForCausalLM

model_name = "microsoft/Florence-2-base"

print("Downloading Florence-2 processor...")

processor = AutoProcessor.from_pretrained(
    model_name,
    trust_remote_code=True
)

print("Downloading Florence-2 model...")

model = AutoModelForCausalLM.from_pretrained(
    model_name,
    trust_remote_code=True
)

print("Saving model locally...")

processor.save_pretrained("./florence2-base")
model.save_pretrained("./florence2-base")

print("Florence-2 Base downloaded successfully!")