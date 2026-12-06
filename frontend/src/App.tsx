import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import {
  getDocumentDetail,
  triggerAnalyze,
  triggerSummarize,
  triggerTranslate,
  uploadDocumentWithProgress,
} from "./api/client";
import { CelestialAstrolabe } from "./components/CelestialAstrolabe";
import { CosmicStarfield } from "./components/CosmicStarfield";
import { MarkdownRenderer } from "./components/MarkdownRenderer";
import { MOCK_DOCUMENT_DETAIL } from "./mocks/sampleData";
import type { DocumentDetailResponse, Section, TaskStatus } from "./types/contract";
import {
  exportAnalysisDocx,
  exportAnalysisMd,
  exportGlossaryCsv,
  exportOutlineMd,
  exportQuizCsv,
  exportQuizMd,
  exportSummaryDocx,
  exportSummaryMd,
  exportTranslationDocx,
  exportTranslationMd,
} from "./utils/exporters";

type TabKey = "translation" | "summary" | "analysis";

const PRESET_LANGS: { code: string; label: string }[] = [
  { code: "zh", label: "简体中文 (zh)" },
  { code: "ms", label: "Bahasa Melayu (ms)" },
  { code: "ja", label: "日本語 (ja)" },
  { code: "ko", label: "한국어 (ko)" },
  { code: "es", label: "Español (es)" },
  { code: "fr", label: "Français (fr)" },
  { code: "de", label: "Deutsch (de)" },
  { code: "ar", label: "العربية (ar)" },
];

const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: "待启动",
  running: "星轨演算中",
  done: "已完成",
  failed: "异常待重试",
};

export function App() {
  const [detail, setDetail] = useState<DocumentDetailResponse | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("translation");
  const [bilingualView, setBilingualView] = useState<boolean>(true);
  const [selectedLangs, setSelectedLangs] = useState<string[]>(["zh"]);
  const [customLangInput, setCustomLangInput] = useState<string>("");
  const [viewingLang, setViewingLang] = useState<string>("zh");
  const [glossaryFilter, setGlossaryFilter] = useState<string>("");
  const [termFilter, setTermFilter] = useState<string>("");

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [starMotionPaused, setStarMotionPaused] = useState<boolean>(false);
  const [checkedObjectives, setCheckedObjectives] = useState<Record<number, boolean>>({});
  const [selectedQuizOption, setSelectedQuizOption] = useState<Record<number, number>>({});
  const [revealedQuiz, setRevealedQuiz] = useState<Record<number, boolean>>({});
  const [previewSection, setPreviewSection] = useState<Section | null>(null);
  const [allSummaryOpen, setAllSummaryOpen] = useState<boolean>(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    translation: null,
    summary: null,
    analysis: null,
  });

  const docId = detail?.document.id ?? null;

  // Poll backend while any task is in `running` state
  useEffect(() => {
    if (!docId || docId === MOCK_DOCUMENT_DETAIL.document.id) return;
    const t = detail?.tasks;
    const anyRunning =
      t?.translation.status === "running" ||
      t?.summary.status === "running" ||
      t?.analysis.status === "running";
    if (!anyRunning) return;

    const timer = window.setInterval(async () => {
      try {
        const fresh = await getDocumentDetail(docId);
        setDetail(fresh);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    }, 1800);

    return () => window.clearInterval(timer);
  }, [docId, detail]);

  // Keep `viewingLang` synced with available translated items
  useEffect(() => {
    const items = detail?.tasks.translation.data?.items;
    if (items && items.length > 0 && !items.some((i) => i.lang === viewingLang)) {
      setViewingLang(items[0].lang);
    }
  }, [detail, viewingLang]);

  function toggleTargetLang(code: string) {
    const norm = code.trim().toLowerCase();
    if (!norm) return;
    setSelectedLangs((prev) => {
      if (prev.includes(norm)) {
        return prev.length > 1 ? prev.filter((c) => c !== norm) : prev;
      }
      return [...prev, norm];
    });
  }

  function handleAddCustomLang() {
    const clean = customLangInput.trim().toLowerCase();
    if (!/^[a-z]{2,3}(-[a-z0-9]{2,4})?$/.test(clean)) {
      setErrorMsg("请输入合法的 ISO 639-1 语言代码（例如：zh、ms、vi、th、pt）。");
      return;
    }
    setErrorMsg(null);
    if (!selectedLangs.includes(clean)) {
      setSelectedLangs((prev) => [...prev, clean]);
    }
    setViewingLang(clean);
    setCustomLangInput("");
  }

  async function processFile(file: File) {
    setErrorMsg(null);
    setUploadProgress(1);
    setSelectedQuizOption({});
    setRevealedQuiz({});
    setCheckedObjectives({});
    setPreviewSection(null);

    try {
      const up = await uploadDocumentWithProgress(file, (pct) => setUploadProgress(pct));
      const helperLang = selectedLangs[0] || "zh";
      await Promise.all([
        triggerTranslate(up.id, selectedLangs),
        triggerSummarize(up.id),
        triggerAnalyze(up.id, helperLang),
      ]);
      const fresh = await getDocumentDetail(up.id);
      setDetail(fresh);
      setViewingLang(selectedLangs[0] || "zh");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      window.setTimeout(() => setUploadProgress(null), 500);
    }
  }

  async function handleRetryTask(task: TabKey, force = true) {
    if (!detail) return;
    if (detail.document.id === MOCK_DOCUMENT_DETAIL.document.id) return;
    setErrorMsg(null);
    try {
      const id = detail.document.id;
      if (task === "translation") {
        await triggerTranslate(id, selectedLangs, force);
      } else if (task === "summary") {
        await triggerSummarize(id, force);
      } else {
        await triggerAnalyze(id, selectedLangs[0] || "zh", force);
      }
      const fresh = await getDocumentDetail(id);
      setDetail(fresh);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }

  function handleDrop(ev: DragEvent<HTMLDivElement>) {
    ev.preventDefault();
    setDragActive(false);
    const f = ev.dataTransfer.files?.[0];
    if (f) void processFile(f);
  }

  function handleTabKeyDown(ev: KeyboardEvent<HTMLDivElement>) {
    const order: TabKey[] = ["translation", "summary", "analysis"];
    const idx = order.indexOf(activeTab);
    if (ev.key === "ArrowRight") {
      ev.preventDefault();
      const next = order[(idx + 1) % order.length];
      setActiveTab(next);
      tabRefs.current[next]?.focus();
    } else if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      const prev = order[(idx - 1 + order.length) % order.length];
      setActiveTab(prev);
      tabRefs.current[prev]?.focus();
    }
  }

  function openSourceSectionModal(sectionId: string) {
    if (!detail) return;
    const found = detail.document.sections.find((s) => s.id === sectionId);
    if (found) {
      setPreviewSection(found);
    }
  }

  const trTask = detail?.tasks.translation;
  const smTask = detail?.tasks.summary;
  const anTask = detail?.tasks.analysis;

  const activeTrItem =
    trTask?.data?.items.find((i) => i.lang === viewingLang) ?? trTask?.data?.items[0] ?? null;

  const filteredGlossary =
    activeTrItem?.glossary.filter(
      (g) =>
        !glossaryFilter.trim() ||
        g.src.toLowerCase().includes(glossaryFilter.toLowerCase()) ||
        g.tgt.toLowerCase().includes(glossaryFilter.toLowerCase()),
    ) ?? [];

  const filteredKeyTerms =
    anTask?.data?.key_terms.filter(
      (kt) =>
        !termFilter.trim() ||
        kt.term.toLowerCase().includes(termFilter.toLowerCase()) ||
        kt.translation.toLowerCase().includes(termFilter.toLowerCase()) ||
        kt.definition.toLowerCase().includes(termFilter.toLowerCase()),
    ) ?? [];

  const answeredCount = Object.keys(selectedQuizOption).length;
  const correctCount =
    anTask?.data?.quiz.reduce(
      (acc, q, idx) => acc + (selectedQuizOption[idx] === q.answer_index ? 1 : 0),
      0,
    ) ?? 0;

  return (
    <div className="cosmos-root">
      <CosmicStarfield paused={starMotionPaused} />

      <div className="cosmos-container">
        {/* Top Navigation Bar */}
        <header className="cosmos-topbar">
          <div className="brand-cluster">
            <div className="orbital-emblem" aria-hidden="true">
              <span className="orbit-ring orbit-ring-outer" />
              <span className="orbit-ring orbit-ring-inner" />
              <span className="orbit-core" />
            </div>
            <div>
              <div className="brand-title-row">
                <span className="brand-title">ASTRAL LEXICON</span>
                <span className="brand-divider">·</span>
                <span className="brand-cn">知海星图</span>
              </div>
              <p className="brand-epigraph">
                寄微尘于银汉，借星辉以穷理。
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="cosmos-btn ghost-btn"
              aria-pressed={starMotionPaused}
              onClick={() => setStarMotionPaused((p) => !p)}
              title="切换星空流动动画（无障碍动效控制）"
            >
              {starMotionPaused ? "✦ 唤醒流动银河" : "✧ 静止深空星幕"}
            </button>
            <button
              type="button"
              className="cosmos-btn nebula-btn"
              onClick={() => {
                setErrorMsg(null);
                setSelectedQuizOption({});
                setRevealedQuiz({});
                setCheckedObjectives({});
                setDetail(MOCK_DOCUMENT_DETAIL);
                setViewingLang("zh");
              }}
            >
              ★ 载入星河示范讲义
            </button>
          </div>
        </header>

        {/* Hero & Upload Observatory with Sacred Celestial Astrolabe */}
        <section
          className="glass-observatory upload-observatory aurora-border-box"
          aria-labelledby="observatory-heading"
        >
          <CelestialAstrolabe />

          <div className="observatory-telemetry-strip" aria-hidden="true">
            <span>DEEP FIELD // RA 17h 45m 40.04s · DEC −29° 00′ 28.1″</span>
            <span className="telemetry-dot">✦</span>
            <span>SAGITTARIUS A* GALACTIC CORE · HORIZON SCALE 10²⁶ m</span>
          </div>

          <div className="observatory-hero-center">
            <span className="eyebrow-tag">GEMINI 4 · CELESTIAL KNOWLEDGE ENGINE</span>
            <h1 id="observatory-heading" className="hero-heading">
              仰观无垠星汉 · 洞悉万卷微言
            </h1>
            <p className="hero-subtitle-line">
              智能教学文档精准转译 · 凝练总结 · 讲义大纲与溯源自测
            </p>
            <p className="hero-desc">
              于浩渺书海间锚定每一处形式化真理——100% 原样守护 LaTeX 公式、代码与术语体系，拆解认知前置壁垒，构筑可回溯原文的知识星图。
            </p>
          </div>

          {/* R1 Event Horizon Drag & Drop Portal */}
          <div
            className={`starlight-dropzone ${dragActive ? "dropzone-active" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            role="button"
            tabIndex={0}
            aria-label="拖拽或点击上传教学文档（支持 PDF、Word .docx、Markdown、TXT，单文件不超过 50MB）"
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.md,.markdown,.txt"
              className="sr-only-input"
              tabIndex={-1}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void processFile(f);
                e.target.value = "";
              }}
            />
            <div className="singularity-portal-core" aria-hidden="true">
              <span className="singularity-halo halo-1" />
              <span className="singularity-halo halo-2" />
              <span className="singularity-star">✦</span>
            </div>
            <p className="dropzone-main-text">
              {uploadProgress !== null
                ? `正在穿越视界解析卷帙... ${uploadProgress}%`
                : "将讲义 / 课件投递至视界星门，或点击开启本地卷宗"}
            </p>
            <p className="dropzone-sub-text">
              PDF（含扫描件自动 OCR） · Word (`.docx`) · Markdown (`.md`) · 纯文本 (`.txt`) ｜ 单卷上限 ≤ 50 MB
            </p>

            {uploadProgress !== null && (
              <div
                className="progress-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={uploadProgress}
              >
                <div className="progress-comet" style={{ width: `${uploadProgress}%` }} />
              </div>
            )}
          </div>

          {/* R2 Multi-Language Selector */}
          <div className="lang-constellation">
            <div className="lang-header-row">
              <span className="section-label">转译目标语种（多选，支持任意 ISO 639-1 代码）：</span>
              {detail && detail.document.id !== MOCK_DOCUMENT_DETAIL.document.id && (
                <button
                  type="button"
                  className="cosmos-btn mini-accent-btn"
                  onClick={() => void handleRetryTask("translation", false)}
                >
                  ✦ 对已选语种执行增量转译
                </button>
              )}
            </div>

            <div className="lang-chips-wrap" role="group" aria-label="目标语种多选">
              {PRESET_LANGS.map((item) => {
                const active = selectedLangs.includes(item.code);
                return (
                  <button
                    key={item.code}
                    type="button"
                    aria-pressed={active}
                    className={`lang-chip ${active ? "lang-chip-selected" : ""}`}
                    onClick={() => toggleTargetLang(item.code)}
                  >
                    {active ? "✦ " : ""}
                    {item.label}
                  </button>
                );
              })}

              {selectedLangs
                .filter((code) => !PRESET_LANGS.some((p) => p.code === code))
                .map((customCode) => (
                  <button
                    key={customCode}
                    type="button"
                    aria-pressed={true}
                    className="lang-chip lang-chip-selected"
                    onClick={() => toggleTargetLang(customCode)}
                  >
                    ✦ 自定义 ({customCode})
                  </button>
                ))}

              <div className="custom-lang-adder">
                <label htmlFor="iso-lang-input" className="sr-only">
                  输入自定义 ISO 639-1 语种代码
                </label>
                <input
                  id="iso-lang-input"
                  type="text"
                  placeholder="其他语种如 vi / th"
                  value={customLangInput}
                  maxLength={8}
                  onChange={(e) => setCustomLangInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomLang();
                    }
                  }}
                />
                <button type="button" className="cosmos-btn ghost-mini-btn" onClick={handleAddCustomLang}>
                  + 添加
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="cosmos-alert" role="alert">
              <div>
                <strong>⚠ 星际链路提示：</strong> {errorMsg}
              </div>
              <button
                type="button"
                className="ghost-mini-btn"
                onClick={() => setErrorMsg(null)}
                aria-label="关闭错误提示"
              >
                关闭
              </button>
            </div>
          )}
        </section>

        {/* Active Document Workspace */}
        {detail && (
          <main className="document-cosmos" aria-live="polite">
            {/* Document Telemetry Header */}
            <div className="glass-observatory telemetry-bar">
              <div className="telemetry-main">
                <h2 className="doc-title-heading">{detail.document.title}</h2>
                <div className="telemetry-badges">
                  <span className="star-badge">文件：{detail.document.meta.filename}</span>
                  <span className="star-badge">源语种：{detail.document.source_lang.toUpperCase()}</span>
                  <span className="star-badge">章节数：{detail.document.sections.length} 节</span>
                  {detail.document.meta.page_count && (
                    <span className="star-badge">页数：{detail.document.meta.page_count} 页</span>
                  )}
                  {detail.document.meta.ocr_used && (
                    <span className="star-badge ocr-badge">✦ OCR 扫描件识别已启用</span>
                  )}
                </div>
              </div>
            </div>

            {/* R3 Accessible Tabs */}
            <div
              className="cosmos-tablist"
              role="tablist"
              aria-label="教学文档智能处理结果视图"
              onKeyDown={handleTabKeyDown}
            >
              {(
                [
                  {
                    key: "translation" as TabKey,
                    title: "星轨精准转译",
                    status: detail.tasks.translation.status,
                    progress: detail.tasks.translation.progress,
                  },
                  {
                    key: "summary" as TabKey,
                    title: "星核凝练总结",
                    status: detail.tasks.summary.status,
                    progress: detail.tasks.summary.progress,
                  },
                  {
                    key: "analysis" as TabKey,
                    title: "深空解析 · 大纲与自测",
                    status: detail.tasks.analysis.status,
                    progress: detail.tasks.analysis.progress,
                  },
                ] as const
              ).map((t) => {
                const selected = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    ref={(el) => {
                      tabRefs.current[t.key] = el;
                    }}
                    id={`tab-${t.key}`}
                    role="tab"
                    type="button"
                    tabIndex={selected ? 0 : -1}
                    aria-selected={selected}
                    aria-controls={`panel-${t.key}`}
                    className={`cosmos-tab ${selected ? "cosmos-tab-active" : ""}`}
                    onClick={() => setActiveTab(t.key)}
                  >
                    <span className="tab-name">{t.title}</span>
                    <span className={`status-pill status-${t.status}`}>
                      {t.status === "running" && t.progress ? t.progress : STATUS_LABELS[t.status]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* =====================================================
                TAB 1: TRANSLATION VIEW (R4 + R7)
               ===================================================== */}
            {activeTab === "translation" && (
              <section
                id="panel-translation"
                role="tabpanel"
                aria-labelledby="tab-translation"
                className="glass-observatory view-panel"
              >
                <div className="panel-toolbar">
                  <div className="toolbar-group">
                    {trTask?.data?.items && trTask.data.items.length > 0 && (
                      <div className="lang-switcher" role="group" aria-label="切换已生成目标语言">
                        {trTask.data.items.map((it) => (
                          <button
                            key={it.lang}
                            type="button"
                            className={`pill-switch ${viewingLang === it.lang ? "pill-switch-active" : ""}`}
                            onClick={() => setViewingLang(it.lang)}
                          >
                            译文：{it.lang.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      className="cosmos-btn ghost-btn"
                      aria-pressed={bilingualView}
                      onClick={() => setBilingualView((v) => !v)}
                    >
                      {bilingualView ? "⇄ 切换为：沉浸单栏译文" : "⇄ 切换为：原文 / 译文双栏对照"}
                    </button>
                  </div>

                  {activeTrItem && (
                    <div className="toolbar-group">
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportTranslationMd(detail.document, activeTrItem)}
                      >
                        ↓ 导出译文 (.md)
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => void exportTranslationDocx(detail.document, activeTrItem)}
                      >
                        ↓ 导出译文 (.docx)
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() =>
                          exportGlossaryCsv(
                            detail.document,
                            anTask?.data ?? null,
                            activeTrItem.glossary,
                          )
                        }
                      >
                        ↓ 导出术语表 (.csv)
                      </button>
                    </div>
                  )}
                </div>

                {trTask?.status === "running" && (
                  <div className="orbital-loading">
                    <div className="spinner-orbit" aria-hidden="true" />
                    <p>正在沿星轨逐节精准转译并校验公式完整性（{trTask.progress ?? "处理中"}）...</p>
                  </div>
                )}

                {trTask?.status === "failed" && (
                  <div className="cosmos-alert" role="alert">
                    <div>
                      <strong>转译任务未完成：</strong> {trTask.error?.message ?? "未知异常"}
                    </div>
                    <button
                      type="button"
                      className="cosmos-btn nebula-btn"
                      onClick={() => void handleRetryTask("translation", true)}
                    >
                      ↻ 立即重试转译
                    </button>
                  </div>
                )}

                {activeTrItem && (
                  <>
                    <div className="sections-constellation">
                      {detail.document.sections.map((origSec) => {
                        const transSec = activeTrItem.sections.find((s) => s.id === origSec.id);
                        return (
                          <div
                            key={origSec.id}
                            id={`trans-${origSec.id}`}
                            className={bilingualView ? "bilingual-grid" : "single-column-grid"}
                          >
                            {bilingualView && (
                              <article className="nebula-card source-pane">
                                <header className="pane-header">
                                  <span className="sec-anchor-tag">{origSec.id} · 原文</span>
                                  <h3 className="pane-heading">{origSec.heading}</h3>
                                </header>
                                <MarkdownRenderer markdown={origSec.content_md} />
                              </article>
                            )}

                            <article className="nebula-card target-pane">
                              <header className="pane-header">
                                <span className="sec-anchor-tag accent-tag">
                                  {origSec.id} · {activeTrItem.lang.toUpperCase()} 精准译文
                                </span>
                                <h3 className="pane-heading">{transSec?.heading ?? origSec.heading}</h3>
                              </header>
                              <MarkdownRenderer markdown={transSec?.content_md ?? ""} />
                            </article>
                          </div>
                        );
                      })}
                    </div>

                    {/* Glossary Drawer */}
                    {activeTrItem.glossary.length > 0 && (
                      <div className="nebula-card glossary-panel">
                        <div className="subpanel-header">
                          <h3>✦ 本语种全文锁定术语表（Glossary · 同词同译）</h3>
                          <input
                            type="search"
                            placeholder="搜索原文或译名..."
                            aria-label="搜索转译术语表"
                            value={glossaryFilter}
                            onChange={(e) => setGlossaryFilter(e.target.value)}
                          />
                        </div>
                        <div className="glossary-chips-grid">
                          {filteredGlossary.map((g, idx) => (
                            <div key={idx} className="glossary-pair-card">
                              <span className="glossary-src">{g.src}</span>
                              <span className="glossary-arrow">→</span>
                              <span className="glossary-tgt">{g.tgt}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {/* =====================================================
                TAB 2: SUMMARY VIEW (R5 + R7)
               ===================================================== */}
            {activeTab === "summary" && (
              <section
                id="panel-summary"
                role="tabpanel"
                aria-labelledby="tab-summary"
                className="glass-observatory view-panel"
              >
                <div className="panel-toolbar">
                  <div className="toolbar-group">
                    <button
                      type="button"
                      className="cosmos-btn ghost-btn"
                      onClick={() => setAllSummaryOpen((o) => !o)}
                    >
                      {allSummaryOpen ? "▲ 全部折叠分节摘要" : "▼ 全部展开分节摘要"}
                    </button>
                  </div>

                  {smTask?.data && (
                    <div className="toolbar-group">
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportSummaryMd(detail.document, smTask.data!)}
                      >
                        ↓ 导出总结 (.md)
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => void exportSummaryDocx(detail.document, smTask.data!)}
                      >
                        ↓ 导出总结 (.docx)
                      </button>
                    </div>
                  )}
                </div>

                {smTask?.status === "running" && (
                  <div className="orbital-loading">
                    <div className="spinner-orbit" aria-hidden="true" />
                    <p>正在凝练全文核心命题与分节摘要...</p>
                  </div>
                )}

                {smTask?.status === "failed" && (
                  <div className="cosmos-alert" role="alert">
                    <div>
                      <strong>总结任务未完成：</strong> {smTask.error?.message ?? "未知异常"}
                    </div>
                    <button
                      type="button"
                      className="cosmos-btn nebula-btn"
                      onClick={() => void handleRetryTask("summary", true)}
                    >
                      ↻ 立即重试总结
                    </button>
                  </div>
                )}

                {smTask?.data && (
                  <div className="summary-stack">
                    <article className="nebula-card corona-highlight-card">
                      <div className="subpanel-header">
                        <h3>★ 星冕执行摘要（Executive Summary）</h3>
                        <span className="star-badge">
                          {smTask.data.executive_summary.length} / 300 字上限
                        </span>
                      </div>
                      <p className="exec-summary-text">{smTask.data.executive_summary}</p>
                    </article>

                    <article className="nebula-card">
                      <h3>✦ 核心知识星标（Key Takeaways）</h3>
                      <ul className="constellation-points">
                        {smTask.data.key_points.map((pt, idx) => (
                          <li key={idx}>
                            <span className="point-index">{String(idx + 1).padStart(2, "0")}</span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </article>

                    <article className="nebula-card">
                      <h3>✦ 分节脉络摘要（可折叠）</h3>
                      <div className="accordion-list">
                        {smTask.data.section_summaries.map((sec) => (
                          <details
                            key={`${sec.id}-${allSummaryOpen}`}
                            open={allSummaryOpen}
                            className="cosmos-details"
                          >
                            <summary>
                              <span className="sec-anchor-tag">{sec.id}</span>
                              <strong>{sec.heading}</strong>
                            </summary>
                            <div className="details-body">
                              <p>{sec.summary}</p>
                            </div>
                          </details>
                        ))}
                      </div>
                    </article>
                  </div>
                )}
              </section>
            )}

            {/* =====================================================
                TAB 3: ANALYSIS, OUTLINE & QUIZ VIEW (R6 + R7)
               ===================================================== */}
            {activeTab === "analysis" && (
              <section
                id="panel-analysis"
                role="tabpanel"
                aria-labelledby="tab-analysis"
                className="glass-observatory view-panel"
              >
                {anTask?.data && (
                  <div className="panel-toolbar wrap-toolbar">
                    <div className="toolbar-group">
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportAnalysisMd(detail.document, anTask.data!)}
                      >
                        ↓ 分析全集 (.md)
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => void exportAnalysisDocx(detail.document, anTask.data!)}
                      >
                        ↓ 分析全集 (.docx)
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportOutlineMd(detail.document, anTask.data!)}
                      >
                        ↓ 讲义大纲 (.md)
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() =>
                          exportGlossaryCsv(
                            detail.document,
                            anTask.data!,
                            activeTrItem?.glossary ?? [],
                          )
                        }
                      >
                        ↓ 术语表 (.csv)
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportQuizMd(detail.document, anTask.data!)}
                      >
                        ↓ 测验题 (.md)
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportQuizCsv(detail.document, anTask.data!)}
                      >
                        ↓ 测验题 (.csv 含答案)
                      </button>
                    </div>
                  </div>
                )}

                {anTask?.status === "running" && (
                  <div className="orbital-loading">
                    <div className="spinner-orbit" aria-hidden="true" />
                    <p>正在构建讲义知识星图、拆解前置难点并设计可溯源考题...</p>
                  </div>
                )}

                {anTask?.status === "failed" && (
                  <div className="cosmos-alert" role="alert">
                    <div>
                      <strong>深度分析未完成：</strong> {anTask.error?.message ?? "未知异常"}
                    </div>
                    <button
                      type="button"
                      className="cosmos-btn nebula-btn"
                      onClick={() => void handleRetryTask("analysis", true)}
                    >
                      ↻ 立即重试分析
                    </button>
                  </div>
                )}

                {anTask?.data && (
                  <div className="analysis-constellation">
                    {/* Row 1: Structure Tree + Study Order */}
                    <div className="two-col-cosmos">
                      <article className="nebula-card">
                        <h3>✦ 章节逻辑结构树（点击节点预览原文）</h3>
                        <ul className="structure-tree">
                          {anTask.data.structure.map((st, idx) => (
                            <li
                              key={idx}
                              style={{ paddingLeft: `${Math.max(0, st.level - 1) * 1.25}rem` }}
                            >
                              <button
                                type="button"
                                className="tree-node-btn"
                                onClick={() => openSourceSectionModal(st.id)}
                              >
                                <span className="sec-anchor-tag">{st.id}</span>
                                <strong>{st.heading}</strong>
                              </button>
                              <p className="tree-purpose">{st.purpose}</p>
                            </li>
                          ))}
                        </ul>
                      </article>

                      <article className="nebula-card">
                        <h3>✦ 建议学习星航路线（Study Order）</h3>
                        <ol className="study-pathway">
                          {anTask.data.suggested_study_order.map((step, idx) => (
                            <li key={idx}>
                              <span className="pathway-step-num">{idx + 1}</span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </article>
                    </div>

                    {/* Row 2: Difficult Points & Prerequisites */}
                    <article className="nebula-card">
                      <h3>✦ 核心认知难点与前置知识拆解（Difficult Points & Prerequisites）</h3>
                      <div className="difficult-grid">
                        {anTask.data.difficult_points.map((dp, idx) => (
                          <div key={idx} className="difficult-item-card">
                            <h4>⚡ {dp.point}</h4>
                            <p className="diff-reason">
                              <strong>易错根源：</strong>
                              {dp.reason}
                            </p>
                            <div className="prereq-box">
                              <span className="prereq-tag">必备前置知识</span>
                              <span>{dp.prerequisite}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </article>

                    {/* Row 3: Lecture Outline */}
                    <article className="nebula-card corona-highlight-card">
                      <div className="subpanel-header">
                        <h3>★ 讲义复习大纲（Lecture Outline）</h3>
                        <span className="star-badge">点击学习目标可自检勾选</span>
                      </div>

                      <div className="outline-objectives">
                        <h4>学习目标（Learning Objectives）</h4>
                        {anTask.data.outline.objectives.map((obj, idx) => (
                          <label key={idx} className="objective-check-row">
                            <input
                              type="checkbox"
                              checked={Boolean(checkedObjectives[idx])}
                              onChange={() =>
                                setCheckedObjectives((prev) => ({ ...prev, [idx]: !prev[idx] }))
                              }
                            />
                            <span className={checkedObjectives[idx] ? "obj-done" : ""}>{obj}</span>
                          </label>
                        ))}
                      </div>

                      <div className="outline-sections-grid">
                        {anTask.data.outline.sections.map((os, idx) => (
                          <div key={idx} className="outline-sec-box">
                            <div className="outline-sec-head">
                              <span className="sec-anchor-tag">{os.id}</span>
                              <strong>{os.title}</strong>
                            </div>
                            <ul>
                              {os.points.map((pt, pi) => (
                                <li key={pi}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </article>

                    {/* Row 4: Key Terms Table */}
                    <article className="nebula-card">
                      <div className="subpanel-header">
                        <h3>✦ 专业术语精解表（原文 + 译法 + 严谨定义）</h3>
                        <input
                          type="search"
                          placeholder="过滤术语或定义..."
                          aria-label="过滤核心术语表"
                          value={termFilter}
                          onChange={(e) => setTermFilter(e.target.value)}
                        />
                      </div>
                      <div className="table-scroll">
                        <table className="cosmic-table">
                          <thead>
                            <tr>
                              <th>原文术语 (Term)</th>
                              <th>标准译法</th>
                              <th>严谨学术释义</th>
                              <th>讲义语境 / 出处</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredKeyTerms.map((kt, idx) => (
                              <tr key={idx}>
                                <td className="term-en">{kt.term}</td>
                                <td className="term-zh">{kt.translation}</td>
                                <td>{kt.definition}</td>
                                <td className="term-ctx">{kt.context}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </article>

                    {/* Row 5: Traceable Self-Test Quiz */}
                    <article className="nebula-card quiz-observatory">
                      <div className="subpanel-header">
                        <div>
                          <h3>★ 溯源交互式自测舱（Self-Test Quiz）</h3>
                          <p className="sub-hint">
                            答案与深度解析默认折叠；点击选项即可自测，点击章节徽标可直接回查原文依据。
                          </p>
                        </div>
                        <div className="quiz-score-pill">
                          已作答 {answeredCount} / {anTask.data.quiz.length} 题 · 答对 {correctCount} 题
                        </div>
                      </div>

                      <div className="quiz-cards-list">
                        {anTask.data.quiz.map((q, qIdx) => {
                          const picked = selectedQuizOption[qIdx];
                          const isRevealed = Boolean(revealedQuiz[qIdx]);
                          return (
                            <div key={qIdx} className="quiz-card">
                              <div className="quiz-q-header">
                                <span className="quiz-num">Q{qIdx + 1}</span>
                                <p className="quiz-question-text">{q.question}</p>
                                <button
                                  type="button"
                                  className="source-ref-btn"
                                  onClick={() => openSourceSectionModal(q.source_ref)}
                                  title="点击对照回查原文章节"
                                >
                                  ⌖ 原文溯源：{q.source_ref}
                                </button>
                              </div>

                              <div className="quiz-options-grid" role="radiogroup" aria-label={`第 ${qIdx + 1} 题选项`}>
                                {q.options.map((opt, oIdx) => {
                                  const isPicked = picked === oIdx;
                                  const isCorrect = oIdx === q.answer_index;
                                  let stateClass = "";
                                  if (picked !== undefined || isRevealed) {
                                    if (isCorrect) stateClass = "opt-correct";
                                    else if (isPicked) stateClass = "opt-wrong";
                                  }
                                  return (
                                    <button
                                      key={oIdx}
                                      type="button"
                                      role="radio"
                                      aria-checked={isPicked}
                                      className={`quiz-option-btn ${isPicked ? "opt-picked" : ""} ${stateClass}`}
                                      onClick={() =>
                                        setSelectedQuizOption((prev) => ({ ...prev, [qIdx]: oIdx }))
                                      }
                                    >
                                      <span className="opt-letter">
                                        {String.fromCharCode(65 + oIdx)}
                                      </span>
                                      <span>{opt}</span>
                                    </button>
                                  );
                                })}
                              </div>

                              <div className="quiz-card-footer">
                                <button
                                  type="button"
                                  aria-expanded={isRevealed}
                                  className="cosmos-btn ghost-mini-btn"
                                  onClick={() =>
                                    setRevealedQuiz((prev) => ({ ...prev, [qIdx]: !prev[qIdx] }))
                                  }
                                >
                                  {isRevealed ? "▲ 收起答案与解析" : "▼ 展开答案与深度解析"}
                                </button>
                              </div>

                              {isRevealed && (
                                <div className="quiz-explanation-box">
                                  <p className="ans-headline">
                                    ✦ 正确答案：
                                    <strong>
                                      {String.fromCharCode(65 + q.answer_index)}.{" "}
                                      {q.options[q.answer_index]}
                                    </strong>
                                  </p>
                                  <p className="ans-detail">{q.explanation}</p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  </div>
                )}
              </section>
            )}
          </main>
        )}

        {/* Source Section Traceability Modal */}
        {previewSection && (
          <div
            className="cosmos-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-sec-title"
            onClick={() => setPreviewSection(null)}
          >
            <div className="cosmos-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="subpanel-header">
                <div>
                  <span className="sec-anchor-tag accent-tag">原文章节溯源核验 · {previewSection.id}</span>
                  <h3 id="modal-sec-title">{previewSection.heading}</h3>
                </div>
                <button
                  type="button"
                  className="cosmos-btn ghost-mini-btn"
                  onClick={() => setPreviewSection(null)}
                >
                  ✕ 关闭
                </button>
              </div>
              <MarkdownRenderer markdown={previewSection.content_md} />
            </div>
          </div>
        )}

        <footer className="cosmos-footer">
          <p>
            ASTRAL LEXICON · 知海星图 ｜ Built for ILMUcode : Jom Bina Hackathon · Powered by Gemini 4
          </p>
        </footer>
      </div>
    </div>
  );
}
