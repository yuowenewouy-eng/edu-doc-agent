"""FastAPI backend exposing the v2.1 7-endpoint REST contract + optional SPA static hosting."""

from __future__ import annotations

import asyncio
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Optional

from fastapi import BackgroundTasks, FastAPI, File, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.parser import MAX_UPLOAD_BYTES, ParseError, parse_uploaded_file
from backend.storage import DocumentStore
from backend.stub_model import stub_analyze, stub_summarize, stub_translate
from model.client import ModelLayerError, analyze, summarize, translate
from model.schemas import (
    AnalyzeRequest,
    DocumentDetailResponse,
    ErrorDetail,
    ErrorResponse,
    SummarizeRequest,
    TranslateRequest,
    Translation,
    TriggerTaskResponse,
    UploadDocumentResponse,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIST = REPO_ROOT / "frontend" / "dist"


class ApiException(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _use_stub() -> bool:
    return os.environ.get("USE_STUB_MODEL", "0").strip().lower() in {"1", "true", "yes"}


def create_app(storage_dir: Optional[Path] = None) -> FastAPI:
    resolved_storage = storage_dir or Path(os.environ.get("STORAGE_DIR", str(REPO_ROOT / "data")))
    store = DocumentStore(resolved_storage)
    max_workers = max(1, int(os.environ.get("MODEL_MAX_WORKERS", "2")))
    executor = ThreadPoolExecutor(max_workers=max_workers)

    app = FastAPI(
        title="Edu-Doc-Agent API",
        version="2.1.0",
        description="Precision Academic Translation, Summary & Pedagogical Analysis Agent",
    )
    app.state.store = store

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(ApiException)
    async def handle_api_exc(_req: Request, exc: ApiException):
        return JSONResponse(
            status_code=exc.status_code,
            content=ErrorResponse(error=ErrorDetail(code=exc.code, message=exc.message)).model_dump(),
        )

    @app.exception_handler(ParseError)
    async def handle_parse_exc(_req: Request, exc: ParseError):
        return JSONResponse(
            status_code=exc.status_code,
            content=ErrorResponse(error=ErrorDetail(code=exc.code, message=exc.message)).model_dump(),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_exc(_req: Request, exc: RequestValidationError):
        return JSONResponse(
            status_code=422,
            content=ErrorResponse(
                error=ErrorDetail(code="VALIDATION_ERROR", message=str(exc.errors()))
            ).model_dump(),
        )

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    @app.post("/api/documents", response_model=UploadDocumentResponse, status_code=201)
    async def upload_document(file: UploadFile = File(...)):
        raw = await file.read(MAX_UPLOAD_BYTES + 1)
        doc_id = f"doc_{uuid.uuid4().hex[:10]}"
        doc = parse_uploaded_file(
            doc_id=doc_id,
            filename=file.filename or "upload.txt",
            mime_type=file.content_type or "application/octet-stream",
            raw_bytes=raw,
            storage_dir=resolved_storage,
        )
        store.save_new_document(doc)
        return UploadDocumentResponse(id=doc_id, document=doc)

    @app.get("/api/documents/{doc_id}", response_model=DocumentDetailResponse)
    async def get_document(doc_id: str):
        record = store.get(doc_id)
        if not record:
            raise ApiException("DOCUMENT_NOT_FOUND", f"Document '{doc_id}' does not exist.", 404)
        return record

    @app.get("/api/documents/{doc_id}/assets/{asset_name:path}")
    async def get_document_asset(doc_id: str, asset_name: str):
        if ".." in doc_id or "/" in doc_id or "\\" in doc_id:
            raise ApiException("INVALID_PATH", "Invalid document identifier.", 400)
        if ".." in asset_name or "/" in asset_name or "\\" in asset_name:
            raise ApiException("INVALID_ASSET_NAME", "Path traversal is not allowed.", 400)

        base_dir = (resolved_storage / "assets" / doc_id).resolve()
        asset_path = (base_dir / asset_name).resolve()
        if base_dir not in asset_path.parents or not asset_path.is_file():
            raise ApiException("ASSET_NOT_FOUND", f"Asset '{asset_name}' not found.", 404)
        return FileResponse(asset_path)

    async def _run_with_timeout_and_retry(fn, *args):
        timeout_sec = float(os.environ.get("MODEL_TIMEOUT_SEC", "180"))
        loop = asyncio.get_running_loop()
        last_exc: Optional[Exception] = None
        for _attempt in range(2):
            try:
                return await asyncio.wait_for(
                    loop.run_in_executor(executor, fn, *args),
                    timeout=timeout_sec,
                )
            except Exception as exc:
                last_exc = exc
        raise last_exc  # type: ignore[misc]

    @app.post("/api/documents/{doc_id}/translate", response_model=TriggerTaskResponse, status_code=202)
    async def trigger_translate(
        doc_id: str,
        background_tasks: BackgroundTasks,
        req: TranslateRequest = TranslateRequest(),
    ):
        record = store.get(doc_id)
        if not record:
            raise ApiException("DOCUMENT_NOT_FOUND", f"Document '{doc_id}' does not exist.", 404)

        requested_langs = list(dict.fromkeys(l.strip().lower() for l in req.target_langs if l.strip()))
        if not requested_langs:
            raise ApiException("INVALID_TARGET_LANGS", "target_langs cannot be empty.", 422)

        cur = record.tasks.translation
        existing_items = {i.lang: i for i in (cur.data.items if cur.data else [])}
        missing_langs = requested_langs if req.force else [l for l in requested_langs if l not in existing_items]

        if cur.status == "running" and not req.force:
            return TriggerTaskResponse(id=doc_id, task="translation", status="running")
        if cur.status == "done" and not missing_langs and not req.force:
            return TriggerTaskResponse(id=doc_id, task="translation", status="done")

        langs_to_run = requested_langs if req.force else missing_langs
        store.update_tasks(
            doc_id,
            lambda b: setattr(b.translation, "status", "running")
            or setattr(b.translation, "error", None)
            or setattr(b.translation, "progress", f"0/{len(langs_to_run)} langs"),
        )

        async def _worker():
            def _progress(msg: str) -> None:
                store.update_tasks(doc_id, lambda b: setattr(b.translation, "progress", msg))

            try:
                fn = stub_translate if _use_stub() else translate
                new_tr = await _run_with_timeout_and_retry(fn, record.document, langs_to_run, _progress)
                merged_map = {} if req.force else dict(existing_items)
                for item in new_tr.items:
                    merged_map[item.lang] = item
                all_langs = list(merged_map.keys())
                merged = Translation(target_langs=all_langs, items=list(merged_map.values()))

                def _done(b):
                    b.translation.status = "done"
                    b.translation.progress = None
                    b.translation.data = merged
                    b.translation.error = None

                store.update_tasks(doc_id, _done)
            except Exception as exc:
                code = getattr(exc, "code", "TRANSLATION_FAILED")
                err = ErrorDetail(code=code, message=str(exc))

                def _fail(b):
                    b.translation.status = "failed"
                    b.translation.progress = None
                    b.translation.error = err

                store.update_tasks(doc_id, _fail)

        background_tasks.add_task(_worker)
        return TriggerTaskResponse(id=doc_id, task="translation", status="running")

    @app.post("/api/documents/{doc_id}/summarize", response_model=TriggerTaskResponse, status_code=202)
    async def trigger_summarize(
        doc_id: str,
        background_tasks: BackgroundTasks,
        req: SummarizeRequest = SummarizeRequest(),
    ):
        record = store.get(doc_id)
        if not record:
            raise ApiException("DOCUMENT_NOT_FOUND", f"Document '{doc_id}' does not exist.", 404)

        cur = record.tasks.summary
        if not req.force and cur.status in {"running", "done"}:
            return TriggerTaskResponse(id=doc_id, task="summary", status=cur.status)

        store.update_tasks(
            doc_id,
            lambda b: setattr(b.summary, "status", "running")
            or setattr(b.summary, "error", None)
            or setattr(b.summary, "progress", "Summarizing sections..."),
        )

        async def _worker():
            try:
                fn = stub_summarize if _use_stub() else summarize
                res = await _run_with_timeout_and_retry(fn, record.document, req.helper_lang)

                def _done(b):
                    b.summary.status = "done"
                    b.summary.progress = None
                    b.summary.data = res
                    b.summary.error = None

                store.update_tasks(doc_id, _done)
            except Exception as exc:
                code = getattr(exc, "code", "SUMMARY_FAILED")
                err = ErrorDetail(code=code, message=str(exc))

                def _fail(b):
                    b.summary.status = "failed"
                    b.summary.progress = None
                    b.summary.error = err

                store.update_tasks(doc_id, _fail)

        background_tasks.add_task(_worker)
        return TriggerTaskResponse(id=doc_id, task="summary", status="running")

    @app.post("/api/documents/{doc_id}/analyze", response_model=TriggerTaskResponse, status_code=202)
    async def trigger_analyze(
        doc_id: str,
        background_tasks: BackgroundTasks,
        req: AnalyzeRequest = AnalyzeRequest(),
    ):
        record = store.get(doc_id)
        if not record:
            raise ApiException("DOCUMENT_NOT_FOUND", f"Document '{doc_id}' does not exist.", 404)

        cur = record.tasks.analysis
        if (
            not req.force
            and cur.status in {"running", "done"}
            and (cur.data is None or cur.data.helper_lang == req.helper_lang)
        ):
            return TriggerTaskResponse(id=doc_id, task="analysis", status=cur.status)

        store.update_tasks(
            doc_id,
            lambda b: setattr(b.analysis, "status", "running")
            or setattr(b.analysis, "error", None)
            or setattr(b.analysis, "progress", "Generating structure, outline & quiz..."),
        )

        async def _worker():
            try:
                fn = stub_analyze if _use_stub() else analyze
                res = await _run_with_timeout_and_retry(fn, record.document, req.helper_lang)

                def _done(b):
                    b.analysis.status = "done"
                    b.analysis.progress = None
                    b.analysis.data = res
                    b.analysis.error = None

                store.update_tasks(doc_id, _done)
            except Exception as exc:
                code = getattr(exc, "code", "ANALYSIS_FAILED")
                err = ErrorDetail(code=code, message=str(exc))

                def _fail(b):
                    b.analysis.status = "failed"
                    b.analysis.progress = None
                    b.analysis.error = err

                store.update_tasks(doc_id, _fail)

        background_tasks.add_task(_worker)
        return TriggerTaskResponse(id=doc_id, task="analysis", status="running")

    # Single-container SPA hosting for hackathon Live Link deployment
    if FRONTEND_DIST.is_dir() and (FRONTEND_DIST / "index.html").is_file():
        assets_subdir = FRONTEND_DIST / "assets"
        if assets_subdir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_subdir)), name="spa-assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        async def serve_spa(full_path: str):
            if full_path == "api" or full_path.startswith("api/"):
                raise ApiException("ENDPOINT_NOT_FOUND", f"API endpoint '/{full_path}' not found.", 404)
            candidate = (FRONTEND_DIST / full_path).resolve()
            if FRONTEND_DIST.resolve() in candidate.parents and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(FRONTEND_DIST / "index.html")

    return app


app = create_app()
