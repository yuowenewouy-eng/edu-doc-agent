"""SQLite-backed persistence store for Documents and Task bundles (Role B R5)."""

from __future__ import annotations

from contextlib import closing, contextmanager
import sqlite3
import threading
from pathlib import Path
from typing import Iterator, Optional

from model.schemas import Document, DocumentDetailResponse, DocumentTasksBundle, ErrorDetail


class DocumentStore:
    def __init__(self, storage_dir: Path) -> None:
        self.storage_dir = storage_dir
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        self.db_path = self.storage_dir / "edu_doc_agent.sqlite3"
        self._lock = threading.Lock()
        self._init_db()
        self._recover_stale_running_tasks()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        with closing(sqlite3.connect(str(self.db_path), check_same_thread=False)) as conn:
            conn.row_factory = sqlite3.Row
            yield conn

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    document_json TEXT NOT NULL,
                    tasks_json TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def _recover_stale_running_tasks(self) -> None:
        """Reset any interrupted 'running' tasks to 'failed' on server restart."""
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT id, tasks_json FROM documents").fetchall()
            for row in rows:
                bundle = DocumentTasksBundle.model_validate_json(row["tasks_json"])
                changed = False
                for task_state in (bundle.translation, bundle.summary, bundle.analysis):
                    if task_state.status == "running":
                        task_state.status = "failed"
                        task_state.error = ErrorDetail(
                            code="SERVER_RESTARTED",
                            message="Task was interrupted by server restart. Please retry.",
                        )
                        changed = True
                if changed:
                    conn.execute(
                        "UPDATE documents SET tasks_json = ? WHERE id = ?",
                        (bundle.model_dump_json(), row["id"]),
                    )
            conn.commit()

    def save_new_document(self, doc: Document) -> DocumentDetailResponse:
        bundle = DocumentTasksBundle()
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO documents (id, document_json, tasks_json) VALUES (?, ?, ?)",
                (doc.id, doc.model_dump_json(), bundle.model_dump_json()),
            )
            conn.commit()
        return DocumentDetailResponse(document=doc, tasks=bundle)

    def get(self, doc_id: str) -> Optional[DocumentDetailResponse]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT document_json, tasks_json FROM documents WHERE id = ?",
                (doc_id,),
            ).fetchone()
        if not row:
            return None
        return DocumentDetailResponse(
            document=Document.model_validate_json(row["document_json"]),
            tasks=DocumentTasksBundle.model_validate_json(row["tasks_json"]),
        )

    def update_tasks(self, doc_id: str, mutator) -> Optional[DocumentTasksBundle]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT tasks_json FROM documents WHERE id = ?",
                (doc_id,),
            ).fetchone()
            if not row:
                return None
            bundle = DocumentTasksBundle.model_validate_json(row["tasks_json"])
            mutator(bundle)
            conn.execute(
                "UPDATE documents SET tasks_json = ? WHERE id = ?",
                (bundle.model_dump_json(), doc_id),
            )
            conn.commit()
            return bundle
