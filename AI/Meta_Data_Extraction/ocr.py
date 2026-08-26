import os
from image_loader import load_image_cv2
# Disable the problematic PIR + oneDNN path
os.environ["FLAGS_enable_pir_api"] = "0"

from paddleocr import PaddleOCR


# -------------------------------
# Load OCR Model
# -------------------------------

ocr = PaddleOCR(
    lang="en",
    enable_mkldnn=False,
    use_doc_orientation_classify=False,
    use_doc_unwarping=False,
    use_textline_orientation=False
)


# -------------------------------
# Extract Text
# -------------------------------

def extract_text(image):

    print("Running OCR...")

    image_path = image

    img = load_image_cv2(image_path)
    result = ocr.predict(img)

    texts = []

    for res in result:

        # Get OCR result dictionary
        data = res.json

        # Depending on PaddleOCR version,
        # the result may be returned as a dictionary
        if callable(data):
            data = data()

        # Extract recognized text
        if isinstance(data, dict):

            res_data = data.get("res", data)

            recognized_texts = res_data.get(
                "rec_texts",
                []
            )

            recognized_scores = res_data.get(
                "rec_scores",
                []
            )

            for i, text in enumerate(recognized_texts):

                score = (
                    float(recognized_scores[i])
                    if i < len(recognized_scores)
                    else None
                )

                texts.append({
                    "text": text,
                    "confidence": score
                })

    print("Text detected:", len(texts))

    # -------------------------------
    # RETURN RESULT TO AGENT
    # -------------------------------

    return {
        "text": texts,
        "text_count": len(texts)
    }


# -------------------------------
# Test the function
# -------------------------------

if __name__ == "__main_a_":

    image_path = r"images\image_caption.jpeg"

    result = extract_text(image_path)

    print("\nResult:")

    for item in result["text"]:

        print(
            f"{item['text']} "
            f"({item['confidence']:.2f})"
        )