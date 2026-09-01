import requests
from io import BytesIO
from PIL import Image
import cv2
import numpy as np

DEFAULT_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

def load_image(source):
    """
    Loads an image either from a Cloudinary URL (in-memory, no disk write)
    or a local path — so existing scripts/tests still work with local files.
    """
    if isinstance(source, Image.Image):
        return source.convert("RGB")
    if source.startswith("http://") or source.startswith("https://"):
        response = requests.get(source, headers=DEFAULT_HEADERS, timeout=15)
        response.raise_for_status()
        return Image.open(BytesIO(response.content)).convert("RGB")
    else:
        return Image.open(source).convert("RGB")

def load_image_cv2(source):
    """
    Loads an image as a BGR numpy array — the format OpenCV/YOLO/InsightFace/
    DeepFace/PaddleOCR all expect — whether source is a Cloudinary URL or a
    local path. No disk writes.
    """
    if isinstance(source, np.ndarray):
        return source
    if source.startswith("http://") or source.startswith("https://"):
        response = requests.get(source, headers=DEFAULT_HEADERS, timeout=15)
        response.raise_for_status()
        image_array = np.frombuffer(response.content, dtype=np.uint8)
        img = cv2.imdecode(image_array, cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError(f"Could not decode image from URL: {source}")
        return img
    else:
        img = cv2.imread(source)
        if img is None:
            raise ValueError(f"Could not read image: {source}")
        return img