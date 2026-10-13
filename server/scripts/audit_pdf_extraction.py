import os
import sys
import tempfile
import fitz  # PyMuPDF
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "AI")))
from pipelines.document.document_pipeline import process_file

def create_normal_text_pdf(path):
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 72), "MemoryWeaver Architecture Document\nThis is a standard single-page text PDF document containing important system specs.")
    doc.save(path)
    doc.close()

def create_multipage_pdf(path):
    doc = fitz.open()
    for i in range(1, 4):
        page = doc.new_page()
        page.insert_text((50, 72), f"Chapter {i}: Detailed Specifications for Page {i}.\nThis page describes topic {i} in depth.")
    doc.save(path)
    doc.close()

def create_table_pdf(path):
    doc = fitz.open()
    page = doc.new_page()
    table_text = (
        "Item ID\tItem Name\tQuantity\tPrice\n"
        "101\tMemory Journal\t5\t$19.99\n"
        "102\tVector Storage Unit\t2\t$49.50\n"
        "103\tDocument Indexer\t1\t$99.00\n"
    )
    page.insert_text((50, 72), f"Financial Table Report:\n\n{table_text}")
    doc.save(path)
    doc.close()

def create_image_only_pdf(path, text="SCANNED RECEIPT INVOICE #98234"):
    # Generate an image with rendered text, save into PDF page as pixmap with no text layer
    img = Image.new("RGB", (800, 600), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.text((60, 80), text, fill=(0, 0, 0))
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp_img:
        img_path = tmp_img.name
    try:
        img.save(img_path)
        doc = fitz.open()
        page = doc.new_page(width=800, height=600)
        page.insert_image(page.rect, filename=img_path)
        doc.save(path)
        doc.close()
    finally:
        if os.path.exists(img_path):
            os.unlink(img_path)

def create_mixed_pdf(path):
    # Page 1 has text + image, Page 2 has scanned image only
    img = Image.new("RGB", (600, 400), color=(240, 240, 240))
    draw = ImageDraw.Draw(img)
    draw.text((40, 50), "PHOTO RECEIPT #5544", fill=(0, 0, 0))
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp_img:
        img_path = tmp_img.name
    try:
        img.save(img_path)
        doc = fitz.open()
        # Page 1: Has embedded text
        p1 = doc.new_page()
        p1.insert_text((50, 72), "Mixed Document Page 1: Overview of system design and embedded notes.")
        p1.insert_image(fitz.Rect(50, 150, 350, 350), filename=img_path)
        # Page 2: Scanned image only (no text layer)
        p2 = doc.new_page(width=600, height=400)
        p2.insert_image(p2.rect, filename=img_path)
        doc.save(path)
        doc.close()
    finally:
        if os.path.exists(img_path):
            os.unlink(img_path)

def create_empty_pdf(path):
    doc = fitz.open()
    doc.new_page()  # Blank page with zero text
    doc.save(path)
    doc.close()

def create_corrupt_pdf(path):
    with open(path, "wb") as f:
        f.write(b"%PDF-1.4\ncorrupted_garbage_bytes_and_invalid_header_trailer_xref_stream")

def main():
    print("=== Phase 3: Comprehensive PDF Text Extraction Audit ===")
    test_cases = [
        ("Normal text PDF", create_normal_text_pdf),
        ("Multi-page PDF", create_multipage_pdf),
        ("PDF with tables", create_table_pdf),
        ("Scanned/image-only PDF", create_image_only_pdf),
        ("PDF with mixed text + images", create_mixed_pdf),
        ("Empty/minimal PDF", create_empty_pdf),
        ("Corrupt/invalid PDF", create_corrupt_pdf),
    ]

    results = []
    temp_files = []

    for name, creator in test_cases:
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tf:
            pdf_path = tf.name
        temp_files.append(pdf_path)
        creator(pdf_path)

        print(f"\n--- Testing: {name} ---")
        try:
            res = process_file(pdf_path, "application/pdf")
            print(f"Status: SUCCESS")
            print(f"Page Count: {res['raw_page_count']}")
            print(f"Extracted Length: {len(res['text'])} chars")
            print(f"Chunks Count: {len(res['chunks'])}")
            print(f"Detected Scanned: {res['detected_scanned']}")
            print(f"OCR Pages: {res['ocr_pages']}")
            if res['chunks']:
                print(f"First chunk snippet: {repr(res['chunks'][0]['text'][:80])}")
            results.append({
                "name": name,
                "status": "PASS",
                "page_count": res['raw_page_count'],
                "extracted_len": len(res['text']),
                "chunks": len(res['chunks']),
                "detected_scanned": res['detected_scanned'],
                "ocr_pages": res['ocr_pages'],
            })
        except Exception as e:
            print(f"Status: EXPECTED FAILURE - {type(e).__name__}: {e}")
            results.append({
                "name": name,
                "status": "FAIL_HANDLED" if "Corrupt" in name else "FAIL",
                "error": f"{type(e).__name__}: {e}",
            })

    # Cleanup
    for p in temp_files:
        if os.path.exists(p):
            try: os.unlink(p)
            except: pass

    print("\n================== SUMMARY ==================")
    for r in results:
        print(f"{r['name']}: {r.get('status')} | Pages={r.get('page_count')} | Chars={r.get('extracted_len')} | OCR Pages={r.get('ocr_pages')} | Err={r.get('error')}")

if __name__ == "__main__":
    main()
