import csv
import os
import tempfile


SUPPORTED_NATIVE_TYPES = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "text/plain": "txt",
    "text/csv": "csv",
    "image/jpeg": "image",
    "image/png": "image",
    "image/webp": "image",
}

LEGACY_OFFICE_TYPES = {
    "application/msword": ".doc",
    "application/vnd.ms-powerpoint": ".ppt",
    "application/vnd.ms-excel": ".xls",
}


def extract_pages(path, mime_type):
    if mime_type in LEGACY_OFFICE_TYPES:
        ext = LEGACY_OFFICE_TYPES[mime_type]
        raise ValueError(
            f"Legacy Office format ({ext}) is not supported natively. Please save or convert the document to modern OpenXML format (.docx, .pptx, .xlsx) or PDF before uploading."
        )
    kind = SUPPORTED_NATIVE_TYPES.get(mime_type)

    if kind == "txt":
        with open(path, "r", encoding="utf-8", errors="replace") as handle:
            return [{"pageNumber": 1, "text": handle.read()}]
    if kind == "csv":
        with open(path, "r", encoding="utf-8", errors="replace", newline="") as handle:
            return [{"pageNumber": 1, "text": "\n".join("\t".join(row) for row in csv.reader(handle))}]
    if kind == "image":
        return [{"pageNumber": 1, "text": ""}]
    if kind == "pdf":
        from PyPDF2 import PdfReader
        reader = PdfReader(path)
        return [{"pageNumber": index, "text": page.extract_text() or ""} for index, page in enumerate(reader.pages, start=1)]
    if kind == "docx":
        from docx import Document
        document = Document(path)
        return [{"pageNumber": 1, "text": "\n".join(paragraph.text for paragraph in document.paragraphs)}]
    if kind == "xlsx":
        from openpyxl import load_workbook
        workbook = load_workbook(path, read_only=True, data_only=True)
        pages = []
        for sheet in workbook.worksheets:
            rows = [f"[{sheet.title}]"]
            rows.extend("\t".join("" if value is None else str(value) for value in row) for row in sheet.iter_rows(values_only=True))
            pages.append({"pageNumber": len(pages) + 1, "text": "\n".join(rows)})
        return pages
    if kind == "pptx":
        from pptx import Presentation
        presentation = Presentation(path)
        pages = []
        for index, slide in enumerate(presentation.slides, start=1):
            text = [shape.text for shape in slide.shapes if hasattr(shape, "text") and shape.text]
            pages.append({"pageNumber": index, "text": "[Slide %s]\n%s" % (index, "\n".join(text))})
        return pages
    raise ValueError(f"Unsupported document MIME type: {mime_type}")


def _ocr_image(path):
    from extractors.ocr import extract_text
    result = extract_text(path)
    return "\n".join(item.get("text", "") for item in result.get("text", []))


def apply_ocr(path, pages, mime_type):
    kind = SUPPORTED_NATIVE_TYPES.get(mime_type)
    scanned_pages = [page for page in pages if not page["text"]] if kind == "pdf" else pages if kind == "image" else []
    if not scanned_pages:
        return []
    if kind == "image":
        pages[0]["text"] = _ocr_image(path)
        pages[0]["origin"] = "ocr"
        return [1]

    import fitz
    ocr_pages = []
    pdf = fitz.open(path)
    try:
        for page in scanned_pages:
            pdf_page = pdf.load_page(page["pageNumber"] - 1)
            pixmap = pdf_page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
            with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as image_handle:
                image_path = image_handle.name
            try:
                pixmap.save(image_path)
                page["text"] = _ocr_image(image_path)
                page["origin"] = "ocr"
                ocr_pages.append(page["pageNumber"])
            finally:
                if os.path.exists(image_path):
                    os.unlink(image_path)
    finally:
        pdf.close()
    return ocr_pages
