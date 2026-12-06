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
