import os
import cv2
from image_loader import load_image_cv2

# Disable the problematic PIR + oneDNN path
os.environ["FLAGS_enable_pir_api"] = "0"


# -------------------------------
# Load OCR Model (Lazy with fallback)
# -------------------------------

_ocr = None

PADDLEOCR_DETECTION_MODEL = "PP-OCRv5_server_det"
PADDLEOCR_RECOGNITION_MODEL = "en_PP-OCRv5_mobile_rec"


def _get_ocr():
    global _ocr
    if _ocr is None:
        try:
            from paddleocr import PaddleOCR
            _ocr = PaddleOCR(
                text_detection_model_name=PADDLEOCR_DETECTION_MODEL,
                text_recognition_model_name=PADDLEOCR_RECOGNITION_MODEL,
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
# Parse and Extract Text
# -------------------------------

def parse_ocr_payload(result):
    """
    Safely unpack text and confidence from any supported PaddleOCR / PaddleX result shape.
    Handles:
    - PaddleX / predict() results with res.json (attribute or method)
    - Dict responses with 'res': {'rec_texts': [...], 'rec_scores': [...]} or {'rec_texts': [...]}
    - Standard PaddleOCR ocr() results: list of lines [[[box, (text, score)], ...]] or [[box, (text, score)], ...]
    - Single line entries: [box, (text, score)]
    """
    texts = []
    if not result:
        return texts

    for res in result:
        if res is None:
            continue

        # 1. Check for predictor result object with .json attribute/method
        data = getattr(res, "json", None)
        if callable(data):
            try:
                data = data()
            except Exception as e:
                print(f"[OCR] Error calling res.json(): {e}")
                data = None

        if isinstance(data, dict):
            res_data = data.get("res", data)
            rec_texts = res_data.get("rec_texts", [])
            rec_scores = res_data.get("rec_scores", [])
            for i, text in enumerate(rec_texts):
                if not text:
                    continue
                score = (
                    float(rec_scores[i])
                    if i < len(rec_scores) and rec_scores[i] is not None
                    else None
                )
                texts.append({"text": str(text), "confidence": score})
            continue

        # 2. Check if res is a dict directly
        if isinstance(res, dict):
            if "rec_texts" in res:
                rec_texts = res.get("rec_texts", [])
                rec_scores = res.get("rec_scores", [])
                for i, text in enumerate(rec_texts):
                    if not text:
                        continue
                    score = (
                        float(rec_scores[i])
                        if i < len(rec_scores) and rec_scores[i] is not None
                        else None
                    )
                    texts.append({"text": str(text), "confidence": score})
            elif "text" in res:
                score = float(res["confidence"]) if res.get("confidence") is not None else None
                texts.append({"text": str(res["text"]), "confidence": score})
            continue

        # 3. Standard PaddleOCR format: res is a list of detected lines:
        # e.g. [ [ [points], (text, score) ], ... ]
        if isinstance(res, (list, tuple)):
            for line in res:
                if not line:
                    continue
                # Line format: [box, (text, score)] or (box, (text, score))
                if isinstance(line, (list, tuple)) and len(line) == 2:
                    text_info = line[1]
                    if isinstance(text_info, (list, tuple)) and len(text_info) >= 1:
                        txt = str(text_info[0]).strip()
                        if txt:
                            conf = float(text_info[1]) if len(text_info) >= 2 and text_info[1] is not None else None
                            texts.append({"text": txt, "confidence": conf})
                    elif isinstance(text_info, str) and text_info.strip():
                        texts.append({"text": text_info.strip(), "confidence": None})
                elif isinstance(line, str) and line.strip():
                    texts.append({"text": line.strip(), "confidence": None})

    return texts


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

    texts = parse_ocr_payload(result)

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
