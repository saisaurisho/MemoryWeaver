import torch
from PIL import Image
from transformers import AutoProcessor, AutoModelForCausalLM

MODEL_PATH = "./florence2-base"

# -------------------------------
# Load Florence-2 Model
# -------------------------------

print("Loading Florence-2 processor...")
processor = AutoProcessor.from_pretrained(
    MODEL_PATH,
    trust_remote_code=True
)

print("Loading Florence-2 model...")
model = AutoModelForCausalLM.from_pretrained(
    MODEL_PATH,
    trust_remote_code=True
)

model.eval()


# -------------------------------
# Generate Caption
# -------------------------------

def generate_caption(image_path):

    print("Running Florence-2 captioning...")

    image = Image.open(image_path).convert("RGB")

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

    caption_text = result.get(prompt, "")

    print("Caption:", caption_text)

    return {
        "caption": caption_text
    }


# -------------------------------
# Test the function
# -------------------------------

if __name__ == "__main__":

    image_path = r"images\imagecapttest.png"

    result = generate_caption(image_path)

    print("\nResult:")
    print(result)