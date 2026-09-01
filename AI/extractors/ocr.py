import os
import cv2
from image_loader import load_image_cv2

# Disable the problematic PIR + oneDNN path
os.environ["FLAGS_enable_pir_api"] = "0"


# -------------------------------
# Load OCR Model (Lazy with fallback)
# -------------------------------

_ocr = None

def _get_ocr():
    global _ocr
    if _ocr is None:
        try:
            from paddleocr import PaddleOCR
            _ocr = PaddleOCR(
                lang="en",
                enable_mkldnn=False,
                cpu_threads=4,
                use_doc_orientation_classify=False,
                use_doc_unwarping=False,
                use_textline_orientation=False
            )
        except (ImportError, Exception) as e:
            print(f"[OCR] PaddleOCR unavailable ({e}). Continuing without OCR text extraction.")
            return None
    return _ocr


# -------------------------------
# Resize helper (shrink before OCR to cut detection cost)
# -------------------------------

def resize_for_ocr(img, max_side=1600):
    h, w = img.shape[:2]
    if max(h, w) <= max_side:
        return img
    scale = max_side / max(h, w)
    new_w, new_h = int(w * scale), int(h * scale)
    return cv2.resize(img, (new_w, new_h), interpolation=cv2.INTER_AREA)


# -------------------------------
# Extract Text
# -------------------------------

def extract_text(image):

    print("Running OCR...")

    image_path = image

    img = load_image_cv2(image_path)
    img = resize_for_ocr(img, max_side=1600)

    ocr_engine = _get_ocr()
    if ocr_engine is None:
        return {"text": [], "text_count": 0}

    try:
        if hasattr(ocr_engine, 'predict'):
            result = ocr_engine.predict(img)
        else:
            result = ocr_engine.ocr(img, cls=False)
    except Exception as e:
        print(f"PaddleOCR execution error: {e}")
        return {"text": [], "text_count": 0}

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