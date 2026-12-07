"""Comprehensive Role B tests: PDF/DOCX/MD/TXT parsing, OCR fallback, idempotency, persistence, and security."""

from __future__ import annotations

import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app import create_app
from backend.parser import ParseError, parse_uploaded_file
from backend.storage import DocumentStore


def _make_png_bytes(width: int = 240, height: int = 80, draw_text: str | None = None) -> bytes:
    from PIL import Image, ImageDraw

    img = Image.new("RGB", (width, height), color=(255, 255, 255))
    if draw_text:
        draw = ImageDraw.Draw(img)
        draw.text((16, 24), draw_text, fill=(0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_text_pdf_with_heading_and_image() -> bytes:
    import pymupdf as fitz

    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 60), "Chapter 1: Process Scheduling", fontsize=20)
    page.insert_text(
        (50, 105),
        "Operating systems schedule active processes across CPU cores using turnaround formula T = C - A.",
        fontsize=11,
    )
    img_bytes = _make_png_bytes(120, 60)
    page.insert_image(fitz.Rect(50, 140, 170, 200), stream=img_bytes)
    return doc.tobytes()


def _make_scanned_image_only_pdf(num_pages: int = 1, text_label: str | None = "OPERATING SYSTEM KERNEL") -> bytes:
    import pymupdf as fitz

    doc = fitz.open()
    img_bytes = _make_png_bytes(420, 120, draw_text=text_label)
    for _ in range(num_pages):
        page = doc.new_page()
        page.insert_image(fitz.Rect(36, 36, 456, 156), stream=img_bytes)
    return doc.tobytes()


def _make_docx_with_headings_and_table() -> bytes:
    import docx

    d = docx.Document()
    d.add_heading("Module 1: Discrete Functions", level=1)
    d.add_paragraph("A function f: A -> B maps each element of domain A to codomain B.")
    tbl = d.add_table(rows=2, cols=2)
    tbl.cell(0, 0).text = "Property"
    tbl.cell(0, 1).text = "Condition"
    tbl.cell(1, 0).text = "Bijection"
    tbl.cell(1, 1).text = "Injective and Surjective"
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def _make_pptx_bytes(*, empty_text: bool = False) -> bytes:
    import zipfile

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(
            "ppt/presentation.xml",
            (
                '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                '<p:sldIdLst>'
                '<p:sldId id="256" r:id="rId1"/>'
                '<p:sldId id="257" r:id="rId2"/>'
                "</p:sldIdLst>"
                "</p:presentation>"
            ),
        )
        zf.writestr(
            "ppt/_rels/presentation.xml.rels",
            (
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>'
                '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>'
                "</Relationships>"
            ),
        )
        if empty_text:
            blank_slide = (
                '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
                'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
                "<p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>   </a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>"
                "</p:sld>"
            )
            zf.writestr("ppt/slides/slide1.xml", blank_slide)
            zf.writestr("ppt/slides/slide2.xml", blank_slide)
        else:
            zf.writestr("ppt/media/image1.png", _make_png_bytes(160, 90))
            zf.writestr(
                "ppt/slides/_rels/slide1.xml.rels",
                (
                    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                    '<Relationship Id="rImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>'
                    '<Relationship Id="rNote1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/>'
                    "</Relationships>"
                ),
            )
            zf.writestr(
                "ppt/slides/slide1.xml",
                (
                    '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
                    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
                    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                    "<p:cSld><p:spTree>"
                    "<p:sp><p:nvSpPr><p:nvPr><p:ph type=\"title\"/></p:nvPr></p:nvSpPr>"
                    "<p:txBody><a:p><a:r><a:t>Week 5: Memory &amp; Processes</a:t></a:r></a:p></p:txBody></p:sp>"
                    "<p:sp><p:nvSpPr><p:nvPr><p:ph type=\"body\"/></p:nvPr></p:nvSpPr>"
                    "<p:txBody>"
                    "<a:p><a:pPr lvl=\"0\"/><a:r><a:t>Kernel manages virtual memory</a:t></a:r></a:p>"
                    "<a:p><a:pPr lvl=\"1\"/><a:r><a:t>Page tables isolate processes</a:t></a:r></a:p>"
                    "</p:txBody></p:sp>"
                    "<p:pic><p:blipFill><a:blip r:embed=\"rImg1\"/></p:blipFill></p:pic>"
                    "</p:spTree></p:cSld></p:sld>"
                ),
            )
            zf.writestr(
                "ppt/notesSlides/notesSlide1.xml",
                (
                    '<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
                    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
                    "<p:cSld><p:spTree>"
                    "<p:sp><p:nvSpPr><p:nvPr><p:ph type=\"body\"/></p:nvPr></p:nvSpPr>"
                    "<p:txBody><a:p><a:r><a:t>Emphasize page fault handling in tutorial.</a:t></a:r></a:p></p:txBody></p:sp>"
                    "</p:spTree></p:cSld></p:notes>"
                ),
            )
            zf.writestr(
                "ppt/slides/slide2.xml",
                (
                    '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
                    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
                    "<p:cSld><p:spTree>"
                    "<p:sp><p:nvSpPr><p:nvPr><p:ph type=\"title\"/></p:nvPr></p:nvSpPr>"
                    "<p:txBody><a:p><a:r><a:t>Interrupt Comparison</a:t></a:r></a:p></p:txBody></p:sp>"
                    "<p:graphicFrame><a:graphic><a:graphicData><a:tbl>"
                    "<a:tr><a:tc><a:txBody><a:p><a:r><a:t>Mechanism</a:t></a:r></a:p></a:txBody></a:tc>"
                    "<a:tc><a:txBody><a:p><a:r><a:t>CPU Overhead</a:t></a:r></a:p></a:txBody></a:tc></a:tr>"
                    "<a:tr><a:tc><a:txBody><a:p><a:r><a:t>Polling</a:t></a:r></a:p></a:txBody></a:tc>"
                    "<a:tc><a:txBody><a:p><a:r><a:t>High</a:t></a:r></a:p></a:txBody></a:tc></a:tr>"
                    "</a:tbl></a:graphicData></a:graphic></p:graphicFrame>"
                    "</p:spTree></p:cSld></p:sld>"
                ),
            )
    return buf.getvalue()


class TestRoleBParsersAndOCR(unittest.TestCase):
    def test_docx_parser_preserves_headings_and_tables(self):
        raw = _make_docx_with_headings_and_table()
        with tempfile.TemporaryDirectory() as tmp:
            doc = parse_uploaded_file(
                doc_id="doc_w1",
                filename="discrete.docx",
                mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                raw_bytes=raw,
                storage_dir=Path(tmp),
            )
            self.assertEqual(doc.title, "Module 1: Discrete Functions")
            self.assertFalse(doc.meta.ocr_used)
            self.assertIn("| Property | Condition |", doc.sections[0].content_md)
            self.assertIn("Bijection", doc.sections[0].content_md)

    def test_pptx_parser_slides_tables_notes_images_and_boundaries(self):
        raw = _make_pptx_bytes(empty_text=False)
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            doc = parse_uploaded_file(
                doc_id="doc_ppt1",
                filename="week5_slides.pptx",
                mime_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
                raw_bytes=raw,
                storage_dir=tmp_path,
            )
            self.assertEqual(doc.title, "Week 5: Memory & Processes")
            self.assertEqual(doc.meta.page_count, 2)
            self.assertEqual(len(doc.sections), 2)
            self.assertIn("- Kernel manages virtual memory", doc.sections[0].content_md)
            self.assertIn("  - Page tables isolate processes", doc.sections[0].content_md)
            self.assertIn("> **Speaker Notes:** Emphasize page fault handling in tutorial.", doc.sections[0].content_md)
            self.assertIn("/api/documents/doc_ppt1/assets/slide1_img1.png", doc.sections[0].content_md)
            self.assertIn("| Mechanism | CPU Overhead |", doc.sections[1].content_md)
            self.assertIn("| Polling | High |", doc.sections[1].content_md)
            assets = list((tmp_path / "assets" / "doc_ppt1").glob("*"))
            self.assertEqual(len(assets), 1)

            with self.assertRaises(ParseError) as corrupt_ctx:
                parse_uploaded_file(
                    doc_id="doc_ppt_bad",
                    filename="corrupt.pptx",
                    mime_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
                    raw_bytes=b"not a zip archive",
                    storage_dir=tmp_path,
                )
            self.assertEqual(corrupt_ctx.exception.status_code, 422)
            self.assertEqual(corrupt_ctx.exception.code, "CORRUPT_PPTX")

            blank_raw = _make_pptx_bytes(empty_text=True)
            with self.assertRaises(ParseError) as blank_ctx:
                parse_uploaded_file(
                    doc_id="doc_ppt_empty",
                    filename="blank.pptx",
                    mime_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
                    raw_bytes=blank_raw,
                    storage_dir=tmp_path,
                )
            self.assertEqual(blank_ctx.exception.status_code, 422)
            self.assertEqual(blank_ctx.exception.code, "EMPTY_DOCUMENT_TEXT")

    def test_text_pdf_extracts_heading_and_embedded_asset(self):
        raw = _make_text_pdf_with_heading_and_image()
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            doc = parse_uploaded_file(
                doc_id="doc_p1",
                filename="os_lec.pdf",
                mime_type="application/pdf",
                raw_bytes=raw,
                storage_dir=tmp_path,
            )
            self.assertFalse(doc.meta.ocr_used)
            self.assertEqual(doc.meta.page_count, 1)
            self.assertIn("Process Scheduling", doc.title)
            full_md = "\n".join(s.content_md for s in doc.sections)
            self.assertIn("/api/documents/doc_p1/assets/", full_md)
            assets = list((tmp_path / "assets" / "doc_p1").glob("*"))
            self.assertEqual(len(assets), 1)

    def test_scanned_pdf_triggers_ocr_branch_and_blank_image_fails_cleanly(self):
        scanned_pdf = _make_scanned_image_only_pdf(num_pages=2, text_label="PROCESS")
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            with patch("pytesseract.image_to_string", return_value="Scanned Lecture Page: Process Context Switch"):
                doc = parse_uploaded_file(
                    doc_id="doc_ocr1",
                    filename="scanned.pdf",
                    mime_type="application/pdf",
                    raw_bytes=scanned_pdf,
                    storage_dir=tmp_path,
                )
                self.assertTrue(doc.meta.ocr_used)
                self.assertEqual(len(doc.sections), 2)
                self.assertIn("Process Context Switch", doc.sections[0].content_md)

            # Pure image with zero recognized text -> 422 EMPTY_DOCUMENT_TEXT
            with patch("pytesseract.image_to_string", return_value="   \n  "):
                with self.assertRaises(ParseError) as ctx:
                    parse_uploaded_file(
                        doc_id="doc_blank_ocr",
                        filename="photo_only.pdf",
                        mime_type="application/pdf",
                        raw_bytes=scanned_pdf,
                        storage_dir=tmp_path,
                    )
                self.assertEqual(ctx.exception.status_code, 422)
                self.assertEqual(ctx.exception.code, "EMPTY_DOCUMENT_TEXT")

    def test_ocr_page_limit_exact_boundary_vs_exceeded(self):
        two_page_scan = _make_scanned_image_only_pdf(num_pages=2)
        three_page_scan = _make_scanned_image_only_pdf(num_pages=3)
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {"OCR_MAX_PAGES": "2"}):
            with patch("pytesseract.image_to_string", return_value="Valid OCR text on page"):
                # Exact limit = 2 pages -> succeeds
                ok_doc = parse_uploaded_file(
                    doc_id="doc_lim_ok",
                    filename="scan2.pdf",
                    mime_type="application/pdf",
                    raw_bytes=two_page_scan,
                    storage_dir=Path(tmp),
                )
                self.assertTrue(ok_doc.meta.ocr_used)

                # Limit + 1 = 3 pages -> 413 OCR_PAGE_LIMIT_EXCEEDED
                with self.assertRaises(ParseError) as ctx:
                    parse_uploaded_file(
                        doc_id="doc_lim_over",
                        filename="scan3.pdf",
                        mime_type="application/pdf",
                        raw_bytes=three_page_scan,
                        storage_dir=Path(tmp),
                    )
                self.assertEqual(ctx.exception.status_code, 413)
                self.assertEqual(ctx.exception.code, "OCR_PAGE_LIMIT_EXCEEDED")

    def test_sparse_digital_slide_pdf_uses_digital_layer_and_images_without_ocr(self):
        import pymupdf as fitz

        doc_pdf = fitz.open()
        titles = [
            "Computer Deconstruction",
            "CPU",
            "RAM module",
            "GPU, timer, expansion slots",
            "EOF",
        ]
        for idx, title in enumerate(titles):
            page = doc_pdf.new_page(width=842, height=595)
            page.insert_text((48, 72), title, fontsize=28)
            if title != "EOF":
                slide_img = _make_png_bytes(220 + idx * 10, 120, draw_text=f"SLIDE {idx + 1}")
                page.insert_image(fitz.Rect(60, 140, 360, 320), stream=slide_img)
                tiny_icon = _make_png_bytes(20 + idx, 20)
                page.insert_image(fitz.Rect(10, 10, 30, 30), stream=tiny_icon)

        raw_pdf = doc_pdf.tobytes()
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            parsed = parse_uploaded_file(
                doc_id="doc_slide_sparse",
                filename="Computer Deconstruction.pdf",
                mime_type="application/pdf",
                raw_bytes=raw_pdf,
                storage_dir=tmp_path,
            )
            self.assertFalse(parsed.meta.ocr_used)
            self.assertEqual(parsed.meta.page_count, 5)
            self.assertEqual(
                [s.heading for s in parsed.sections],
                ["Computer Deconstruction", "CPU", "RAM module", "GPU, timer, expansion slots"],
            )
            for sec in parsed.sections:
                self.assertIn("/api/documents/doc_slide_sparse/assets/", sec.content_md)
                self.assertNotIn("(OCR)", sec.heading)
            assets = list((tmp_path / "assets" / "doc_slide_sparse").glob("*"))
            self.assertEqual(len(assets), 4)

    def test_ocr_cleaner_strips_pcb_texture_and_border_gibberish(self):
        scanned_pdf = _make_scanned_image_only_pdf(num_pages=1, text_label="HARDWARE")
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            with patch(
                "pytesseract.image_to_string",
                return_value='—_"~ 2\nPRPPPPPeePePerereretirieririeiiiiiiyy',
            ):
                with self.assertRaises(ParseError) as ctx:
                    parse_uploaded_file(
                        doc_id="doc_ocr_noise_only",
                        filename="noise_only.pdf",
                        mime_type="application/pdf",
                        raw_bytes=scanned_pdf,
                        storage_dir=tmp_path,
                    )
                self.assertEqual(ctx.exception.status_code, 422)
                self.assertEqual(ctx.exception.code, "EMPTY_DOCUMENT_TEXT")

            with patch(
                "pytesseract.image_to_string",
                return_value='Power supply\n—_"~ 2\nPCI expansion ports |\nPRPPPPPeePePerereretirieririeiiiiiiyy',
            ):
                ok_doc = parse_uploaded_file(
                    doc_id="doc_ocr_mixed",
                    filename="mixed_scan.pdf",
                    mime_type="application/pdf",
                    raw_bytes=scanned_pdf,
                    storage_dir=tmp_path,
                )
                self.assertTrue(ok_doc.meta.ocr_used)
                body = ok_doc.sections[0].content_md
                self.assertIn("Power supply", body)
                self.assertIn("PCI expansion ports", body)
                self.assertNotIn("PRPPPPP", body)
                self.assertNotIn('—_"~', body)


class TestRoleBIdempotencyPersistenceAndSecurity(unittest.TestCase):
    def test_idempotency_incremental_langs_force_retry_and_restart_recovery(self):
        call_counter = {"translate": 0}

        def counted_stub_translate(doc, langs, progress_cb=None):
            from backend.stub_model import stub_translate

            call_counter["translate"] += 1
            return stub_translate(doc, langs, progress_cb)

        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {"USE_STUB_MODEL": "1"}):
            tmp_path = Path(tmp)
            with patch("backend.app.stub_translate", side_effect=counted_stub_translate):
                app = create_app(storage_dir=tmp_path)
                client = TestClient(app)

                up = client.post(
                    "/api/documents",
                    files={"file": ("notes.md", b"# Heading\nA **Process** runs.", "text/markdown")},
                )
                self.assertEqual(up.status_code, 201)
                doc_id = up.json()["id"]

                # 1st request for ['zh'] -> invokes model
                r1 = client.post(f"/api/documents/{doc_id}/translate", json={"target_langs": ["zh"]})
                self.assertEqual(r1.status_code, 202)
                self.assertEqual(call_counter["translate"], 1)

                # 2nd duplicate request for ['zh'] (force=False) -> idempotent! 0 extra model calls!
                r2 = client.post(f"/api/documents/{doc_id}/translate", json={"target_langs": ["zh"]})
                self.assertEqual(r2.json()["status"], "done")
                self.assertEqual(call_counter["translate"], 1)

                # Incremental request adding 'ms' -> translates ONLY missing 'ms' and merges ['zh', 'ms']!
                r3 = client.post(f"/api/documents/{doc_id}/translate", json={"target_langs": ["zh", "ms"]})
                self.assertEqual(r3.status_code, 202)
                self.assertEqual(call_counter["translate"], 2)
                detail = client.get(f"/api/documents/{doc_id}").json()
                self.assertEqual(detail["tasks"]["translation"]["data"]["target_langs"], ["zh", "ms"])

                # Force=True -> re-executes explicitly
                client.post(f"/api/documents/{doc_id}/translate", json={"target_langs": ["zh"], "force": True})
                self.assertEqual(call_counter["translate"], 3)

            # Persistence across restart + stale 'running' recovery check
            store = DocumentStore(tmp_path)
            store.update_tasks(doc_id, lambda b: setattr(b.summary, "status", "running"))
            restarted_store = DocumentStore(tmp_path)
            recovered = restarted_store.get(doc_id)
            self.assertIsNotNone(recovered)
            self.assertEqual(recovered.tasks.summary.status, "failed")
            self.assertEqual(recovered.tasks.summary.error.code, "SERVER_RESTARTED")


if __name__ == "__main__":
    unittest.main()
