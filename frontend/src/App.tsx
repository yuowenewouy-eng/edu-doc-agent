import { useEffect, useState } from "react";
import {
  getDocumentDetail,
  triggerAnalyze,
  triggerSummarize,
  triggerTranslate,
  uploadDocument,
} from "./api/client";
import { MOCK_DOCUMENT_DETAIL } from "./mocks/sampleData";
import type { DocumentDetailResponse } from "./types/contract";

type TabKey = "translation" | "summary" | "analysis";

export function App() {
  const [detail, setDetail] = useState<DocumentDetailResponse | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("translation");
  const [bilingualView, setBilingualView] = useState<boolean>(true);
  const [targetLang, setTargetLang] = useState<string>("zh");
  const [revealedQuiz, setRevealedQuiz] = useState<Record<number, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);

  const docId = detail?.document.id ?? null;

  useEffect(() => {
    if (!docId) return;
    const t = detail?.tasks;
    const anyActive =
      t?.translation.status === "running" ||
      t?.summary.status === "running" ||
      t?.analysis.status === "running";
    if (!anyActive) return;

    const timer = window.setInterval(async () => {
      try {
        const fresh = await getDocumentDetail(docId);
        setDetail(fresh);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [docId, detail]);

  async function handleFileSelect(file: File) {
    setErrorMsg(null);
    setUploading(true);
    try {
      const up = await uploadDocument(file);
      await Promise.all([
        triggerTranslate(up.id, [targetLang]),
        triggerSummarize(up.id),
        triggerAnalyze(up.id, targetLang),
      ]);
      const initial = await getDocumentDetail(up.id);
      setDetail(initial);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  }

  function downloadText(filename: string, content: string, mime = "text/markdown;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const trItem =
    detail?.tasks.translation.data?.items.find((i) => i.lang === targetLang) ??
    detail?.tasks.translation.data?.items[0];

  return (
    <div className="app-shell">
      <header className="top-header">
        <div>
          <h1>Edu-Doc-Agent</h1>
          <p className="subtitle">智能教学文档精准转译 · 结构总结 · 讲义大纲与自测（v2.1 Baseline）</p>
        </div>
        <button
          type="button"
          className="secondary-btn"
          onClick={() => {
            setErrorMsg(null);
            setDetail(MOCK_DOCUMENT_DETAIL);
          }}
        >
          加载示例讲义（Mock 预览）
        </button>
      </header>

      <section className="upload-panel" aria-label="上传教学文档">
        <label className="file-drop">
          <span>
            {uploading
              ? "正在上传并解析..."
              : "点击或拖拽上传 PDF / Word (.docx) / Markdown / TXT（≤50MB）"}
          </span>
          <input
            type="file"
            accept=".pdf,.docx,.md,.markdown,.txt"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileSelect(f);
            }}
          />
        </label>
        <div className="lang-bar">
          <label htmlFor="lang-input">目标语种（ISO 639-1）：</label>
          <input
            id="lang-input"
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value.trim().toLowerCase() || "zh")}
            maxLength={5}
          />
        </div>
        {errorMsg && (
          <div className="error-banner" role="alert">
            {errorMsg}
          </div>
        )}
      </section>

      {detail && (
        <main className="workspace">
          <div className="doc-meta-bar">
            <strong>{detail.document.title}</strong>
            <span>源语言：{detail.document.source_lang}</span>
            {detail.document.meta.ocr_used && <span className="badge">OCR 已启用</span>}
          </div>

          <nav className="tabs" role="tablist">
            {(["translation", "summary", "analysis"] as TabKey[]).map((tab) => (
              <button
                key={tab}
                role="tab"
                type="button"
                aria-selected={activeTab === tab}
                className={activeTab === tab ? "tab active" : "tab"}
                onClick={() => setActiveTab(tab)}
              >
                {tab === "translation" && `转译 (${detail.tasks.translation.status})`}
                {tab === "summary" && `总结 (${detail.tasks.summary.status})`}
                {tab === "analysis" && `分析 & 测验 (${detail.tasks.analysis.status})`}
              </button>
            ))}
          </nav>

          {activeTab === "translation" && (
            <section className="tab-panel">
              <div className="toolbar">
                <button type="button" onClick={() => setBilingualView((v) => !v)}>
                  {bilingualView ? "切换为：仅看译文" : "切换为：原文/译文双栏对照"}
                </button>
                {trItem && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadText(
                        `${detail.document.meta.filename}.${trItem.lang}.md`,
                        trItem.sections.map((s) => `## ${s.heading}\n\n${s.content_md}`).join("\n\n"),
                      )
                    }
                  >
                    导出译文 (.md)
                  </button>
                )}
              </div>

              {trItem ? (
                <div className="sections-list">
                  {detail.document.sections.map((orig) => {
                    const trans = trItem.sections.find((t) => t.id === orig.id);
                    return (
                      <div
                        key={orig.id}
                        id={orig.id}
                        className={bilingualView ? "bilingual-row" : "single-row"}
                      >
                        {bilingualView && (
                          <article className="card source-card">
                            <h3>{orig.heading}</h3>
                            <pre className="md-pre">{orig.content_md}</pre>
                          </article>
                        )}
                        <article className="card target-card">
                          <h3>{trans?.heading ?? orig.heading}</h3>
                          <pre className="md-pre">{trans?.content_md ?? ""}</pre>
                        </article>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p>状态：{detail.tasks.translation.progress ?? detail.tasks.translation.status}</p>
              )}
            </section>
          )}

          {activeTab === "summary" && (
            <section className="tab-panel">
              {detail.tasks.summary.data ? (
                <div className="card">
                  <h3>执行摘要</h3>
                  <p>{detail.tasks.summary.data.executive_summary}</p>
                  <h3>核心要点</h3>
                  <ul>
                    {detail.tasks.summary.data.key_points.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                  <h3>分节摘要</h3>
                  {detail.tasks.summary.data.section_summaries.map((sec) => (
                    <details key={sec.id} open>
                      <summary>{sec.heading}</summary>
                      <p>{sec.summary}</p>
                    </details>
                  ))}
                </div>
              ) : (
                <p>状态：{detail.tasks.summary.status}</p>
              )}
            </section>
          )}

          {activeTab === "analysis" && (
            <section className="tab-panel">
              {detail.tasks.analysis.data ? (
                <div className="analysis-grid">
                  <div className="card">
                    <h3>核心术语表（原文 + 译法 + 释义）</h3>
                    <table>
                      <thead>
                        <tr>
                          <th>Term</th>
                          <th>译法</th>
                          <th>释义</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.tasks.analysis.data.key_terms.map((kt, i) => (
                          <tr key={i}>
                            <td>{kt.term}</td>
                            <td>{kt.translation}</td>
                            <td>{kt.definition}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="card">
                    <h3>讲义大纲（Outline）</h3>
                    <ul>
                      {detail.tasks.analysis.data.outline.objectives.map((obj, i) => (
                        <li key={i}>目标：{obj}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="card">
                    <h3>自测题（点击展开答案与解析）</h3>
                    {detail.tasks.analysis.data.quiz.map((q, idx) => (
                      <div key={idx} className="quiz-item">
                        <p>
                          <strong>Q{idx + 1}.</strong> {q.question}{" "}
                          <span className="badge">来源：{q.source_ref}</span>
                        </p>
                        <ol type="A">
                          {q.options.map((opt, oi) => (
                            <li key={oi}>{opt}</li>
                          ))}
                        </ol>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedQuiz((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                        >
                          {revealedQuiz[idx] ? "收起答案" : "查看答案与解析"}
                        </button>
                        {revealedQuiz[idx] && (
                          <div className="quiz-answer">
                            <p>
                              正确答案：<strong>{String.fromCharCode(65 + q.answer_index)}</strong>
                            </p>
                            <p>{q.explanation}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p>状态：{detail.tasks.analysis.status}</p>
              )}
            </section>
          )}
        </main>
      )}
    </div>
  );
}
