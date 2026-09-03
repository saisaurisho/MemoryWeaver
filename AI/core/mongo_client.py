import os
import requests
from dotenv import load_dotenv

load_dotenv()

API_BASE_URL = os.environ.get("API_BASE_URL", "http://localhost:5000/api")


def _headers():
    service_key = os.environ.get("SERVICE_API_KEY")
    if not service_key:
        return {}
    return {"X-Service-Key": service_key}


def fetch_album_media(memory_id):
    """
    Returns (album_name, user_id, mem_space_id, images) for a given memory/album.
    """
    url = f"{API_BASE_URL}/internal/memories/{memory_id}/media-list"
    response = requests.get(url, headers=_headers(), timeout=15)
    response.raise_for_status()

    data = response.json()
    return data["albumName"], data["userId"], data.get("memSpaceId"), data["images"]


def fetch_document(document_id):
    url = f"{API_BASE_URL}/internal/documents/{document_id}"
    response = requests.get(url, headers=_headers(), timeout=15)
    response.raise_for_status()
    return response.json()


def save_image_metadata(user_id, memory_id, image_id, url, metadata):
    url_endpoint = f"{API_BASE_URL}/internal/image-metadata"
    payload = {
        "userId": user_id,
        "memoryId": memory_id,
        "imageId": image_id,
        "url": url,
        "metadata": metadata,
    }
    response = requests.post(url_endpoint, json=payload, headers=_headers(), timeout=30)
    response.raise_for_status()
    return response.json()


def update_memory_status(memory_id, status, error_message=None):
    url_endpoint = f"{API_BASE_URL}/internal/memories/{memory_id}/status"
    payload = {
        "status": status,
        "errorMessage": error_message
    }
    response = requests.put(url_endpoint, json=payload, headers=_headers(), timeout=15)
    response.raise_for_status()
    return response.json()


def save_uniquepics_result(user_id, mem_space_id, album_name, images):
    """
    Sends the final clustering/selection result to be saved as a
    UniquePics document.
    """
    url = f"{API_BASE_URL}/internal/uniquepics"
    payload = {
        "userId": user_id,
        "memSpaceId": mem_space_id,
        "albumName": album_name,
        "images": images,
    }

    response = requests.post(url, json=payload, headers=_headers(), timeout=15)
    response.raise_for_status()

    return response.json()


def update_document_status(document_id, status, extraction_status=None, extracted_text=None, page_count=None, pages=None, chunks=None, normalization_status=None, chunking_status=None, ocr_status=None, detected_scanned=None, ocr_pages=None, embedding_status=None, index_status=None, indexed_chunk_count=None, embedding_dimension=None, error_message=None):
    url_endpoint = f"{API_BASE_URL}/internal/documents/{document_id}/status"
    payload = {"status": status, "errorMessage": error_message}
    optional_fields = {
        "extractionStatus": extraction_status,
        "extractedText": extracted_text,
        "pageCount": page_count,
        "pages": pages,
        "chunks": chunks,
        "normalizationStatus": normalization_status,
        "chunkingStatus": chunking_status,
        "ocrStatus": ocr_status,
        "detectedScanned": detected_scanned,
        "ocrPages": ocr_pages,
        "embeddingStatus": embedding_status,
        "indexStatus": index_status,
        "indexedChunkCount": indexed_chunk_count,
        "embeddingDimension": embedding_dimension,
    }
    payload.update({key: value for key, value in optional_fields.items() if value is not None})
    response = requests.put(url_endpoint, json=payload, headers=_headers(), timeout=30)
    response.raise_for_status()
    return response.json()
