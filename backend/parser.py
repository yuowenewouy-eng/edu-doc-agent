"""Document parser supporting Markdown, Plain Text, Word (.docx), PowerPoint (.pptx), and PDF with OCR fallback (Role B)."""

from __future__ import annotations

import io
import os
import posixpath
import re
import shutil
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from statistics import median

from model.schemas import Document, DocumentMeta, Section

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".pptx", ".md", ".markdown", ".txt"}
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB

_WINDOWS_TESSERACT_CANDIDATES = (
    Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe"),
    Path(r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe"),
    Path.home() / "AppData" / "Local" / "Programs" / "Tesseract-OCR" / "tesseract.exe",
)


class ParseError(RuntimeError):
    def __init__(self, code: str, message: str, status_code: int = 422) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _configure_tesseract_if_needed(pytesseract_mod) -> None:
    env_cmd = os.environ.get("TESSERACT_CMD", "").strip()
    if env_cmd and Path(env_cmd).is_file():
        pytesseract_mod.pytesseract.tesseract_cmd = env_cmd
        return
    if shutil.which("tesseract"):
        return
    for candidate in _WINDOWS_TESSERACT_CANDIDATES:
        if candidate.is_file():
            pytesseract_mod.pytesseract.tesseract_cmd = str(candidate)
            return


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
            heading = current_heading or (
                fallback_title if not sections else f"Section {len(sections) + 1}"
            )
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


def _docx_table_to_markdown(table) -> str:
    rows_data: list[list[str]] = []
    for row in table.rows:
        cells = [re.sub(r"\s+", " ", (c.text or "").strip()).replace("|", "\\|") for c in row.cells]
        if any(cells):
            rows_data.append(cells)
    if not rows_data:
        return ""
    col_count = max(len(r) for r in rows_data)
    padded = [r + [""] * (col_count - len(r)) for r in rows_data]
    header = "| " + " | ".join(padded[0]) + " |"
    sep = "| " + " | ".join(["---"] * col_count) + " |"
    body_lines = ["| " + " | ".join(r) + " |" for r in padded[1:]]
    return "\n".join([header, sep, *body_lines])


def _parse_docx(
    raw_bytes: bytes,
    doc_id: str,
    assets_dir: Path,
    fallback_title: str,
) -> tuple[str, list[Section], int]:
    try:
        import docx  # type: ignore
        from docx.oxml.table import CT_Tbl  # type: ignore
        from docx.oxml.text.paragraph import CT_P  # type: ignore
        from docx.table import Table  # type: ignore
        from docx.text.paragraph import Paragraph  # type: ignore
    except ImportError as exc:
        raise ParseError("MISSING_DEPENDENCY", "python-docx is required to parse .docx files.", 500) from exc

    document = docx.Document(io.BytesIO(raw_bytes))
    md_lines: list[str] = []

    # Extract embedded images from relationships
    saved_assets: list[str] = []
    for rel in document.part.rels.values():
        if "image" in getattr(rel, "target_ref", ""):
            assets_dir.mkdir(parents=True, exist_ok=True)
            idx = len(saved_assets) + 1
            ext = Path(rel.target_ref).suffix or ".png"
            asset_name = f"docx_img_{idx}{ext}"
            (assets_dir / asset_name).write_bytes(rel.target_part.blob)
            saved_assets.append(asset_name)

    # Iterate paragraphs and tables in exact document body order
    for child in document.element.body.iterchildren():
        if isinstance(child, CT_P):
            para = Paragraph(child, document)
            txt = para.text.strip()
            if not txt:
                continue
            style_name = (para.style.name if para.style else "").lower()
            if style_name.startswith("heading"):
                digits = re.findall(r"\d+", style_name)
                lvl = min(6, max(1, int(digits[0]))) if digits else 1
                md_lines.append(f"{'#' * lvl} {txt}")
            elif style_name == "title":
                md_lines.append(f"# {txt}")
            else:
                md_lines.append(txt)
            md_lines.append("")
        elif isinstance(child, CT_Tbl):
            tbl_md = _docx_table_to_markdown(Table(child, document))
            if tbl_md:
                md_lines.append(tbl_md)
                md_lines.append("")

    for idx, asset_name in enumerate(saved_assets, start=1):
        md_lines.append(f"![figure-{idx}](/api/documents/{doc_id}/assets/{asset_name})")

    full_md = "\n".join(md_lines).strip()
    if not full_md:
        raise ParseError("EMPTY_DOCUMENT_TEXT", "No readable text found in Word document.", 422)
    title, sections = split_markdown_into_sections(full_md, fallback_title)
    return title, sections, 1


_PPTX_P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
_PPTX_A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
_PPTX_R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
_PPTX_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
_BROWSER_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"}


def _pptx_resolve_target(base_dir: str, target: str) -> str:
    if target.startswith("/"):
        return target.lstrip("/")
    return posixpath.normpath(posixpath.join(base_dir, target))


def _pptx_read_rels(zf: zipfile.ZipFile, rels_path: str, base_dir: str) -> dict[str, tuple[str, str]]:
    if rels_path not in zf.namelist():
        return {}
    rels: dict[str, tuple[str, str]] = {}
    root = ET.fromstring(zf.read(rels_path))
    for rel in root.findall(f"{{{_PPTX_REL_NS}}}Relationship"):
        if rel.attrib.get("TargetMode", "") == "External":
            continue
        rid = rel.attrib.get("Id", "").strip()
        rtype = rel.attrib.get("Type", "").strip()
        target = rel.attrib.get("Target", "").strip()
        if rid and target:
            rels[rid] = (rtype, _pptx_resolve_target(base_dir, target))
    return rels


def _pptx_para_text(p_el: ET.Element) -> str:
    parts: list[str] = []
    for node in p_el.iter():
        lname = node.tag.rsplit("}", 1)[-1]
        if lname == "t" and node.text:
            parts.append(node.text)
        elif lname == "br":
            parts.append(" ")
        elif lname == "tab":
            parts.append(" ")
    return re.sub(r"\s+", " ", "".join(parts)).strip()


def _pptx_table_to_markdown(tbl_el: ET.Element) -> str:
    rows_data: list[list[str]] = []
    for tr in tbl_el.findall(f"./{{{_PPTX_A_NS}}}tr"):
        cells: list[str] = []
        for tc in tr.findall(f"./{{{_PPTX_A_NS}}}tc"):
            p_texts = [_pptx_para_text(p) for p in tc.findall(f".//{{{_PPTX_A_NS}}}p")]
            cell_txt = " ".join(t for t in p_texts if t).replace("|", "\\|")
            cells.append(cell_txt)
        if any(cells):
            rows_data.append(cells)
    if not rows_data:
        return ""
    col_count = max(len(r) for r in rows_data)
    padded = [r + [""] * (col_count - len(r)) for r in rows_data]
    header = "| " + " | ".join(padded[0]) + " |"
    sep = "| " + " | ".join(["---"] * col_count) + " |"
    body_lines = ["| " + " | ".join(r) + " |" for r in padded[1:]]
    return "\n".join([header, sep, *body_lines])


def _parse_pptx(
    raw_bytes: bytes,
    doc_id: str,
    assets_dir: Path,
    fallback_title: str,
) -> tuple[str, list[Section], int]:
    if not zipfile.is_zipfile(io.BytesIO(raw_bytes)):
        raise ParseError("CORRUPT_PPTX", "Failed to open PowerPoint (.pptx) archive.", 422)

    try:
        zf = zipfile.ZipFile(io.BytesIO(raw_bytes))
    except zipfile.BadZipFile as exc:
        raise ParseError("CORRUPT_PPTX", f"Invalid PowerPoint (.pptx) archive: {exc}", 422) from exc

    with zf:
        zf_names = set(zf.namelist())
        slide_paths: list[str] = []
        if "ppt/presentation.xml" in zf_names:
            try:
                pres_rels = _pptx_read_rels(zf, "ppt/_rels/presentation.xml.rels", "ppt")
                pres_root = ET.fromstring(zf.read("ppt/presentation.xml"))
                for sld_id in pres_root.findall(f".//{{{_PPTX_P_NS}}}sldIdLst/{{{_PPTX_P_NS}}}sldId"):
                    rid = sld_id.attrib.get(f"{{{_PPTX_R_NS}}}id", "").strip()
                    if rid in pres_rels:
                        spath = pres_rels[rid][1]
                        if spath in zf_names and spath not in slide_paths:
                            slide_paths.append(spath)
            except ET.ParseError:
                slide_paths = []

        if not slide_paths:
            numbered: list[tuple[int, str]] = []
            for name in zf_names:
                m = re.fullmatch(r"ppt/slides/slide(\d+)\.xml", name)
                if m:
                    numbered.append((int(m.group(1)), name))
            numbered.sort(key=lambda item: item[0])
            slide_paths = [name for _, name in numbered]

        if not slide_paths:
            raise ParseError("EMPTY_DOCUMENT_TEXT", "Uploaded PowerPoint presentation has 0 slides.", 422)

        sections: list[Section] = []
        first_slide_title = ""
        total_visible_chars = 0
        img_counter = 0

        for s_idx, spath in enumerate(slide_paths, start=1):
            try:
                slide_root = ET.fromstring(zf.read(spath))
            except ET.ParseError as exc:
                raise ParseError("CORRUPT_PPTX", f"Failed to parse XML for slide {s_idx}: {exc}", 422) from exc

            slide_dir = posixpath.dirname(spath)
            slide_file = posixpath.basename(spath)
            slide_rels = _pptx_read_rels(zf, f"{slide_dir}/_rels/{slide_file}.rels", slide_dir)

            slide_title = ""
            body_blocks: list[str] = []

            def _walk_container(container: ET.Element) -> None:
                nonlocal slide_title, img_counter
                for child in container:
                    lname = child.tag.rsplit("}", 1)[-1]
                    if lname == "grpSp":
                        _walk_container(child)
                    elif lname == "sp":
                        ph = child.find(f"./{{{_PPTX_P_NS}}}nvSpPr/{{{_PPTX_P_NS}}}nvPr/{{{_PPTX_P_NS}}}ph")
                        ph_type = (ph.attrib.get("type", "") if ph is not None else "").strip()
                        if ph_type in {"sldNum", "ftr", "dt", "hdr"}:
                            continue

                        tx_body = child.find(f"./{{{_PPTX_P_NS}}}txBody")
                        if tx_body is None:
                            continue
                        paras = tx_body.findall(f"./{{{_PPTX_A_NS}}}p")
                        if ph_type in {"title", "ctrTitle"}:
                            t_lines = [_pptx_para_text(p) for p in paras]
                            joined = " ".join(t for t in t_lines if t).strip()
                            if joined and not slide_title:
                                slide_title = joined
                            elif joined:
                                body_blocks.append(f"**{joined}**")
                        elif ph_type == "subTitle":
                            s_lines = [_pptx_para_text(p) for p in paras]
                            joined = " ".join(t for t in s_lines if t).strip()
                            if joined:
                                body_blocks.append(f"**{joined}**")
                        else:
                            shape_lines: list[str] = []
                            for p_el in paras:
                                txt = _pptx_para_text(p_el)
                                if not txt:
                                    continue
                                p_pr = p_el.find(f"./{{{_PPTX_A_NS}}}pPr")
                                lvl = 0
                                has_bullet = False
                                if p_pr is not None:
                                    raw_lvl = p_pr.attrib.get("lvl", "")
                                    if raw_lvl.isdigit():
                                        lvl = min(4, int(raw_lvl))
                                    no_bu = p_pr.find(f"./{{{_PPTX_A_NS}}}buNone") is not None
                                    explicit_bu = (
                                        p_pr.find(f"./{{{_PPTX_A_NS}}}buChar") is not None
                                        or p_pr.find(f"./{{{_PPTX_A_NS}}}buAutoNum") is not None
                                    )
                                    has_bullet = (not no_bu) and (
                                        explicit_bu or lvl > 0 or ph_type in {"body", "obj"}
                                    )
                                elif ph_type in {"body", "obj"}:
                                    has_bullet = True
                                if has_bullet:
                                    shape_lines.append(f"{'  ' * lvl}- {txt}")
                                else:
                                    shape_lines.append(txt)
                            if shape_lines:
                                body_blocks.append("\n".join(shape_lines))
                    elif lname == "graphicFrame":
                        tbl = child.find(f".//{{{_PPTX_A_NS}}}tbl")
                        if tbl is not None:
                            tbl_md = _pptx_table_to_markdown(tbl)
                            if tbl_md:
                                body_blocks.append(tbl_md)
                    elif lname == "pic":
                        blip = child.find(f".//{{{_PPTX_A_NS}}}blip")
                        if blip is None:
                            continue
                        rid = blip.attrib.get(f"{{{_PPTX_R_NS}}}embed", "").strip()
                        if rid not in slide_rels:
                            continue
                        img_zip_path = slide_rels[rid][1]
                        img_ext = Path(img_zip_path).suffix.lower()
                        if img_ext in _BROWSER_IMAGE_EXTS and img_zip_path in zf_names:
                            assets_dir.mkdir(parents=True, exist_ok=True)
                            img_counter += 1
                            asset_name = f"slide{s_idx}_img{img_counter}{img_ext}"
                            (assets_dir / asset_name).write_bytes(zf.read(img_zip_path))
                            body_blocks.append(
                                f"![slide-{s_idx}-img-{img_counter}](/api/documents/{doc_id}/assets/{asset_name})"
                            )

            sp_tree = slide_root.find(f".//{{{_PPTX_P_NS}}}cSld/{{{_PPTX_P_NS}}}spTree")
            if sp_tree is not None:
                _walk_container(sp_tree)

            # Extract speaker notes if linked
            notes_lines: list[str] = []
            for _rid, (rtype, target_path) in slide_rels.items():
                if rtype.endswith("/notesSlide") and target_path in zf_names:
                    try:
                        notes_root = ET.fromstring(zf.read(target_path))
                        for sp in notes_root.findall(f".//{{{_PPTX_P_NS}}}spTree/{{{_PPTX_P_NS}}}sp"):
                            ph = sp.find(f"./{{{_PPTX_P_NS}}}nvSpPr/{{{_PPTX_P_NS}}}nvPr/{{{_PPTX_P_NS}}}ph")
                            ph_type = (ph.attrib.get("type", "") if ph is not None else "").strip()
                            if ph_type in {"sldNum", "hdr", "ftr", "dt", "sldImg"}:
                                continue
                            for p_el in sp.findall(f".//{{{_PPTX_A_NS}}}p"):
                                txt = _pptx_para_text(p_el)
                                if txt:
                                    notes_lines.append(txt)
                    except ET.ParseError:
                        pass
            if notes_lines:
                body_blocks.append("> **Speaker Notes:** " + " ".join(notes_lines))

            if slide_title and not first_slide_title:
                first_slide_title = slide_title

            text_only = "\n".join(b for b in body_blocks if not b.startswith("!["))
            total_visible_chars += len(re.sub(r"\s+", "", f"{slide_title}{text_only}"))

            if slide_title or body_blocks:
                sec_heading = slide_title or f"Slide {s_idx}"
                sec_body = "\n\n".join(body_blocks).strip() or sec_heading
                sections.append(
                    Section(
                        id=f"sec-{len(sections) + 1}",
                        level=1,
                        heading=sec_heading,
                        content_md=sec_body,
                    )
                )

    if total_visible_chars == 0 or not sections:
        raise ParseError("EMPTY_DOCUMENT_TEXT", "No readable text found in PowerPoint presentation.", 422)

    return first_slide_title or fallback_title, sections, len(slide_paths)


def _extract_pdf_structured_markdown(pdf, doc_id: str, assets_dir: Path) -> tuple[str, int]:
    """Extract Markdown with font-size-aware headings and embedded image links from text-layer PDF."""
    font_sizes: list[float] = []
    for page in pdf:
        blocks = page.get_text("dict").get("blocks", [])
        for b in blocks:
            for line in b.get("lines", []):
                for span in line.get("spans", []):
                    txt = (span.get("text") or "").strip()
                    if txt:
                        # Weight by character length so body paragraphs dominate over short headings
                        font_sizes.extend([float(span.get("size", 11.0))] * min(len(txt), 200))

    body_size = median(font_sizes) if font_sizes else 11.0
    md_chunks: list[str] = []
    total_visible_chars = 0
    img_counter = 0

    for pno, page in enumerate(pdf, start=1):
        blocks = page.get_text("dict").get("blocks", [])
        page_lines: list[str] = []
        for b in blocks:
            if b.get("type") != 0:
                continue
            for line in b.get("lines", []):
                spans = line.get("spans", [])
                line_txt = "".join(s.get("text", "") for s in spans).strip()
                if not line_txt:
                    continue
                total_visible_chars += len(re.sub(r"\s+", "", line_txt))
                max_sz = max((float(s.get("size", body_size)) for s in spans), default=body_size)
                if len(line_txt) <= 120 and max_sz >= body_size * 1.35 and not line_txt.startswith("#"):
                    page_lines.append(f"# {line_txt}")
                elif len(line_txt) <= 120 and max_sz >= body_size * 1.18 and not line_txt.startswith("#"):
                    page_lines.append(f"## {line_txt}")
                else:
                    page_lines.append(line_txt)

        for img_info in page.get_images(full=True):
            xref = img_info[0]
            base_img = pdf.extract_image(xref)
            if base_img and base_img.get("image"):
                assets_dir.mkdir(parents=True, exist_ok=True)
                img_counter += 1
                ext = f".{base_img.get('ext', 'png')}"
                asset_name = f"page{pno}_img{img_counter}{ext}"
                (assets_dir / asset_name).write_bytes(base_img["image"])
                page_lines.append(
                    f"![page-{pno}-img-{img_counter}](/api/documents/{doc_id}/assets/{asset_name})"
                )

        if page_lines:
            md_chunks.append("\n\n".join(page_lines))

    return "\n\n".join(md_chunks), total_visible_chars


def _parse_pdf(
    raw_bytes: bytes,
    doc_id: str,
    assets_dir: Path,
    fallback_title: str,
) -> tuple[str, list[Section], bool, int]:
    try:
        import pymupdf as fitz  # type: ignore
    except ImportError:
        try:
            import fitz  # type: ignore
        except ImportError as exc:
            raise ParseError("MISSING_DEPENDENCY", "PyMuPDF is required to parse .pdf files.", 500) from exc

    try:
        pdf = fitz.open(stream=raw_bytes, filetype="pdf")
    except Exception as exc:
        raise ParseError("CORRUPT_PDF", f"Failed to open PDF stream: {exc}", 422) from exc

    page_count = len(pdf)
    if page_count == 0:
        raise ParseError("EMPTY_DOCUMENT_TEXT", "Uploaded PDF has 0 pages.", 422)

    structured_md, total_chars = _extract_pdf_structured_markdown(pdf, doc_id, assets_dir)
    avg_chars = total_chars / max(1, page_count)

    if avg_chars >= 30:
        title, sections = split_markdown_into_sections(structured_md, fallback_title)
        return title, sections, False, page_count

    # Scanned / image-only PDF branch -> OCR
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

    _configure_tesseract_if_needed(pytesseract)

    ocr_sections: list[Section] = []
    ocr_chars = 0
    for pno, page in enumerate(pdf, start=1):
        pix = page.get_pixmap(dpi=200)
        pil_img = Image.open(io.BytesIO(pix.tobytes("png")))
        try:
            ocr_txt = (pytesseract.image_to_string(pil_img) or "").strip()
        except Exception as exc:
            raise ParseError("OCR_ENGINE_ERROR", f"Tesseract OCR failed on page {pno}: {exc}", 422) from exc

        visible = re.sub(r"\s+", "", ocr_txt)
        ocr_chars += len(visible)
        if visible:
            ocr_sections.append(
                Section(
                    id=f"sec-{len(ocr_sections) + 1}",
                    level=1,
                    heading=f"Page {pno} (OCR)",
                    content_md=ocr_txt,
                )
            )

    if ocr_chars == 0 or not ocr_sections:
        raise ParseError(
            "EMPTY_DOCUMENT_TEXT",
            "Scanned PDF/image contains no recognizable text.",
            422,
        )

    return fallback_title, ocr_sections, True, page_count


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
        if not text.strip():
            raise ParseError("EMPTY_DOCUMENT_TEXT", "Uploaded text document contains only whitespace.", 422)
        title, sections = split_markdown_into_sections(text, fallback_title)
    elif ext == ".docx":
        title, sections, page_count = _parse_docx(raw_bytes, doc_id, assets_dir, fallback_title)
    elif ext == ".pptx":
        title, sections, page_count = _parse_pptx(raw_bytes, doc_id, assets_dir, fallback_title)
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
