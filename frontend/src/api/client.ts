import { MOCK_DOCUMENT_DETAIL } from "../mocks/sampleData";
import type {
  DocumentDetailResponse,
  TriggerTaskResponse,
  UploadDocumentResponse,
} from "../types/contract";

const RAW_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
export const API_BASE = RAW_BASE.replace(/\/+$/, "");
const USE_MOCK = String(import.meta.env.VITE_USE_MOCK ?? "false").toLowerCase() === "true";

async function fetchWithGatewayRetry(
  url: string,
  init?: RequestInit,
  retries = 2,
): Promise<Response> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, init);
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < retries) {
        await new Promise((r) => window.setTimeout(r, 900 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => window.setTimeout(r, 900 * (attempt + 1)));
        continue;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function parseJsonOrError<T>(res: Response): Promise<T> {
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = payload?.error?.message || `服务器响应异常 (HTTP ${res.status})`;
    throw new Error(msg);
  }
  return payload as T;
}

/**
 * Upload document with real XHR byte-level upload progress callback (R1).
 */
export function uploadDocumentWithProgress(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<UploadDocumentResponse> {
  if (file.size === 0) {
    return Promise.reject(new Error("所选文件为空（0 字节），请上传有效的教学文档。"));
  }
  if (file.size > 50 * 1024 * 1024) {
    return Promise.reject(
      new Error(
        `文件大小为 ${(file.size / (1024 * 1024)).toFixed(1)} MB，超过 50 MB 上限，请压缩或拆分后重试。`,
      ),
    );
  }

  const allowedExt = [".pdf", ".docx", ".pptx", ".md", ".markdown", ".txt"];
  const lower = file.name.toLowerCase();
  if (!allowedExt.some((ext) => lower.endsWith(ext))) {
    return Promise.reject(
      new Error(
        `不支持的文件格式（${file.name}）。支持 PDF、Word (.docx)、PowerPoint (.pptx)、Markdown (.md)、纯文本 (.txt)。`,
      ),
    );
  }

  if (USE_MOCK) {
    onProgress?.(100);
    return Promise.resolve({
      id: MOCK_DOCUMENT_DETAIL.document.id,
      document: MOCK_DOCUMENT_DETAIL.document,
    });
  }

  return new Promise<UploadDocumentResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/api/documents`);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve(body as UploadDocumentResponse);
        } else {
          reject(new Error(body?.error?.message || `上传解析失败 (HTTP ${xhr.status})`));
        }
      } catch {
        reject(new Error(`无法解析服务器响应 (HTTP ${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error("网络连接失败，请确认后端服务已启动且地址可访问。"));
    };

    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

export async function getDocumentDetail(docId: string): Promise<DocumentDetailResponse> {
  if (USE_MOCK) {
    return MOCK_DOCUMENT_DETAIL;
  }
  const res = await fetchWithGatewayRetry(`${API_BASE}/api/documents/${encodeURIComponent(docId)}`);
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
  const res = await fetchWithGatewayRetry(`${API_BASE}/api/documents/${encodeURIComponent(docId)}/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target_langs: targetLangs, force }),
  });
  return parseJsonOrError<TriggerTaskResponse>(res);
}

export async function triggerSummarize(
  docId: string,
  helperLang = "zh",
  force = false,
): Promise<TriggerTaskResponse> {
  if (USE_MOCK) {
    return { id: docId, task: "summary", status: "done" };
  }
  const res = await fetchWithGatewayRetry(`${API_BASE}/api/documents/${encodeURIComponent(docId)}/summarize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ helper_lang: helperLang, force }),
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
  const res = await fetchWithGatewayRetry(`${API_BASE}/api/documents/${encodeURIComponent(docId)}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ helper_lang: helperLang, force }),
  });
  return parseJsonOrError<TriggerTaskResponse>(res);
}
