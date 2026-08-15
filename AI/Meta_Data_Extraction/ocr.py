import os

# Disable the problematic PIR + oneDNN path
os.environ["FLAGS_enable_pir_api"] = "0"

from paddleocr import PaddleOCR

ocr = PaddleOCR(
    lang="en",
    enable_mkldnn=False,
    use_doc_orientation_classify=False,
    use_doc_unwarping=False,
    use_textline_orientation=False
)

image_path = r"images\image_caption.jpeg"

result = ocr.predict(image_path)

for res in result:
    res.print()