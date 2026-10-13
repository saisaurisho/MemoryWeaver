import os
import tempfile

import requests

from celery_app import celery_app
from core.mongo_client import fetch_document, update_document_status
from pipelines.document.document_pipeline import process_file
from vector_store.milvus_store import index_chunks


@celery_app.task(name="process_document", bind=True, max_retries=2)
def process_document(self, document_id):
    temp_path = None
    extraction_complete = False
    index_started = False
    try:
        document = fetch_document(document_id)
        update_document_status(
            document_id,
            "processing",
            extraction_status="processing",
            normalization_status="processing",
            chunking_status="processing",
        )
        response = requests.get(document["url"], timeout=120)
        response.raise_for_status()
        suffix = os.path.splitext(document.get("name", "document"))[1]
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as handle:
            handle.write(response.content)
            temp_path = handle.name

        result = process_file(temp_path, document.get("mimeType", ""))
        update_document_status(
            document_id,
            "processing",
            extraction_status="complete",
            extracted_text=result["text"],
            page_count=result["raw_page_count"],
            pages=result["pages"],
            chunks=result["chunks"],
            normalization_status="complete",
            chunking_status="complete",
            ocr_status="complete" if result["detected_scanned"] else "not_needed",
            detected_scanned=result["detected_scanned"],
            ocr_pages=result["ocr_pages"],
        )
        extraction_complete = True
        update_document_status(document_id, "processing", embedding_status="processing", index_status="processing")
        index_started = True
        serializable_doc = {
            "_id": str(document.get("_id", "")),
            "name": document.get("name", "Document"),
            "source": document.get("source", "local"),
            "memoryId": str(document.get("memoryId", "")),
            "userId": str(document.get("userId", "")),
            "memSpaceId": str(document.get("memSpaceId", "")),
        }
        try:
            trigger_url = os.environ.get("PYTHON_TRIGGER_URL", "http://127.0.0.1:6001")
            headers = {"Content-Type": "application/json"}
            service_key = os.environ.get("SERVICE_API_KEY")
            if service_key:
                headers["X-Service-Key"] = service_key
            idx_resp = requests.post(
                f"{trigger_url}/index/document",
                json={"document": serializable_doc, "chunks": result["chunks"]},
                headers=headers,
                timeout=120,
            )
            if idx_resp.ok:
                index_result = idx_resp.json()
            else:
                raise RuntimeError(f"Milvus owner service returned HTTP {idx_resp.status_code}: {idx_resp.text[:300]}")
        except Exception as error:
            raise RuntimeError(f"Document vector indexing through the Milvus owner service failed: {error}") from error
        update_document_status(
            document_id,
            "ready",
            embedding_status="complete",
            index_status="complete",
            indexed_chunk_count=index_result["indexed"],
            embedding_dimension=index_result["dimension"],
        )
        return {
            "document_id": document_id,
            "characters": len(result["text"]),
            "page_count": result["raw_page_count"],
            "chunks": len(result["chunks"]),
            "indexed": index_result["indexed"],
            "ocr_pages": result["ocr_pages"],
        }
    except Exception as error:
        current_retries = getattr(self.request, "retries", 0)
        max_retries = getattr(self, "max_retries", 2)
        if current_retries >= max_retries:
            update_document_status(
                document_id,
                "failed",
                extraction_status=None if extraction_complete else "failed",
                embedding_status="failed" if index_started else None,
                index_status="failed" if index_started else None,
                error_message=str(error),
            )
            raise error

        update_document_status(
            document_id,
            "processing",
            error_message=f"Attempt {current_retries + 1} encountered an error: {error}. Retrying...",
        )
        raise self.retry(exc=error, countdown=30)
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)
