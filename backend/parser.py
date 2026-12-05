"""Document parser supporting Markdown, Plain Text, Word (.docx), and PDF with OCR fallback."""

from __future__ import annotations

import io
import os
import re
from datetime import datetime, timezone
from pathlib import Path

from model.schemas import Document, DocumentMeta, Section

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".md", ".markdown", ".txt"}
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB


class ParseError(RuntimeError):
    def __init__(self, code: str, message: str, status_code: int = 422) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def detect_iso_lang(text: str) -> str:
    sample = text.strip()[:4000]
    if not sample:
        return "en"
    try:
        from langdetect import detect  # type: ignore

        lang = detect(sample)
        if lang.startswith("zh"):
            return "zh"
        return lang[:2].lower()
    except Exception:
        cjk_chars = len(re.findall(r"[\u4e00-\u9fff]", sample))
        return "zh" if cjk_chars > max(10, len(sample) * 0.1) else "en"


def split_markdown_into_sections(md_text: str, fallback_title: str) -> tuple[str, list[Section]]:
    lines = md_text.replace("\r\n", "\n").split("\n")
    sections: list[Section] = []
    doc_title = fallback_title
    current_heading = ""
    current_level = 1
    current_buf: list[str] = []
    in_code_fence = False

    def flush_section() -> None:
        nonlocal current_buf
        body = "\n".join(current_buf).strip()
        if current_heading or body:
            sec_id = f"sec-{len(sections) + 1}"
            heading = current_heading or (fallback_title if not sections else f"Section {len(sections) + 1}")
            sections.append(
                Section(
                    id=sec_id,
                    level=current_level,
                    heading=heading,
                    content_md=body or heading,
                )
            )
        current_buf = []

    for line in lines:
        if line.strip().startswith("```"):
            in_code_fence = not in_code_fence
            current_buf.append(line)
            continue

        if not in_code_fence:
            m = re.match(r"^(#{1,6})\s+(.+?)\s*$", line)
            if m:
                if current_heading or "\n".join(current_buf).strip():
                    flush_section()
                current_level = len(m.group(1))
                current_heading = m.group(2).strip()
                if current_level == 1 and doc_title == fallback_title:
                    doc_title = current_heading
                continue

        current_buf.append(line)

    flush_section()

    if not sections:
        raise ParseError("EMPTY_DOCUMENT_TEXT", "No readable text found in uploaded document.", 422)

    return doc_title, sections


def _parse_docx(raw_bytes: bytes, doc_id: str, assets_dir: Path, fallback_title: str) -> tuple[str, list[Section], int]:
    try:
        import docx  # type: ignore
    except ImportError as exc:
        raise ParseError("MISSING_DEPENDENCY", "python-docx is required to parse .docx files.", 500) from exc

    document = docx.Document(io.BytesIO(raw_bytes))
    assets_dir.mkdir(parents=True, exist_ok=True)
    md_lines: list[str] = []

    # Extract embedded images from relationships if present
    img_idx = 0
    for rel in document.part.rels.values():
        if "image" in rel.target_ref:
            img_idx += 1
            ext = Path(rel.target_ref).suffix or ".png"
            asset_name = f"docx_img_{img_idx}{ext}"
            (assets_dir / asset_name).write_bytes(rel.target_part.blob)

    for para in document.paragraphs:
        txt = para.text.strip()
        if not txt:
            continue
        style_name = (para.style.name if para.style else "").lower()
        if style_name.startswith("heading"):
            digits = re.findall(r"\d+", style_name)
            lvl = min(6, max(1, int(digits[0]))) if digits else 1
            md_lines.append(f"{'#' * lvl} {txt}")
        else:
            md_lines.append(txt)
        md_lines.append("")

    for idx in range(1, img_idx + 1):
        matches = list(assets_dir.glob(f"docx_img_{idx}.*"))
        if matches:
            md_lines.append(f"![figure-{idx}](/api/documents/{doc_id}/assets/{matches[0].name})")

    full_md = "\n".join(md_lines).strip()
    if not full_md:
        raise ParseError("EMPTY_DOCUMENT_TEXT", "No readable text found in Word document.", 422)
    title, sections = split_markdown_into_sections(full_md, fallback_title)
    return title, sections, 1


def _parse_pdf(raw_bytes: bytes, doc_id: str, assets_dir: Path, fallback_title: str) -> tuple[str, list[Section], bool, int]:
    try:
        import fitz  # PyMuPDF  # type: ignore
    except ImportError as exc:
        raise ParseError("MISSING_DEPENDENCY", "PyMuPDF is required to parse .pdf files.", 500) from exc

    pdf = fitz.open(stream=raw_bytes, filetype="pdf")
    page_count = len(pdf)
    if page_count == 0:
        raise ParseError("EMPTY_DOCUMENT_TEXT", "Uploaded PDF has 0 pages.", 422)

    assets_dir.mkdir(parents=True, exist_ok=True)
    page_texts: list[str] = []
    total_chars = 0
    img_counter = 0

    for pno, page in enumerate(pdf, start=1):
        txt = (page.get_text("text") or "").strip()
        total_chars += len(re.sub(r"\s+", "", txt))
        img_refs: list[str] = []
        for img_info in page.get_images(full=True):
            xref = img_info[0]
            base_img = pdf.extract_image(xref)
            if base_img and base_img.get("image"):
                img_counter += 1
                ext = f".{base_img.get('ext', 'png')}"
                asset_name = f"page{pno}_img{img_counter}{ext}"
                (assets_dir / asset_name).write_bytes(base_img["image"])
                img_refs.append(f"![page-{pno}-img-{img_counter}](/api/documents/{doc_id}/assets/{asset_name})")
        combined_page = "\n\n".join(part for part in [txt, *img_refs] if part)
        page_texts.append((pno, combined_page))

    ocr_used = False
    avg_chars = total_chars / max(1, page_count)
    if avg_chars < 30:
        max_ocr_pages = int(os.environ.get("OCR_MAX_PAGES", "30"))
        if page_count > max_ocr_pages:
            raise ParseError(
                "OCR_PAGE_LIMIT_EXCEEDED",
                f"Scanned PDF has {page_count} pages, exceeding OCR_MAX_PAGES={max_ocr_pages}.",
                413,
            )
        try:
            import pytesseract  # type: ignore
            from PIL import Image  # type: ignore
        except ImportError as exc:
            raise ParseError(
                "OCR_UNAVAILABLE",
                "Scanned PDF detected but pytesseract/Pillow is not installed.",
                422,
            ) from exc

        ocr_pages: list[tuple[int, str]] = []
        ocr_chars = 0
        for pno, page in enumerate(pdf, start=1):
            pix = page.get_pixmap(dpi=200)
            pil_img = Image.open(io.BytesIO(pix.tobytes("png")))
            try:
                ocr_txt = (pytesseract.image_to_string(pil_img) or "").strip()
            except Exception as exc:
                raise ParseError("OCR_ENGINE_ERROR", f"Tesseract OCR failed on page {pno}: {exc}", 422) from exc
            ocr_chars += len(re.sub(r"\s+", "", ocr_txt))
            ocr_pages.append((pno, ocr_txt))

        if ocr_chars == 0:
            raise ParseError("EMPTY_DOCUMENT_TEXT", "Scanned PDF/image contains no recognizable text.", 422)
        ocr_used = True
        page_texts = ocr_pages

    sections = [
        Section(
            id=f"sec-{idx}",
            level=1,
            heading=f"Page {pno}",
            content_md=content or f"(Page {pno})",
        )
        for idx, (pno, content) in enumerate(page_texts, start=1)
        if content.strip()
    ]
    if not sections:
        raise ParseError("EMPTY_DOCUMENT_TEXT", "No readable content extracted from PDF.", 422)

    return fallback_title, sections, ocr_used, page_count


def parse_uploaded_file(
    *,
    doc_id: str,
    filename: str,
    mime_type: str,
    raw_bytes: bytes,
    storage_dir: Path,
) -> Document:
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise ParseError("FILE_TOO_LARGE", "Uploaded file exceeds the 50MB limit.", 413)
    if len(raw_bytes) == 0:
        raise ParseError("EMPTY_FILE", "Uploaded file is empty.", 422)

    safe_name = Path(filename or "document.txt").name
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ParseError(
            "UNSUPPORTED_FILE_TYPE",
            f"Unsupported extension '{ext}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}",
            415,
        )

    fallback_title = Path(safe_name).stem or "Untitled Document"
    assets_dir = storage_dir / "assets" / doc_id
    ocr_used = False
    page_count = None

    if ext in {".md", ".markdown", ".txt"}:
        try:
            text = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            text = raw_bytes.decode("utf-8", errors="replace")
        title, sections = split_markdown_into_sections(text, fallback_title)
    elif ext == ".docx":
        title, sections, page_count = _parse_docx(raw_bytes, doc_id, assets_dir, fallback_title)
    elif ext == ".pdf":
        title, sections, ocr_used, page_count = _parse_pdf(raw_bytes, doc_id, assets_dir, fallback_title)
    else:
        raise ParseError("UNSUPPORTED_FILE_TYPE", f"Unsupported file format: {ext}", 415)

    combined_text = "\n".join(s.content_md for s in sections)
    source_lang = detect_iso_lang(combined_text)

    return Document(
        id=doc_id,
        title=title,
        source_lang=source_lang,
        mime_type=mime_type or "application/octet-stream",
        sections=sections,
        meta=DocumentMeta(
            filename=safe_name,
            uploaded_at=datetime.now(timezone.utc).isoformat(),
            ocr_used=ocr_used,
            page_count=page_count,
        ),
    )
