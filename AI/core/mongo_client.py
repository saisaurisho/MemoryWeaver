import os
import requests
from dotenv import load_dotenv

load_dotenv()

API_BASE_URL = os.environ.get("API_BASE_URL", "http://localhost:5000/api")


def _headers():
    service_key = os.environ.get("SERVICE_API_KEY")
    if not service_key:
        raise RuntimeError("SERVICE_API_KEY is not set in the environment")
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

def save_image_metadata(user_id, memory_id, image_id, url, metadata):
    url_endpoint = f"{API_BASE_URL}/internal/image-metadata"
    payload = {
        "userId": user_id,
        "memoryId": memory_id,
        "imageId": image_id,
        "url": url,
        "metadata": metadata,
    }
    try:
        response = requests.post(url_endpoint, json=payload, headers=_headers(), timeout=30)
        response.raise_for_status()
        return response.json()
    except Exception as err:
        print(f"[mongo_client] Warning: Failed to persist image metadata for {image_id} ({err})")
        return {"imageId": image_id, "warning": str(err)}

def update_memory_status(memory_id, status, error_message=None):
    url_endpoint = f"{API_BASE_URL}/internal/memories/{memory_id}/status"
    payload = {
        "status": status,
        "errorMessage": error_message
    }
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