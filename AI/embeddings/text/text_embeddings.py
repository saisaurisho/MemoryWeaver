import os

from sentence_transformers import SentenceTransformer


MODEL_NAME = os.environ.get("DOCUMENT_EMBEDDING_MODEL", "all-MiniLM-L6-v2")
EMBEDDING_DIMENSION = 384
_model = None


def embed_texts(texts):
    global _model
    if _model is None:
        _model = SentenceTransformer(MODEL_NAME)
    return _model.encode(texts, normalize_embeddings=True).tolist()
