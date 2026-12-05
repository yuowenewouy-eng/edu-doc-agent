import { MOCK_DOCUMENT_DETAIL } from "../mocks/sampleData";
import type {
  DocumentDetailResponse,
  TriggerTaskResponse,
  UploadDocumentResponse,
} from "../types/contract";

const RAW_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
export const API_BASE = RAW_BASE.replace(/\/+$/, "");
const USE_MOCK = String(import.meta.env.VITE_USE_MOCK ?? "false").toLowerCase() === "true";

async function parseJsonOrError<T>(res: Response): Promise<T> {
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = payload?.error?.message || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return payload as T;
}

export async function uploadDocument(file: File): Promise<UploadDocumentResponse> {
  if (file.size > 50 * 1024 * 1024) {
    throw new Error("文件超过 50MB 上限，请压缩或拆分后上传。");
  }
  if (USE_MOCK) {
    return { id: MOCK_DOCUMENT_DETAIL.document.id, document: MOCK_DOCUMENT_DETAIL.document };
  }
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/api/documents`, { method: "POST", body: form });
  return parseJsonOrError<UploadDocumentResponse>(res);
}

export async function getDocumentDetail(docId: string): Promise<DocumentDetailResponse> {
  if (USE_MOCK) {
    return MOCK_DOCUMENT_DETAIL;
  }
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(docId)}`);
  return parseJsonOrError<DocumentDetailResponse>(res);
}

export async function triggerTranslate(
  docId: string,
  targetLangs: string[],
  force = false,
): Promise<TriggerTaskResponse> {
  if (USE_MOCK) {
    return { id: docId, task: "translation", status: "done" };
  }
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(docId)}/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target_langs: targetLangs, force }),
  });
  return parseJsonOrError<TriggerTaskResponse>(res);
}

export async function triggerSummarize(docId: string, force = false): Promise<TriggerTaskResponse> {
  if (USE_MOCK) {
    return { id: docId, task: "summary", status: "done" };
  }
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(docId)}/summarize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ force }),
  });
  return parseJsonOrError<TriggerTaskResponse>(res);
}

export async function triggerAnalyze(
  docId: string,
  helperLang = "zh",
  force = false,
): Promise<TriggerTaskResponse> {
  if (USE_MOCK) {
    return { id: docId, task: "analysis", status: "done" };
  }
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(docId)}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ helper_lang: helperLang, force }),
  });
  return parseJsonOrError<TriggerTaskResponse>(res);
}
