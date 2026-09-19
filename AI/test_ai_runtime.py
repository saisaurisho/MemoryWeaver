import sys
import os
import time
from pathlib import Path

# Add AI root
sys.path.insert(0, str(Path(__file__).resolve().parent))

print("=== AI PIPELINE RUNTIME AUDIT ===", flush=True)

# 1. Test OpenCLIP & Aesthetic Model
print("\n--- 1. Testing OpenCLIP & Aesthetic Model ---", flush=True)
t0 = time.time()
import torch
import numpy as np
from PIL import Image
from extractors.aesthetic import calculate_aesthetic_score

# Create 3 synthetic test images of various brightness
img1 = Image.new("RGB", (224, 224), color=(255, 200, 100)) # Sunset warm
img2 = Image.new("RGB", (224, 224), color=(10, 10, 20))    # Dark noise
img3 = Image.new("RGB", (224, 224), color=(100, 200, 255)) # Sky blue

test_imgs = [img1, img2, img3]

# Test aesthetic scores
raw_results = [calculate_aesthetic_score(img) for img in test_imgs]
scores = [r.get("score", 0.0) if isinstance(r, dict) else r for r in raw_results]
print(f"Aesthetic scores: {scores} (calculated in {round(time.time()-t0, 2)}s)", flush=True)
assert len(scores) == 3
assert all(isinstance(s, (float, np.floating)) for s in scores)
best_idx = np.argmax(scores)
print(f"Highest aesthetic candidate index: {best_idx} with score {scores[best_idx]}")

# Test OpenCLIP embeddings
t1 = time.time()
from pipelines.embed_cluster import _get_cluster_clip_model
clip_model, clip_preprocess = _get_cluster_clip_model()

embeddings = []
for img in test_imgs:
    img_t = clip_preprocess(img).unsqueeze(0)
    with torch.no_grad():
        emb = clip_model.encode_image(img_t)
        emb = emb / emb.norm(dim=-1, keepdim=True)
        embeddings.append(emb.squeeze().cpu().numpy())

embeddings = np.array(embeddings)
print(f"CLIP Embeddings shape: {embeddings.shape} (dim: {embeddings.shape[1]}) in {round(time.time()-t1, 2)}s", flush=True)
assert embeddings.shape[0] == 3
assert embeddings.shape[1] == 512

# 2. Test Document Normalization, Chunker & SentenceTransformer Embeddings
print("\n--- 2. Testing Document Chunker & Embedder ---")
t2 = time.time()
from pipelines.document.document_pipeline import build_chunks, normalize_text
from embeddings.text.text_embeddings import embed_texts

sample_doc_text = """MemoryWeaver Architecture Specification 2026.
MemoryWeaver is an intelligent multi-modal memory preservation platform.
It unifies images, documents, and transcripts into a unified cognitive space.
Each MemSpace is strictly isolated to prevent cross-tenant data leakage.
Retrieval-Augmented Generation (RAG) uses hybrid lexical and dense vector search."""

raw_pages = [{"pageNumber": 1, "text": sample_doc_text}]
chunks = build_chunks(raw_pages, max_chars=150, overlap_chars=30)
print(f"Extracted {len(chunks)} chunks from sample text.")
assert len(chunks) >= 1

doc_embeddings = embed_texts([c["text"] for c in chunks])
print(f"Document Embeddings count: {len(doc_embeddings)}, dim: {len(doc_embeddings[0])} in {round(time.time()-t2, 2)}s")
assert len(doc_embeddings[0]) == 384

# 3. Test Milvus Vector Store via HTTP Microservice (trigger_service)
print("\n--- 3. Testing Milvus Vector Store via HTTP Microservice ---")
t3 = time.time()
import requests

trigger_url = "http://127.0.0.1:6001"
headers = {
    "Content-Type": "application/json",
    "X-Service-Key": "mw_internal_service_key_2026_sec9812"
}

test_doc_id = "test_doc_runtime_audit_2026"
test_user_id = "6aa955921f67c4d635e13dd4"
test_memspace_a = "6aa955921f67c4d635e13dd8"
test_memspace_b = "6aa955921f67c4d635e13ddc"

doc_meta = {
    "_id": test_doc_id,
    "userId": test_user_id,
    "memSpaceId": test_memspace_a,
    "name": "Audit_Specification_2026.pdf",
    "source": "local"
}

# Index chunks into Milvus via trigger_service
index_resp = requests.post(f"{trigger_url}/index/document", json={
    "document": doc_meta,
    "chunks": chunks
}, headers=headers, timeout=15)
print(f"Milvus HTTP index result: {index_resp.status_code} - {index_resp.json()} in {round(time.time()-t3, 2)}s")
assert index_resp.status_code == 200

# Query Milvus from Space A (Should find matches)
t4 = time.time()
query_resp_a = requests.post(f"{trigger_url}/retrieve/documents", json={
    "query": "What is MemoryWeaver?",
    "user_id": test_user_id,
    "mem_space_id": test_memspace_a,
    "limit": 3
}, headers=headers, timeout=15)
print(f"Milvus query Space A response: {query_resp_a.status_code} in {round(time.time()-t4, 2)}s")
assert query_resp_a.status_code == 200
results_space_a = query_resp_a.json().get("results", [])
print(f"Space A results count: {len(results_space_a)}")
assert len(results_space_a) > 0
print("Top match text snippet:", results_space_a[0].get("text", "")[:80])

# Query Milvus from Space B (Should return 0 matches - MemSpace Isolation!)
query_resp_b = requests.post(f"{trigger_url}/retrieve/documents", json={
    "query": "What is MemoryWeaver?",
    "user_id": test_user_id,
    "mem_space_id": test_memspace_b,
    "limit": 3
}, headers=headers, timeout=15)
assert query_resp_b.status_code == 200
results_space_b = query_resp_b.json().get("results", [])
print(f"Milvus query Space B (Isolation check): {len(results_space_b)} matches (Expected 0)")
assert len(results_space_b) == 0, "Milvus MemSpace Isolation violated!"
print("Milvus MemSpace Isolation: PASSED (Strict zero cross-space leakage)")

# Clean up test vectors
del_resp = requests.post(f"{trigger_url}/delete/document", json={"document_id": test_doc_id}, headers=headers, timeout=15)
print("Milvus vector cleanup status:", del_resp.status_code, del_resp.json())
assert del_resp.status_code == 200

print("\n=== AI PIPELINE RUNTIME AUDIT COMPLETED SUCCESSFULLY ===")
