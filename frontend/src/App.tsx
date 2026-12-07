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
import {
  MESSAGES,
  UI_LOCALE_OPTIONS,
  defaultTargetLangsForLocale,
  detectInitialLocale,
  persistUserLocale,
  type UiLocale,
} from "./i18n/locales";
import { MOCK_DOCUMENT_DETAIL } from "./mocks/sampleData";
import type { DocumentDetailResponse, Section } from "./types/contract";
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

export function App() {
  const [initialLocaleInfo] = useState(() => detectInitialLocale());
  const [uiLocale, setUiLocale] = useState<UiLocale>(initialLocaleInfo.locale);
  const [isAutoLocale, setIsAutoLocale] = useState<boolean>(initialLocaleInfo.autoDetected);
  const [proverbIdx, setProverbIdx] = useState<number>(0);

  const [detail, setDetail] = useState<DocumentDetailResponse | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("translation");
  const [bilingualView, setBilingualView] = useState<boolean>(true);
  const [selectedLangs, setSelectedLangs] = useState<string[]>(() =>
    defaultTargetLangsForLocale(initialLocaleInfo.locale),
  );
  const [customLangInput, setCustomLangInput] = useState<string>("");
  const [viewingLang, setViewingLang] = useState<string>(() =>
    initialLocaleInfo.locale === "ms" ? "ms" : "zh",
  );
  const [glossaryFilter, setGlossaryFilter] = useState<string>("");
  const [termFilter, setTermFilter] = useState<string>("");

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [starMotionPaused, setStarMotionPaused] = useState<boolean>(false);
  const [awakeningActive, setAwakeningActive] = useState<boolean>(() =>
    typeof window !== "undefined" ? !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches : false,
  );
  const [checkedObjectives, setCheckedObjectives] = useState<Record<number, boolean>>({});
  const [selectedQuizOption, setSelectedQuizOption] = useState<Record<number, number>>({});
  const [revealedQuiz, setRevealedQuiz] = useState<Record<number, boolean>>({});
  const [previewSection, setPreviewSection] = useState<Section | null>(null);
  const [allSummaryOpen, setAllSummaryOpen] = useState<boolean>(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pollFailCountRef = useRef<number>(0);
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    translation: null,
    summary: null,
    analysis: null,
  });

  const t = MESSAGES[uiLocale];
  const activeProverb = t.proverbs[proverbIdx % t.proverbs.length];
  const docId = detail?.document.id ?? null;

  // Sync <html lang="..."> and document.title with active UI locale
  useEffect(() => {
    const htmlLangMap: Record<UiLocale, string> = {
      zh: "zh-CN",
      en: "en",
      ms: "ms-MY",
      ja: "ja",
      ko: "ko",
    };
    window.document.documentElement.lang = htmlLangMap[uiLocale];
    window.document.title = t.pageTitle;
  }, [uiLocale, t.pageTitle]);

  useEffect(() => {
    if (!awakeningActive) return;
    const timer = window.setTimeout(() => setAwakeningActive(false), 2400);
    return () => window.clearTimeout(timer);
  }, [awakeningActive]);

  function handleUiLocaleChange(val: string) {
    setProverbIdx(0);
    if (val === "auto") {
      persistUserLocale(null);
      const redetected = detectInitialLocale();
      setUiLocale(redetected.locale);
      setIsAutoLocale(true);
      setSelectedLangs(defaultTargetLangsForLocale(redetected.locale));
      return;
    }
    const next = val as UiLocale;
    setUiLocale(next);
    setIsAutoLocale(false);
    persistUserLocale(next);
    setSelectedLangs(defaultTargetLangsForLocale(next));
    if (next === "ms" || next === "zh") {
      setViewingLang(next);
    }
  }

  // Poll backend while any task is in `running` state
  useEffect(() => {
    if (!docId || docId === MOCK_DOCUMENT_DETAIL.document.id) return;
    const tasks = detail?.tasks;
    const anyRunning =
      tasks?.translation.status === "running" ||
      tasks?.summary.status === "running" ||
      tasks?.analysis.status === "running";
    if (!anyRunning) return;

    const timer = window.setInterval(async () => {
      try {
        const fresh = await getDocumentDetail(docId);
        pollFailCountRef.current = 0;
        setDetail(fresh);
      } catch (err) {
        pollFailCountRef.current += 1;
        if (pollFailCountRef.current >= 3) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
        }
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
      setErrorMsg(t.invalidIsoLangError);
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
      const helperLang = uiLocale;
      await Promise.all([
        triggerTranslate(up.id, selectedLangs),
        triggerSummarize(up.id, helperLang),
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
      const helperLang = uiLocale;
      if (task === "translation") {
        await triggerTranslate(id, selectedLangs, force);
      } else if (task === "summary") {
        await triggerSummarize(id, helperLang, force);
      } else {
        await triggerAnalyze(id, helperLang, force);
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

      {awakeningActive && !starMotionPaused && (
        <div className="celestial-awakening-overlay" aria-hidden="true">
          <div className="awakening-iris-vignette" />
          <div className="awakening-horizon-gleam" />
          <div className="awakening-lid awakening-lid-top" />
          <div className="awakening-lid awakening-lid-bottom" />
        </div>
      )}

      <div className={`cosmos-container${awakeningActive && !starMotionPaused ? " cosmos-container-awakening" : ""}`}>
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
                <span className="brand-cn">{t.brandCnSubtitle}</span>
              </div>
              <p className="brand-epigraph">{t.epigraph}</p>
            </div>
          </div>

          <div className="topbar-actions">
            {/* Auto Browser/OS UI Language Selector */}
            <div className="locale-selector-pod" title={isAutoLocale ? t.autoMatchedHint : t.uiLangLabel}>
              <span className="locale-globe" aria-hidden="true">
                🌐
              </span>
              <label htmlFor="ui-locale-select" className="sr-only">
                {t.uiLangLabel}
              </label>
              <select
                id="ui-locale-select"
                className="cosmos-locale-select"
                value={uiLocale}
                onChange={(e) => handleUiLocaleChange(e.target.value)}
              >
                {UI_LOCALE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeLabel}
                  </option>
                ))}
                {!isAutoLocale && <option value="auto">↻ Auto ({initialLocaleInfo.rawBrowserLang})</option>}
              </select>
              {isAutoLocale && <span className="auto-locale-pill">{t.autoBadgeShort}</span>}
            </div>

            <button
              type="button"
              className="cosmos-btn ghost-btn"
              aria-pressed={starMotionPaused}
              onClick={() => setStarMotionPaused((p) => !p)}
              title={t.motionToggleTitle}
            >
              {starMotionPaused ? t.resumeGalaxyBtn : t.pauseGalaxyBtn}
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
                setViewingLang(uiLocale === "ms" ? "ms" : "zh");
              }}
            >
              {t.loadSampleBtn}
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
            <span>{t.telemetryStripLeft}</span>
            <span className="telemetry-dot">✦</span>
            <span>{t.telemetryStripRight}</span>
          </div>

          <div className="observatory-hero-center">
            <span className="eyebrow-tag">{t.heroEyebrow}</span>
            <h1 id="observatory-heading" className="hero-heading">
              {t.heroHeading}
            </h1>
            <p className="hero-subtitle-line">{t.heroSubtitle}</p>
            <p className="hero-desc">{t.heroDesc}</p>
          </div>

          <aside className="proverb-constellation-card" aria-label={t.proverbCapsuleLabel}>
            <div className="proverb-card-top">
              <span className="proverb-kicker">✦ {t.proverbCapsuleLabel}</span>
              <button
                type="button"
                className="proverb-cycle-btn"
                onClick={() => setProverbIdx((i) => (i + 1) % t.proverbs.length)}
              >
                {t.nextProverbBtn}
              </button>
            </div>
            <blockquote className="proverb-quote">“{activeProverb.quote}”</blockquote>
            <div className="proverb-meta-row">
              <span className="proverb-reflection">{activeProverb.reflection}</span>
              <cite className="proverb-source">— {activeProverb.source}</cite>
            </div>
          </aside>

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
            aria-label={t.dropzoneAria}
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
              accept=".pdf,.docx,.pptx,.md,.markdown,.txt"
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
              {uploadProgress !== null ? t.dropzoneUploading(uploadProgress) : t.dropzoneIdle}
            </p>
            <p className="dropzone-sub-text">{t.dropzoneSub}</p>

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
              <span className="section-label">{t.targetLangLabel}</span>
              {detail && detail.document.id !== MOCK_DOCUMENT_DETAIL.document.id && (
                <button
                  type="button"
                  className="cosmos-btn mini-accent-btn"
                  onClick={() => void handleRetryTask("translation", false)}
                >
                  {t.incrementalTranslateBtn}
                </button>
              )}
            </div>

            <div className="lang-chips-wrap" role="group" aria-label={t.targetLangLabel}>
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
                    {t.customLangTag(customCode)}
                  </button>
                ))}

              <div className="custom-lang-adder">
                <label htmlFor="iso-lang-input" className="sr-only">
                  {t.customLangPlaceholder}
                </label>
                <input
                  id="iso-lang-input"
                  type="text"
                  placeholder={t.customLangPlaceholder}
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
                  {t.addBtn}
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="cosmos-alert" role="alert">
              <div>
                <strong>{t.alertPrefix}</strong> {errorMsg}
              </div>
              <button
                type="button"
                className="ghost-mini-btn"
                onClick={() => setErrorMsg(null)}
                aria-label={t.closeBtn}
              >
                {t.closeBtn}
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
                  <span className="star-badge">
                    {t.metaFile}
                    {detail.document.meta.filename}
                  </span>
                  <span className="star-badge">
                    {t.metaSourceLang}
                    {detail.document.source_lang.toUpperCase()}
                  </span>
                  <span className="star-badge">{t.metaSections(detail.document.sections.length)}</span>
                  {detail.document.meta.page_count && (
                    <span className="star-badge">{t.metaPages(detail.document.meta.page_count)}</span>
                  )}
                  {detail.document.meta.ocr_used && (
                    <span className="star-badge ocr-badge">{t.metaOcrUsed}</span>
                  )}
                </div>
              </div>
            </div>

            {/* R3 Accessible Tabs */}
            <div
              className="cosmos-tablist"
              role="tablist"
              aria-label="Document Views"
              onKeyDown={handleTabKeyDown}
            >
              {(
                [
                  {
                    key: "translation" as TabKey,
                    title: t.tabTranslation,
                    status: detail.tasks.translation.status,
                    progress: detail.tasks.translation.progress,
                  },
                  {
                    key: "summary" as TabKey,
                    title: t.tabSummary,
                    status: detail.tasks.summary.status,
                    progress: detail.tasks.summary.progress,
                  },
                  {
                    key: "analysis" as TabKey,
                    title: t.tabAnalysis,
                    status: detail.tasks.analysis.status,
                    progress: detail.tasks.analysis.progress,
                  },
                ] as const
              ).map((tab) => {
                const selected = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    ref={(el) => {
                      tabRefs.current[tab.key] = el;
                    }}
                    id={`tab-${tab.key}`}
                    role="tab"
                    type="button"
                    tabIndex={selected ? 0 : -1}
                    aria-selected={selected}
                    aria-controls={`panel-${tab.key}`}
                    className={`cosmos-tab ${selected ? "cosmos-tab-active" : ""}`}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    <span className="tab-name">{tab.title}</span>
                    <span className={`status-pill status-${tab.status}`}>
                      {tab.status === "running" && tab.progress
                        ? tab.progress
                        : t.statusLabels[tab.status]}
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
                      <div className="lang-switcher" role="group" aria-label="Target Language Switcher">
                        {trTask.data.items.map((it) => (
                          <button
                            key={it.lang}
                            type="button"
                            className={`pill-switch ${viewingLang === it.lang ? "pill-switch-active" : ""}`}
                            onClick={() => setViewingLang(it.lang)}
                          >
                            {t.translationBadgePrefix}
                            {it.lang.toUpperCase()}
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
                      {bilingualView ? t.switchToSingleCol : t.switchToBilingual}
                    </button>
                  </div>

                  {activeTrItem && (
                    <div className="toolbar-group">
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportTranslationMd(detail.document, activeTrItem)}
                      >
                        {t.exportTransMd}
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => void exportTranslationDocx(detail.document, activeTrItem)}
                      >
                        {t.exportTransDocx}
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
                        {t.exportGlossaryCsv}
                      </button>
                    </div>
                  )}
                </div>

                {trTask?.status === "running" && (
                  <div className="orbital-loading">
                    <div className="spinner-orbit" aria-hidden="true" />
                    <p>{t.transRunningMsg(trTask.progress ?? "...")}</p>
                  </div>
                )}

                {trTask?.status === "failed" && (
                  <div className="cosmos-alert" role="alert">
                    <div>
                      <strong>{t.transFailedPrefix}</strong> {trTask.error?.message ?? "Error"}
                    </div>
                    <button
                      type="button"
                      className="cosmos-btn nebula-btn"
                      onClick={() => void handleRetryTask("translation", true)}
                    >
                      {t.retryTransBtn}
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
                                  <span className="sec-anchor-tag">
                                    {origSec.id} · {t.sourceTag}
                                  </span>
                                  <h3 className="pane-heading">{origSec.heading}</h3>
                                </header>
                                <MarkdownRenderer
                                  markdown={origSec.content_md}
                                  copyLabel={t.copyCodeBtn}
                                  copiedLabel={t.copiedCodeBtn}
                                />
                              </article>
                            )}

                            <article className="nebula-card target-pane">
                              <header className="pane-header">
                                <span className="sec-anchor-tag accent-tag">
                                  {origSec.id} · {activeTrItem.lang.toUpperCase()} {t.targetTagSuffix}
                                </span>
                                <h3 className="pane-heading">{transSec?.heading ?? origSec.heading}</h3>
                              </header>
                              <MarkdownRenderer
                                markdown={transSec?.content_md ?? ""}
                                copyLabel={t.copyCodeBtn}
                                copiedLabel={t.copiedCodeBtn}
                              />
                            </article>
                          </div>
                        );
                      })}
                    </div>

                    {/* Glossary Drawer */}
                    {activeTrItem.glossary.length > 0 && (
                      <div className="nebula-card glossary-panel">
                        <div className="subpanel-header">
                          <h3>{t.glossaryHeading}</h3>
                          <input
                            type="search"
                            placeholder={t.glossarySearchPlaceholder}
                            aria-label={t.glossarySearchPlaceholder}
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
                      {allSummaryOpen ? t.collapseAllSummary : t.expandAllSummary}
                    </button>
                  </div>

                  {smTask?.data && (
                    <div className="toolbar-group">
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportSummaryMd(detail.document, smTask.data!)}
                      >
                        {t.exportSummaryMd}
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => void exportSummaryDocx(detail.document, smTask.data!)}
                      >
                        {t.exportSummaryDocx}
                      </button>
                    </div>
                  )}
                </div>

                {smTask?.status === "running" && (
                  <div className="orbital-loading">
                    <div className="spinner-orbit" aria-hidden="true" />
                    <p>{t.summaryRunningMsg}</p>
                  </div>
                )}

                {smTask?.status === "failed" && (
                  <div className="cosmos-alert" role="alert">
                    <div>
                      <strong>{t.summaryFailedPrefix}</strong> {smTask.error?.message ?? "Error"}
                    </div>
                    <button
                      type="button"
                      className="cosmos-btn nebula-btn"
                      onClick={() => void handleRetryTask("summary", true)}
                    >
                      {t.retrySummaryBtn}
                    </button>
                  </div>
                )}

                {smTask?.data && (
                  <div className="summary-stack">
                    <article className="nebula-card corona-highlight-card">
                      <div className="subpanel-header">
                        <h3>{t.execSummaryHeading}</h3>
                        <span className="star-badge">
                          {t.charCapBadge(smTask.data.executive_summary.length)}
                        </span>
                      </div>
                      <p className="exec-summary-text">{smTask.data.executive_summary}</p>
                    </article>

                    <article className="nebula-card">
                      <h3>{t.keyPointsHeading}</h3>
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
                      <h3>{t.sectionSummariesHeading}</h3>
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
                        {t.exportAnalysisMd}
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => void exportAnalysisDocx(detail.document, anTask.data!)}
                      >
                        {t.exportAnalysisDocx}
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportOutlineMd(detail.document, anTask.data!)}
                      >
                        {t.exportOutlineMd}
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
                        {t.exportGlossaryCsv}
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportQuizMd(detail.document, anTask.data!)}
                      >
                        {t.exportQuizMd}
                      </button>
                      <button
                        type="button"
                        className="cosmos-btn export-btn"
                        onClick={() => exportQuizCsv(detail.document, anTask.data!)}
                      >
                        {t.exportQuizCsv}
                      </button>
                    </div>
                  </div>
                )}

                {anTask?.status === "running" && (
                  <div className="orbital-loading">
                    <div className="spinner-orbit" aria-hidden="true" />
                    <p>{t.analysisRunningMsg}</p>
                  </div>
                )}

                {anTask?.status === "failed" && (
                  <div className="cosmos-alert" role="alert">
                    <div>
                      <strong>{t.analysisFailedPrefix}</strong> {anTask.error?.message ?? "Error"}
                    </div>
                    <button
                      type="button"
                      className="cosmos-btn nebula-btn"
                      onClick={() => void handleRetryTask("analysis", true)}
                    >
                      {t.retryAnalysisBtn}
                    </button>
                  </div>
                )}

                {anTask?.data && (
                  <div className="analysis-constellation">
                    {/* Row 1: Structure Tree + Study Order */}
                    <div className="two-col-cosmos">
                      <article className="nebula-card">
                        <h3>{t.structureTreeHeading}</h3>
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
                        <h3>{t.studyOrderHeading}</h3>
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
                      <h3>{t.difficultPointsHeading}</h3>
                      <div className="difficult-grid">
                        {anTask.data.difficult_points.map((dp, idx) => (
                          <div key={idx} className="difficult-item-card">
                            <h4>⚡ {dp.point}</h4>
                            <p className="diff-reason">
                              <strong>{t.reasonLabel}</strong>
                              {dp.reason}
                            </p>
                            <div className="prereq-box">
                              <span className="prereq-tag">{t.prereqBadge}</span>
                              <span>{dp.prerequisite}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </article>

                    {/* Row 3: Lecture Outline */}
                    <article className="nebula-card corona-highlight-card">
                      <div className="subpanel-header">
                        <h3>{t.outlineHeading}</h3>
                        <span className="star-badge">{t.outlineCheckHint}</span>
                      </div>

                      <div className="outline-objectives">
                        <h4>{t.objectivesHeading}</h4>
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
                        <h3>{t.keyTermsHeading}</h3>
                        <input
                          type="search"
                          placeholder={t.termFilterPlaceholder}
                          aria-label={t.termFilterPlaceholder}
                          value={termFilter}
                          onChange={(e) => setTermFilter(e.target.value)}
                        />
                      </div>
                      <div className="table-scroll">
                        <table className="cosmic-table">
                          <thead>
                            <tr>
                              <th>{t.colTerm}</th>
                              <th>{t.colTranslation}</th>
                              <th>{t.colDefinition}</th>
                              <th>{t.colContext}</th>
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
                          <h3>{t.quizHeading}</h3>
                          <p className="sub-hint">{t.quizSubHint}</p>
                        </div>
                        <div className="quiz-score-pill">
                          {t.quizScorePill(answeredCount, anTask.data.quiz.length, correctCount)}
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
                                >
                                  {t.sourceRefBtn(q.source_ref)}
                                </button>
                              </div>

                              <div
                                className="quiz-options-grid"
                                role="radiogroup"
                                aria-label={`Question ${qIdx + 1}`}
                              >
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
                                  {isRevealed ? t.hideAnswerBtn : t.showAnswerBtn}
                                </button>
                              </div>

                              {isRevealed && (
                                <div className="quiz-explanation-box">
                                  <p className="ans-headline">
                                    {t.correctAnswerLabel}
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
                  <span className="sec-anchor-tag accent-tag">
                    {t.modalSourceBadge} · {previewSection.id}
                  </span>
                  <h3 id="modal-sec-title">{previewSection.heading}</h3>
                </div>
                <button
                  type="button"
                  className="cosmos-btn ghost-mini-btn"
                  onClick={() => setPreviewSection(null)}
                >
                  ✕ {t.closeBtn}
                </button>
              </div>
              <MarkdownRenderer
                markdown={previewSection.content_md}
                copyLabel={t.copyCodeBtn}
                copiedLabel={t.copiedCodeBtn}
              />
            </div>
          </div>
        )}

        <footer className="cosmos-footer">
          <p>{t.footerText}</p>
        </footer>
      </div>
    </div>
  );
}
