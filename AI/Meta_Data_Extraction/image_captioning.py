from transformers import AutoProcessor, AutoModelForCausalLM

model_name = "microsoft/Florence-2-base"

processor = AutoProcessor.from_pretrained(
    model_name,
    trust_remote_code=True
)

model = AutoModelForCausalLM.from_pretrained(
    model_name,
    trust_remote_code=True
)

print("Downloaded successfully")
import torch
from PIL import Image
from transformers import AutoProcessor, AutoModelForCausalLM

MODEL_PATH = "./florence2-base"

print("Loading processor...")
processor = AutoProcessor.from_pretrained(
    MODEL_PATH,
    trust_remote_code=True
)

print("Loading model...")
model = AutoModelForCausalLM.from_pretrained(
    MODEL_PATH,
    trust_remote_code=True
)

model.eval()

image = Image.open("images/imagecapttest.png").convert("RGB")

prompt = "<MORE_DETAILED_CAPTION>"

inputs = processor(
    text=prompt,
    images=image,
    return_tensors="pt"
)

with torch.no_grad():
    generated_ids = model.generate(
        input_ids=inputs["input_ids"],
        pixel_values=inputs["pixel_values"],
        max_new_tokens=128,
        num_beams=3
    )

generated_text = processor.batch_decode(
    generated_ids,
    skip_special_tokens=False
)[0]

result = processor.post_process_generation(
    generated_text,
    task=prompt,
    image_size=image.size
)

print("\nFlorence-2 result:")
print(result)