import unicodedata

from extractors.document.document_extractors import apply_ocr, extract_pages


def normalize_text(value):
    value = unicodedata.normalize("NFKC", value or "")
    lines = [" ".join(line.split()) for line in value.replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    return "\n".join(line for line in lines if line).strip()


def build_chunks(pages, max_chars=1800, overlap_chars=200):
    chunks = []
    for page in pages:
        text = page["text"]
        start = 0
        while start < len(text):
            end = min(start + max_chars, len(text))
            if end < len(text):
                boundary = text.rfind(" ", start, end)
                if boundary > start + (max_chars // 2):
                    end = boundary
            chunk_text = text[start:end].strip()
            if chunk_text:
                chunks.append({
                    "chunkIndex": len(chunks),
                    "pageStart": page["pageNumber"],
                    "pageEnd": page["pageNumber"],
                    "text": chunk_text,
                    "characterCount": len(chunk_text),
                })
            if end >= len(text):
                break
            start = max(end - overlap_chars, start + 1)
    return chunks


def process_file(path, mime_type):
    raw_pages = extract_pages(path, mime_type)
    for page in raw_pages:
        page["text"] = normalize_text(page["text"])
        page["origin"] = "embedded"
    scanned_pages = [page for page in raw_pages if not page["text"]]
    detected_scanned = bool(scanned_pages) and mime_type in {"application/pdf", "image/jpeg", "image/png", "image/webp"}
    ocr_pages = apply_ocr(path, raw_pages, mime_type) if detected_scanned else []
    pages = [{"pageNumber": page["pageNumber"], "text": normalize_text(page["text"]), "origin": page.get("origin", "embedded")} for page in raw_pages]
    pages = [page for page in pages if page["text"]]
    chunks = build_chunks(pages)
    return {
        "pages": pages,
        "raw_page_count": len(raw_pages),
        "text": "\n\n".join(page["text"] for page in pages),
        "chunks": chunks,
        "detected_scanned": detected_scanned,
        "ocr_pages": ocr_pages,
    }
