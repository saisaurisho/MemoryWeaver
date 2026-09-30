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


def save_image_metadata(user_id, memory_id, image_id, url, metadata, mem_space_id=None, captured_at=None):
    url_endpoint = f"{API_BASE_URL}/internal/image-metadata"
    payload = {
        "userId": user_id,
        "memoryId": memory_id,
        "imageId": image_id,
        "url": url,
        "metadata": metadata,
    }
    if mem_space_id:
        payload["memSpaceId"] = mem_space_id
    if captured_at and isinstance(captured_at, str) and captured_at.strip():
        payload["capturedAt"] = captured_at.strip()
    try:
        response = requests.post(url_endpoint, json=payload, headers=_headers(), timeout=30)
        response.raise_for_status()
        return response.json()
    except Exception as err:
        print(f"[mongo_client] Warning: Failed to persist image metadata for {image_id} ({err})")
        return {"imageId": image_id, "warning": str(err)}


def update_memory_status(memory_id, status, error_message=None, cover_image=None, pipeline_progress=None):
    url_endpoint = f"{API_BASE_URL}/internal/memories/{memory_id}/status"
    payload = {
        "status": status,
        "errorMessage": error_message,
    }
    if cover_image:
        payload["coverImage"] = cover_image
    if pipeline_progress:
        payload["pipelineProgress"] = pipeline_progress
    try:
        response = requests.put(url_endpoint, json=payload, headers=_headers(), timeout=15)
        response.raise_for_status()
        return response.json()
    except Exception as err:
        print(f"[mongo_client] Warning: Failed to update memory status for {memory_id} ({err})")
        return {"status": status, "warning": str(err)}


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
    try:
        response = requests.post(url, json=payload, headers=_headers(), timeout=15)
        response.raise_for_status()
        return response.json()
    except Exception as err:
        print(f"[mongo_client] Warning: Failed to save uniquepics for {album_name} ({err})")
        return {"albumName": album_name, "warning": str(err)}


def update_document_status(
    document_id,
    status,
    extraction_status=None,
    extracted_text=None,
    page_count=None,
    pages=None,
    chunks=None,
    normalization_status=None,
    chunking_status=None,
    ocr_status=None,
    detected_scanned=None,
    ocr_pages=None,
    embedding_status=None,
    index_status=None,
    indexed_chunk_count=None,
    embedding_dimension=None,
    error_message=None,
):
    url_endpoint = f"{API_BASE_URL}/internal/documents/{document_id}/status"
    payload = {"status": status, "errorMessage": error_message}
    if extraction_status is not None:
        payload["extractionStatus"] = extraction_status
    if extracted_text is not None:
        payload["extractedText"] = extracted_text
    if page_count is not None:
        payload["pageCount"] = page_count
    if pages is not None:
        payload["pages"] = pages
    if chunks is not None:
        payload["chunks"] = chunks
    if normalization_status is not None:
        payload["normalizationStatus"] = normalization_status
    if chunking_status is not None:
        payload["chunkingStatus"] = chunking_status
    if ocr_status is not None:
        payload["ocrStatus"] = ocr_status
    if detected_scanned is not None:
        payload["detectedScanned"] = detected_scanned
    if ocr_pages is not None:
        payload["ocrPages"] = ocr_pages
    if embedding_status is not None:
        payload["embeddingStatus"] = embedding_status
    if index_status is not None:
        payload["indexStatus"] = index_status
    if indexed_chunk_count is not None:
        payload["indexedChunkCount"] = indexed_chunk_count
    if embedding_dimension is not None:
        payload["embeddingDimension"] = embedding_dimension
    try:
        response = requests.put(url_endpoint, json=payload, headers=_headers(), timeout=30)
        response.raise_for_status()
        return response.json()
    except Exception as err:
        print(f"[mongo_client] Warning: Failed to update document status for {document_id} ({err})")
        return {"documentId": document_id, "status": status, "warning": str(err)}


def refresh_face_clusters(user_id, mem_space_id):
    """
    Triggers the LIVE face-clustering pass (server/utils/faceClusters.js
    -> buildFaceClustersForMemSpace) so the graph job reads fresh
    FaceCluster/Person data instead of whatever the last time a user
    happened to open the People tab left behind. Deliberately reuses the
    existing JS clustering implementation via one HTTP call rather than
    reimplementing clustering in Python - see the architecture proposal's
    §H reasoning (avoids a second, incompatible identity system).
    """
    url = f"{API_BASE_URL}/internal/memspaces/{mem_space_id}/refresh-face-clusters"
    try:
        response = requests.post(url, json={"userId": user_id}, headers=_headers(), timeout=30)
        response.raise_for_status()
        return response.json()
    except Exception as err:
        print(f"[mongo_client] Warning: Failed to refresh face clusters for {mem_space_id} ({err})")
        return {"clusterCount": 0, "warning": str(err)}


def fetch_event_detection_context(memory_id):
    """
    Returns the canonical, joined read-time view AI/kg/event_detection.py
    and AI/kg/graph_sync.py need for one Memory: the Memory itself, every
    media item (Memory.media[] EXIF/GPS/camera fields + ImageMetadata AI
    fields, joined by memoryId+imageId), resolved person_keys per media
    (from FaceCluster, scoped), and any already-existing Event documents
    for this Memory (for reconcile_events()'s stable-ID matching).
    """
    url = f"{API_BASE_URL}/internal/memories/{memory_id}/event-detection-context"
    response = requests.get(url, headers=_headers(), timeout=30)
    response.raise_for_status()
    return response.json()


def sync_events(memory_id, events, orphaned_event_ids):
    """
    Persists the resolved Event set (output of
    event_detection.reconcile_events, after graph_sync has nothing left
    to add) back to MongoDB: upserts each Event doc (creating new ones
    for events with _id: None, updating existing ones by _id), writes
    Memory.media[].eventId pointers, and marks orphaned_event_ids as
    Event.orphaned = true (never deletes them). Returns the events with
    their now-final _ids, so the caller can pass them into graph_sync.py.
    """
    url = f"{API_BASE_URL}/internal/memories/{memory_id}/events/sync"
    payload = {"events": events, "orphanedEventIds": orphaned_event_ids}
    response = requests.post(url, json=payload, headers=_headers(), timeout=30)
    response.raise_for_status()
    return response.json()


def fetch_processed_image_ids(memory_id):
    """
    Returns a set of imageIds that already have metadata stored in MongoDB.
    """
    url = f"{API_BASE_URL}/internal/memories/{memory_id}/processed-image-ids"
    try:
        response = requests.get(url, headers=_headers(), timeout=15)
        if response.status_code == 200:
            return set(response.json().get("processedImageIds", []))
    except Exception as err:
        print(f"[mongo_client] Warning: Failed to fetch processed image IDs: {err}")
    return set()
