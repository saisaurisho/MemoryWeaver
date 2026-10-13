def memory_lookup_filter(memory_id, owner_id, mem_space_id, object_id=None):
    """Always bind a source memory lookup to its ID, owner, and MemSpace."""
    return {
        "_id": object_id if object_id is not None else memory_id,
        "userId": str(owner_id),
        "memSpaceId": str(mem_space_id),
    }


def extract_source_memory_media(memory):
    """Convert one already-authorized Memory document into usable image items."""
    items = []
    for media in memory.get("media") or []:
        if not isinstance(media, dict):
            continue
        mime_type = str(media.get("mimeType") or "").lower()
        resource_type = str(media.get("resourceType") or "").lower()
        if (mime_type and not mime_type.startswith("image/")) or (resource_type and resource_type not in {"image", "auto"}):
            continue
        url = media.get("url") or media.get("path") or media.get("thumbnailUrl")
        if not url or not str(url).startswith(("https://", "http://")):
            continue
        caption = media.get("caption") or memory.get("description") or memory.get("title") or ""
        if isinstance(caption, dict):
            caption = caption.get("caption", "")
        items.append({
            "id": media.get("id") or url,
            "imageId": media.get("id") or url,
            "memoryId": str(memory.get("_id")),
            "title": memory.get("title") or "Memory",
            "snippet": str(caption),
            "caption": str(caption),
            "date": memory.get("dateFormatted") or "",
            "timestamp": media.get("capturedAt") or media.get("timestamp") or "",
            "url": url,
            "score": 1000.0,
            "source": "journal_memory",
        })
    return items
