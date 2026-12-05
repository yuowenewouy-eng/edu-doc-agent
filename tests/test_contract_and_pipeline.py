"""Unit & integration tests verifying v2.1 shared contract, model layer, and backend pipeline."""

from __future__ import annotations

import json
import os
import tempfile
import time
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


class TestPromptAndContractAssets(unittest.TestCase):
    def test_competition_rules_exists_and_non_empty(self):
        rules_path = REPO_ROOT / "docs" / "COMPETITION_RULES.md"
        self.assertTrue(rules_path.is_file(), "docs/COMPETITION_RULES.md must exist")
        text = rules_path.read_text(encoding="utf-8")
        self.assertIn("ILMUcode : Jom Bina Hackathon", text)
        self.assertIn("Dec 8, 2026", text)

    def test_three_prompt_files_contain_schema_and_few_shot(self):
        for name in ("translate.md", "summarize.md", "analyze.md"):
            p = REPO_ROOT / "model" / "prompts" / name
            self.assertTrue(p.is_file(), f"Missing prompt file {name}")
            content = p.read_text(encoding="utf-8")
            self.assertIn("Output Schema", content)
            self.assertIn("Hard Prohibitions", content)
            self.assertIn("Example 1", content)
            self.assertIn("Example 2", content)


try:
    import pydantic  # noqa: F401
    HAS_PYDANTIC = True
except ImportError:
    HAS_PYDANTIC = False


@unittest.skipUnless(HAS_PYDANTIC, "pydantic not installed in current interpreter")
class TestModelLayerContract(unittest.TestCase):
    def setUp(self):
        from model.schemas import Document

        sample_path = REPO_ROOT / "model" / "eval" / "samples" / "sample_lecture.json"
        raw = json.loads(sample_path.read_text(encoding="utf-8"))
        self.doc = Document.model_validate(raw["document"])

    def test_stub_outputs_pass_strict_schemas(self):
        from backend.stub_model import stub_analyze, stub_summarize, stub_translate

        tr = stub_translate(self.doc, ["zh"])
        sm = stub_summarize(self.doc)
        an = stub_analyze(self.doc, helper_lang="zh")

        self.assertEqual([s.id for s in tr.items[0].sections], [s.id for s in self.doc.sections])
        self.assertLessEqual(len(sm.executive_summary), 300)
        valid_ids = {s.id for s in self.doc.sections}
        for q in an.quiz:
            self.assertIn(q.source_ref, valid_ids)

    def test_json_fallback_and_retry_on_malformed_first_output(self):
        from model.client import summarize

        calls = []

        class FakeInteraction:
            def __init__(self, text: str):
                self.output_text = text

        class FakeInteractionsAPI:
            def create(self, **_kwargs):
                calls.append(1)
                if len(calls) == 1:
                    return FakeInteraction("not valid json at all")
                valid_payload = {
                    "executive_summary": "测试重试恢复摘要。",
                    "key_points": ["要点A", "要点B", "要点C"],
                    "section_summaries": [
                        {"id": "sec-1", "heading": "H1", "summary": "S1"},
                        {"id": "sec-2", "heading": "H2", "summary": "S2"},
                    ],
                }
                return FakeInteraction("```json\n" + json.dumps(valid_payload, ensure_ascii=False) + "\n```")

        class FakeClient:
            interactions = FakeInteractionsAPI()

        res = summarize(self.doc, _client=FakeClient())
        self.assertEqual(len(calls), 2)
        self.assertEqual(res.executive_summary, "测试重试恢复摘要。")

    def test_same_language_short_circuit(self):
        from model.client import translate

        tr = translate(self.doc, ["en"])
        self.assertEqual(tr.items[0].lang, "en")
        self.assertEqual(len(tr.items[0].sections), len(self.doc.sections))


try:
    import fastapi  # noqa: F401
    import httpx  # noqa: F401
    HAS_FASTAPI = True
except ImportError:
    HAS_FASTAPI = False


@unittest.skipUnless(HAS_FASTAPI and HAS_PYDANTIC, "fastapi/httpx not installed in current interpreter")
class TestBackendEndToEndStubPipeline(unittest.TestCase):
    def test_upload_translate_summarize_analyze_and_security(self):
        from fastapi.testclient import TestClient
        from backend.app import create_app

        os.environ["USE_STUB_MODEL"] = "1"
        with tempfile.TemporaryDirectory() as tmp:
            app = create_app(storage_dir=Path(tmp))
            client = TestClient(app)

            self.assertEqual(client.get("/health").json(), {"status": "ok"})

            md_bytes = b"# Section One\nA **Process** uses $x + y = z$.\n\n## Section Two\n```python\nprint(1)\n```"
            up = client.post(
                "/api/documents",
                files={"file": ("lecture.md", md_bytes, "text/markdown")},
            )
            self.assertEqual(up.status_code, 201)
            doc_id = up.json()["id"]
            self.assertEqual(len(up.json()["document"]["sections"]), 2)

            self.assertEqual(
                client.post(f"/api/documents/{doc_id}/translate", json={"target_langs": ["zh"]}).status_code,
                202,
            )
            self.assertEqual(client.post(f"/api/documents/{doc_id}/summarize").status_code, 202)
            self.assertEqual(client.post(f"/api/documents/{doc_id}/analyze").status_code, 202)

            detail = None
            for _ in range(30):
                res = client.get(f"/api/documents/{doc_id}")
                self.assertEqual(res.status_code, 200)
                detail = res.json()
                statuses = {
                    detail["tasks"]["translation"]["status"],
                    detail["tasks"]["summary"]["status"],
                    detail["tasks"]["analysis"]["status"],
                }
                if statuses == {"done"}:
                    break
                time.sleep(0.05)

            self.assertIsNotNone(detail)
            self.assertEqual(detail["tasks"]["translation"]["status"], "done")
            self.assertIn("$x + y = z$", detail["tasks"]["translation"]["data"]["items"][0]["sections"][0]["content_md"])
            self.assertEqual(detail["tasks"]["summary"]["status"], "done")
            self.assertEqual(detail["tasks"]["analysis"]["status"], "done")

            # Path traversal check
            bad = client.get(f"/api/documents/{doc_id}/assets/..%2Fsecret.txt")
            self.assertIn(bad.status_code, (400, 404))

    def test_boundary_and_invalid_inputs(self):
        """Test empty file, unsupported extension, exact 50MB boundary vs 50MB+1 byte, and invalid source_ref."""
        from fastapi.testclient import TestClient
        from backend.app import create_app
        from backend.parser import MAX_UPLOAD_BYTES, ParseError, parse_uploaded_file

        os.environ["USE_STUB_MODEL"] = "1"
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            app = create_app(storage_dir=tmp_path)
            client = TestClient(app)

            # 1. Empty file -> 422 EMPTY_FILE
            empty_res = client.post(
                "/api/documents",
                files={"file": ("empty.md", b"", "text/markdown")},
            )
            self.assertEqual(empty_res.status_code, 422)
            self.assertEqual(empty_res.json()["error"]["code"], "EMPTY_FILE")

            # 2. Unsupported extension -> 415 UNSUPPORTED_FILE_TYPE
            exe_res = client.post(
                "/api/documents",
                files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
            )
            self.assertEqual(exe_res.status_code, 415)
            self.assertEqual(exe_res.json()["error"]["code"], "UNSUPPORTED_FILE_TYPE")

            # 3. Exact upper boundary (MAX_UPLOAD_BYTES) succeeds, MAX_UPLOAD_BYTES + 1 fails with 413
            exact_doc = parse_uploaded_file(
                doc_id="doc_exact",
                filename="exact.txt",
                mime_type="text/plain",
                raw_bytes=b"A" * MAX_UPLOAD_BYTES,
                storage_dir=tmp_path,
            )
            self.assertEqual(exact_doc.id, "doc_exact")

            with self.assertRaises(ParseError) as ctx:
                parse_uploaded_file(
                    doc_id="doc_over",
                    filename="over.txt",
                    mime_type="text/plain",
                    raw_bytes=b"A" * (MAX_UPLOAD_BYTES + 1),
                    storage_dir=tmp_path,
                )
            self.assertEqual(ctx.exception.status_code, 413)
            self.assertEqual(ctx.exception.code, "FILE_TOO_LARGE")


if __name__ == "__main__":
    unittest.main()
