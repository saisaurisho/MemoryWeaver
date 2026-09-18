import hashlib
import os

from pymilvus import MilvusClient

from embeddings.text.text_embeddings import EMBEDDING_DIMENSION, embed_texts

AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MILVUS_DB_PATH = os.environ.get("MILVUS_DB_PATH")
if not MILVUS_DB_PATH:
    MILVUS_DB_PATH = os.path.join(AI_DIR, "memory.db")
else:
    MILVUS_DB_PATH = os.path.abspath(MILVUS_DB_PATH)

COLLECTION_NAME = os.environ.get("DOCUMENT_MILVUS_COLLECTION", "document_chunks")

_milvus_client = None


def get_milvus_client():
    """
    Lazily initialize and return the MilvusClient instance.

    NOTE ON MILVUS LITE LIMITATIONS:
    Milvus Lite is an embedded, single-process SQLite-backed vector store.
    Concurrent access from multiple processes (e.g. concurrent Celery workers
    or concurrent worker + Flask writes) can encounter file lock contention.
    For local development, run Celery with --pool=solo and avoid opening the
    database file from multiple simultaneous write processes.
    """
    global _milvus_client
    if _milvus_client is None:
        _milvus_client = MilvusClient(MILVUS_DB_PATH)
        if not _milvus_client.has_collection(COLLECTION_NAME):
            _milvus_client.create_collection(
                collection_name=COLLECTION_NAME,
                dimension=EMBEDDING_DIMENSION,
                metric_type="COSINE",
            )
        try:
            _milvus_client.load_collection(COLLECTION_NAME)
        except Exception:
            pass
    return _milvus_client


def _numeric_id(document_id, chunk_index):
    digest = hashlib.sha256(f"{document_id}:{chunk_index}".encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big") & 0x7FFFFFFFFFFFFFFF


def delete_document_vectors(document_id):
    if not document_id:
        return {"deleted": 0}
    clean_id = "".join(c for c in str(document_id).strip() if c.isalnum() or c in "-_")
    if not clean_id:
        return {"deleted": 0}
    client = get_milvus_client()
    try:
        res = client.delete(collection_name=COLLECTION_NAME, filter=f'document_id == "{clean_id}"')
        return {"deleted": True, "document_id": clean_id, "result": res}
    except Exception as error:
        raise RuntimeError(f"Milvus vector deletion failed for document {clean_id}: {error}") from error


def index_chunks(document, chunks):
    doc_id = str(document["_id"]).strip()
    clean_id = "".join(c for c in doc_id if c.isalnum() or c in "-_")

    # Always delete any previous vectors for this document to make reindexing idempotent
    delete_document_vectors(clean_id)

    if not chunks:
        return {"indexed": 0, "dimension": EMBEDDING_DIMENSION}

    vectors = embed_texts([chunk["text"] for chunk in chunks])
    rows = []
    for chunk, vector in zip(chunks, vectors):
        rows.append({
            "id": _numeric_id(clean_id, chunk["chunkIndex"]),
            "vector": vector,
            "document_id": clean_id,
            "document_name": document.get("name", "Document"),
            "source": document.get("source", "local"),
            "memory_id": str(document.get("memoryId", "")),
            "user_id": str(document["userId"]),
            "mem_space_id": str(document["memSpaceId"]),
            "chunk_index": chunk["chunkIndex"],
            "page_start": chunk["pageStart"],
            "page_end": chunk["pageEnd"],
            "text": chunk["text"],
        })
    client = get_milvus_client()
    client.upsert(collection_name=COLLECTION_NAME, data=rows)
    return {"indexed": len(rows), "dimension": EMBEDDING_DIMENSION}


def search_chunks(query, user_id, mem_space_id, limit=8, document_id=None):
    vector = embed_texts([query])[0]
    client = get_milvus_client()

    clean_user = "".join(c for c in str(user_id).strip() if c.isalnum() or c in "-_")
    clean_space = "".join(c for c in str(mem_space_id).strip() if c.isalnum() or c in "-_")

    filter_expr = f'user_id == "{clean_user}" and mem_space_id == "{clean_space}"'
    if document_id:
        clean_doc = "".join(c for c in str(document_id).strip() if c.isalnum() or c in "-_")
        if clean_doc:
            filter_expr += f' and document_id == "{clean_doc}"'

    results = client.search(
        collection_name=COLLECTION_NAME,
        data=[vector],
        limit=max(1, min(int(limit), 30)),
        filter=filter_expr,
        output_fields=["document_id", "document_name", "source", "memory_id", "chunk_index", "page_start", "page_end", "text"],
    )
    hits = results[0] if results else []
    return [{"score": hit.get("distance"), **(hit.get("entity") or {})} for hit in hits]


def __getattr__(name):
    if name == "milvus_client":
        return get_milvus_client()
    raise AttributeError(f"module '{__name__}' has no attribute '{name}'")
