import type { TaskStatus } from "../types/contract";

export type UiLocale = "zh" | "en" | "ms" | "ja" | "ko";

export interface UiLocaleOption {
  code: UiLocale;
  nativeLabel: string;
  shortBadge: string;
}

export const UI_LOCALE_OPTIONS: UiLocaleOption[] = [
  { code: "zh", nativeLabel: "简体中文", shortBadge: "中文" },
  { code: "en", nativeLabel: "English", shortBadge: "EN" },
  { code: "ms", nativeLabel: "Bahasa Melayu", shortBadge: "BM" },
  { code: "ja", nativeLabel: "日本語", shortBadge: "日本語" },
  { code: "ko", nativeLabel: "한국어", shortBadge: "한국어" },
];

export interface CulturalProverb {
  quote: string;
  source: string;
  reflection: string;
}

export interface UiMessages {
  pageTitle: string;
  brandCnSubtitle: string;
  epigraph: string;
  autoMatchedHint: string;
  autoBadgeShort: string;
  telemetryStripLeft: string;
  telemetryStripRight: string;
  proverbCapsuleLabel: string;
  nextProverbBtn: string;
  proverbs: CulturalProverb[];
  uiLangLabel: string;
  resumeGalaxyBtn: string;
  pauseGalaxyBtn: string;
  motionToggleTitle: string;
  loadSampleBtn: string;

  heroEyebrow: string;
  heroHeading: string;
  heroSubtitle: string;
  heroDesc: string;

  dropzoneUploading: (pct: number) => string;
  dropzoneIdle: string;
  dropzoneSub: string;
  dropzoneAria: string;

  targetLangLabel: string;
  incrementalTranslateBtn: string;
  customLangPlaceholder: string;
  addBtn: string;
  customLangTag: (code: string) => string;
  invalidIsoLangError: string;
  alertPrefix: string;
  closeBtn: string;

  metaFile: string;
  metaSourceLang: string;
  metaSections: (n: number) => string;
  metaPages: (n: number) => string;
  metaOcrUsed: string;

  tabTranslation: string;
  tabSummary: string;
  tabAnalysis: string;
  statusLabels: Record<TaskStatus, string>;

  translationBadgePrefix: string;
  switchToSingleCol: string;
  switchToBilingual: string;
  exportTransMd: string;
  exportTransDocx: string;
  exportGlossaryCsv: string;
  transRunningMsg: (prog: string) => string;
  transFailedPrefix: string;
  retryTransBtn: string;
  sourceTag: string;
  targetTagSuffix: string;
  glossaryHeading: string;
  glossarySearchPlaceholder: string;

  collapseAllSummary: string;
  expandAllSummary: string;
  exportSummaryMd: string;
  exportSummaryDocx: string;
  summaryRunningMsg: string;
  summaryFailedPrefix: string;
  retrySummaryBtn: string;
  execSummaryHeading: string;
  charCapBadge: (len: number) => string;
  keyPointsHeading: string;
  sectionSummariesHeading: string;

  exportAnalysisMd: string;
  exportAnalysisDocx: string;
  exportOutlineMd: string;
  exportQuizMd: string;
  exportQuizCsv: string;
  analysisRunningMsg: string;
  analysisFailedPrefix: string;
  retryAnalysisBtn: string;

  structureTreeHeading: string;
  studyOrderHeading: string;
  difficultPointsHeading: string;
  reasonLabel: string;
  prereqBadge: string;
  outlineHeading: string;
  outlineCheckHint: string;
  objectivesHeading: string;
  keyTermsHeading: string;
  termFilterPlaceholder: string;
  colTerm: string;
  colTranslation: string;
  colDefinition: string;
  colContext: string;

  quizHeading: string;
  quizSubHint: string;
  quizScorePill: (answered: number, total: number, correct: number) => string;
  sourceRefBtn: (ref: string) => string;
  hideAnswerBtn: string;
  showAnswerBtn: string;
  correctAnswerLabel: string;

  modalSourceBadge: string;
  copyCodeBtn: string;
  copiedCodeBtn: string;
  footerText: string;
}

export const MESSAGES: Record<UiLocale, UiMessages> = {
  zh: {
    pageTitle: "Astral Lexicon · 知海星图 — 智能教学文档转译·总结·分析",
    brandCnSubtitle: "知海星图",
    epigraph: "寄微尘于银汉，借星辉以穷理。",
    autoMatchedHint: "已自动匹配系统语言",
    autoBadgeShort: "自动",
    telemetryStripLeft: "深空巡天 // 赤经 17h 45m 40.04s · 赤纬 −29° 00′ 28.1″",
    telemetryStripRight: "人马座 A* 银心引力区 · 视界尺度 10²⁶ m",
    proverbCapsuleLabel: "星海微尘 · 古今治学格言",
    nextProverbBtn: "↻ 换一句星语",
    proverbs: [
      {
        quote: "寄蜉蝣于天地，渺沧海之一粟。",
        source: "苏轼《前赤壁赋》",
        reflection: "天地浩瀚如星海，知自身之渺小，方生敬畏与求索之心。",
      },
      {
        quote: "吾生也有涯，而知也无涯。",
        source: "《庄子·养生主》",
        reflection: "学海无垠而生命有限，唯有借星图提纲挈领，方不迷失于群籍。",
      },
      {
        quote: "仰观宇宙之大，俯察品类之盛。",
        source: "王羲之《兰亭集序》",
        reflection: "抬头敬仰星汉宏阔，低头细究万卷义理，治学正应如是。",
      },
    ],
    uiLangLabel: "界面语言",
    resumeGalaxyBtn: "✦ 唤醒流动银河",
    pauseGalaxyBtn: "✧ 静止深空星幕",
    motionToggleTitle: "切换星空流动动画（无障碍动效控制）",
    loadSampleBtn: "★ 载入星河示范讲义",

    heroEyebrow: "GEMINI 4 · CELESTIAL KNOWLEDGE ENGINE",
    heroHeading: "仰观无垠星汉 · 洞悉万卷微言",
    heroSubtitle: "智能教学文档精准转译 · 凝练总结 · 讲义大纲与溯源自测",
    heroDesc:
      "于浩渺书海间锚定每一处形式化真理——100% 原样守护 LaTeX 公式、代码与术语体系，拆解认知前置壁垒，构筑可回溯原文的知识星图。",

    dropzoneUploading: (pct) => `正在穿越视界解析卷帙... ${pct}%`,
    dropzoneIdle: "将讲义 / 课件投递至视界星门，或点击开启本地卷宗",
    dropzoneSub:
      "PDF（含扫描件自动 OCR） · Word (.docx) · PPT (.pptx) · Markdown (.md) · 纯文本 (.txt) ｜ 单卷上限 ≤ 50 MB",
    dropzoneAria: "拖拽或点击上传教学文档（支持 PDF、Word .docx、PowerPoint .pptx、Markdown、TXT，单文件不超过 50MB）",

    targetLangLabel: "转译目标语种（多选，支持任意 ISO 639-1 代码）：",
    incrementalTranslateBtn: "✦ 对已选语种执行增量转译",
    customLangPlaceholder: "其他语种如 vi / th",
    addBtn: "+ 添加",
    customLangTag: (code) => `✦ 自定义 (${code})`,
    invalidIsoLangError: "请输入合法的 ISO 639-1 语言代码（例如：zh、ms、vi、th、pt）。",
    alertPrefix: "⚠ 星际链路提示：",
    closeBtn: "关闭",

    metaFile: "文件：",
    metaSourceLang: "源语种：",
    metaSections: (n) => `章节数：${n} 节`,
    metaPages: (n) => `页数：${n} 页`,
    metaOcrUsed: "✦ OCR 扫描件识别已启用",

    tabTranslation: "星轨精准转译",
    tabSummary: "星核凝练总结",
    tabAnalysis: "深空解析 · 大纲与自测",
    statusLabels: {
      pending: "待启动",
      running: "星轨演算中",
      done: "已完成",
      failed: "异常待重试",
    },

    translationBadgePrefix: "译文：",
    switchToSingleCol: "⇄ 切换为：沉浸单栏译文",
    switchToBilingual: "⇄ 切换为：原文 / 译文双栏对照",
    exportTransMd: "↓ 导出译文 (.md)",
    exportTransDocx: "↓ 导出译文 (.docx)",
    exportGlossaryCsv: "↓ 导出术语表 (.csv)",
    transRunningMsg: (prog) => `正在沿星轨逐节精准转译并校验公式完整性（${prog}）...`,
    transFailedPrefix: "转译任务未完成：",
    retryTransBtn: "↻ 立即重试转译",
    sourceTag: "原文",
    targetTagSuffix: "精准译文",
    glossaryHeading: "✦ 本语种全文锁定术语表（Glossary · 同词同译）",
    glossarySearchPlaceholder: "搜索原文或译名...",

    collapseAllSummary: "▲ 全部折叠分节摘要",
    expandAllSummary: "▼ 全部展开分节摘要",
    exportSummaryMd: "↓ 导出总结 (.md)",
    exportSummaryDocx: "↓ 导出总结 (.docx)",
    summaryRunningMsg: "正在凝练全文核心命题与分节摘要...",
    summaryFailedPrefix: "总结任务未完成：",
    retrySummaryBtn: "↻ 立即重试总结",
    execSummaryHeading: "★ 星冕执行摘要（Executive Summary）",
    charCapBadge: (len) => `${len} / 300 字上限`,
    keyPointsHeading: "✦ 核心知识星标（Key Takeaways）",
    sectionSummariesHeading: "✦ 分节脉络摘要（可折叠）",

    exportAnalysisMd: "↓ 分析全集 (.md)",
    exportAnalysisDocx: "↓ 分析全集 (.docx)",
    exportOutlineMd: "↓ 讲义大纲 (.md)",
    exportQuizMd: "↓ 测验题 (.md)",
    exportQuizCsv: "↓ 测验题 (.csv 含答案)",
    analysisRunningMsg: "正在构建讲义知识星图、拆解前置难点并设计可溯源考题...",
    analysisFailedPrefix: "深度分析未完成：",
    retryAnalysisBtn: "↻ 立即重试分析",

    structureTreeHeading: "✦ 章节逻辑结构树（点击节点预览原文）",
    studyOrderHeading: "✦ 建议学习星航路线（Study Order）",
    difficultPointsHeading: "✦ 核心认知难点与前置知识拆解（Difficult Points & Prerequisites）",
    reasonLabel: "易错根源：",
    prereqBadge: "必备前置知识",
    outlineHeading: "★ 讲义复习大纲（Lecture Outline）",
    outlineCheckHint: "点击学习目标可自检勾选",
    objectivesHeading: "学习目标（Learning Objectives）",
    keyTermsHeading: "✦ 专业术语精解表（原文 + 译法 + 严谨定义）",
    termFilterPlaceholder: "过滤术语或定义...",
    colTerm: "原文术语 (Term)",
    colTranslation: "标准译法",
    colDefinition: "严谨学术释义",
    colContext: "讲义语境 / 出处",

    quizHeading: "★ 溯源交互式自测舱（Self-Test Quiz）",
    quizSubHint: "答案与深度解析默认折叠；点击选项即可自测，点击章节徽标可直接回查原文依据。",
    quizScorePill: (ans, total, corr) => `已作答 ${ans} / ${total} 题 · 答对 ${corr} 题`,
    sourceRefBtn: (ref) => `⌖ 原文溯源：${ref}`,
    hideAnswerBtn: "▲ 收起答案与解析",
    showAnswerBtn: "▼ 展开答案与深度解析",
    correctAnswerLabel: "✦ 正确答案：",

    modalSourceBadge: "原文章节溯源核验",
    copyCodeBtn: "复制代码",
    copiedCodeBtn: "已复制",
    footerText:
      "ASTRAL LEXICON · 知海星图 ｜ Built for ILMUcode : Jom Bina Hackathon · Powered by Gemini 4",
  },

  en: {
    pageTitle: "Astral Lexicon — Precision Academic Document Translation, Summary & Mastery",
    brandCnSubtitle: "知海星图",
    epigraph: "Motes of dust adrift the Milky Way, yet by starlight we fathom the laws of all things.",
    autoMatchedHint: "Auto-matched to browser language",
    autoBadgeShort: "Auto",
    telemetryStripLeft: "DEEP FIELD // RA 17h 45m 40.04s · DEC −29° 00′ 28.1″",
    telemetryStripRight: "SAGITTARIUS A* GALACTIC CORE · HORIZON SCALE 10²⁶ m",
    proverbCapsuleLabel: "STARLIGHT ADAGE · HUMILITY & DISCOVERY",
    nextProverbBtn: "↻ Next Adage",
    proverbs: [
      {
        quote: "I have loved the stars too fondly to be fearful of the night.",
        source: "Sarah Williams — The Old Astronomer",
        reflection:
          "Even the densest unfamiliar lecture turns luminous once you learn to read its constellations.",
      },
      {
        quote: "Per aspera ad astra — Through hardships to the stars.",
        source: "Seneca · Classical Latin Proverb",
        reflection:
          "Every rigorous derivation and unfamiliar proof is a stepping stone upward toward clarity.",
      },
      {
        quote:
          "To myself I seem to have been only like a boy playing on the sea-shore... whilst the great ocean of truth lay all undiscovered before me.",
        source: "Sir Isaac Newton",
        reflection:
          "True mastery begins with awe at how vast the undiscovered ocean of knowledge remains.",
      },
    ],
    uiLangLabel: "UI Language",
    resumeGalaxyBtn: "✦ Awaken Flowing Galaxy",
    pauseGalaxyBtn: "✧ Still Deep-Space Sky",
    motionToggleTitle: "Toggle starfield animation (Accessibility motion control)",
    loadSampleBtn: "★ Load Sample Lecture",

    heroEyebrow: "GEMINI 4 · CELESTIAL KNOWLEDGE ENGINE",
    heroHeading: "Gaze Upon the Infinite · Fathom Every Tome",
    heroSubtitle: "Precision Lecture Translation · Executive Synthesis · Study Outline & Traceable Quiz",
    heroDesc:
      "Anchor formal truth across the vast sea of scholarship — 100% verbatim preservation of LaTeX equations, code blocks, and terminology, with prerequisite breakdowns and source-traceable self-assessment.",

    dropzoneUploading: (pct) => `Traversing the event horizon & parsing document... ${pct}%`,
    dropzoneIdle: "Drop your lecture slides / notes into the portal, or click to browse",
    dropzoneSub:
      "PDF (with auto scanned-page OCR) · Word (.docx) · PowerPoint (.pptx) · Markdown (.md) · Text (.txt) ｜ Max ≤ 50 MB",
    dropzoneAria: "Drag and drop or click to upload academic document (PDF, Word, PowerPoint, Markdown, TXT up to 50MB)",

    targetLangLabel: "Target Translation Languages (Multi-select, any ISO 639-1 code):",
    incrementalTranslateBtn: "✦ Translate Newly Selected Languages",
    customLangPlaceholder: "ISO code e.g. vi / th",
    addBtn: "+ Add",
    customLangTag: (code) => `✦ Custom (${code})`,
    invalidIsoLangError: "Please enter a valid ISO 639-1 language code (e.g., zh, ms, vi, th, pt).",
    alertPrefix: "⚠ Telemetry Notice:",
    closeBtn: "Dismiss",

    metaFile: "File: ",
    metaSourceLang: "Source: ",
    metaSections: (n) => `Sections: ${n}`,
    metaPages: (n) => `Pages: ${n}`,
    metaOcrUsed: "✦ Scanned OCR Enabled",

    tabTranslation: "Precision Translation",
    tabSummary: "Executive Synthesis",
    tabAnalysis: "Deep Analysis · Outline & Quiz",
    statusLabels: {
      pending: "Pending",
      running: "Computing",
      done: "Completed",
      failed: "Retry Needed",
    },

    translationBadgePrefix: "Lang: ",
    switchToSingleCol: "⇄ Switch to: Immersive Single Column",
    switchToBilingual: "⇄ Switch to: Side-by-Side Bilingual",
    exportTransMd: "↓ Translation (.md)",
    exportTransDocx: "↓ Translation (.docx)",
    exportGlossaryCsv: "↓ Glossary (.csv)",
    transRunningMsg: (prog) => `Translating sections & verifying formula integrity (${prog})...`,
    transFailedPrefix: "Translation failed:",
    retryTransBtn: "↻ Retry Translation",
    sourceTag: "Source",
    targetTagSuffix: "Translation",
    glossaryHeading: "✦ Locked Document Glossary (100% Consistent Terminology)",
    glossarySearchPlaceholder: "Search source or translated term...",

    collapseAllSummary: "▲ Collapse Section Summaries",
    expandAllSummary: "▼ Expand Section Summaries",
    exportSummaryMd: "↓ Summary (.md)",
    exportSummaryDocx: "↓ Summary (.docx)",
    summaryRunningMsg: "Distilling executive thesis and per-section summaries...",
    summaryFailedPrefix: "Summary failed:",
    retrySummaryBtn: "↻ Retry Summary",
    execSummaryHeading: "★ Executive Summary",
    charCapBadge: (len) => `${len} / 300 cap`,
    keyPointsHeading: "✦ Core Takeaways",
    sectionSummariesHeading: "✦ Per-Section Summaries (Collapsible)",

    exportAnalysisMd: "↓ Full Analysis (.md)",
    exportAnalysisDocx: "↓ Full Analysis (.docx)",
    exportOutlineMd: "↓ Outline (.md)",
    exportQuizMd: "↓ Quiz (.md)",
    exportQuizCsv: "↓ Quiz (.csv w/ Answers)",
    analysisRunningMsg: "Mapping pedagogical structure, prerequisites, outline & traceable quiz...",
    analysisFailedPrefix: "Analysis failed:",
    retryAnalysisBtn: "↻ Retry Analysis",

    structureTreeHeading: "✦ Section Structure Tree (Click node to inspect source)",
    studyOrderHeading: "✦ Recommended Study Pathway",
    difficultPointsHeading: "✦ Difficult Concepts & Prerequisite Breakdown",
    reasonLabel: "Why it is tricky: ",
    prereqBadge: "Prerequisite",
    outlineHeading: "★ Lecture Review Outline",
    outlineCheckHint: "Click objectives to track mastery",
    objectivesHeading: "Learning Objectives",
    keyTermsHeading: "✦ Key Terminology Table (Term + Translation + Definition)",
    termFilterPlaceholder: "Filter terms or definitions...",
    colTerm: "Original Term",
    colTranslation: "Translation",
    colDefinition: "Rigorous Definition",
    colContext: "Lecture Context",

    quizHeading: "★ Source-Traceable Self-Test Quiz",
    quizSubHint:
      "Answers & explanations are collapsed by default; click an option to test yourself or click the section badge to verify source evidence.",
    quizScorePill: (ans, total, corr) => `Answered ${ans} / ${total} · Correct ${corr}`,
    sourceRefBtn: (ref) => `⌖ Source: ${ref}`,
    hideAnswerBtn: "▲ Hide Answer & Explanation",
    showAnswerBtn: "▼ Reveal Answer & Explanation",
    correctAnswerLabel: "✦ Correct Answer: ",

    modalSourceBadge: "Source Section Verification",
    copyCodeBtn: "Copy",
    copiedCodeBtn: "Copied",
    footerText:
      "ASTRAL LEXICON · 知海星图 ｜ Built for ILMUcode : Jom Bina Hackathon · Powered by Gemini 4",
  },

  ms: {
    pageTitle: "Astral Lexicon — Terjemahan, Ringkasan & Analisis Dokumen Pengajaran Pintar",
    brandCnSubtitle: "Peta Bintang Ilmu",
    epigraph:
      "Bagaikan zarah di Bima Sakti yang terbentang, dengan cahaya bintang kita menyelami hakikat ilmu.",
    autoMatchedHint: "Dipadankan dengan bahasa pelayar",
    autoBadgeShort: "Auto",
    telemetryStripLeft: "BALAI CERAP NUSANTARA // BINTANG PARI (CRUX) · ARAH SELATAN",
    telemetryStripRight: "ILMU FALAK MARITIM · PELAYARAN BERPANDUKAN BURUJ",
    proverbCapsuleLabel: "PEPATAH NUSANTARA · CAHAYA BINTANG & ILMU",
    nextProverbBtn: "↻ Pepatah Lain",
    proverbs: [
      {
        quote: "Ilmu pelita hidup.",
        source: "Peribahasa Melayu (DBP)",
        reflection:
          "Seperti gugusan bintang memandu pelayar di samudera malam, ilmu menerangi perjalanan fikiran yang paling rumit.",
      },
      {
        quote: "Berguru kepalang ajar, bagai bunga kembang tak jadi.",
        source: "Peribahasa Melayu — Kamus Dewan (DBP)",
        reflection:
          "Menuntut ilmu menuntut ketekunan hingga ke akar konsep—jangan terhenti di pertengahan jalan.",
      },
      {
        quote: "Kalau kail panjang sejengkal, jangan lautan hendak diduga.",
        source: "Peribahasa Melayu — Kamus Istimewa Peribahasa (DBP)",
        reflection:
          "Di hadapan lautan pengetahuan yang terbentang luas, semaklah prasyarat asas sebelum menyelami teori mendalam.",
      },
    ],
    uiLangLabel: "Bahasa UI",
    resumeGalaxyBtn: "✦ Aktifkan Galaksi",
    pauseGalaxyBtn: "✧ Hentikan Animasi",
    motionToggleTitle: "Togol animasi bintang (Kawalan kebolehcapaian)",
    loadSampleBtn: "★ Muat Contoh Kuliah",

    heroEyebrow: "GEMINI 4 · ENJIN ILMU ANGKASA",
    heroHeading: "Merentasi Cakerawala Ilmu · Menyelami Setiap Makna",
    heroSubtitle: "Terjemahan Tepat · Ringkasan Padat · Rangka Kuliah & Kuiz Berjejak Sumber",
    heroDesc:
      "Direka khas untuk pelajar universiti memahami nota kuliah teknikal — mengekalkan 100% formula LaTeX, blok kod dan ketekalan istilah, sambil menghuraikan pengetahuan prasyarat.",

    dropzoneUploading: (pct) => `Memuat naik & menghurai dokumen... ${pct}%`,
    dropzoneIdle: "Seret fail kuliah ke gerbang ini, atau klik untuk memilih fail",
    dropzoneSub:
      "PDF (termasuk OCR imbasan automatik) · Word (.docx) · PowerPoint (.pptx) · Markdown (.md) · Teks (.txt) ｜ Had ≤ 50 MB",
    dropzoneAria: "Seret atau klik untuk memuat naik dokumen pengajaran (PDF, Word, PowerPoint, Markdown, TXT sehingga 50MB)",

    targetLangLabel: "Bahasa Sasaran Terjemahan (Pilihan berganda, kod ISO 639-1):",
    incrementalTranslateBtn: "✦ Terjemah Bahasa Tambahan",
    customLangPlaceholder: "Kod lain cth. vi / th",
    addBtn: "+ Tambah",
    customLangTag: (code) => `✦ Tersuai (${code})`,
    invalidIsoLangError: "Sila masukkan kod bahasa ISO 639-1 yang sah (cth. zh, ms, vi, th, pt).",
    alertPrefix: "⚠ Makluman Sistem:",
    closeBtn: "Tutup",

    metaFile: "Fail: ",
    metaSourceLang: "Sumber: ",
    metaSections: (n) => `Bab: ${n}`,
    metaPages: (n) => `Halaman: ${n}`,
    metaOcrUsed: "✦ OCR Imbasan Aktif",

    tabTranslation: "Terjemahan Tepat",
    tabSummary: "Ringkasan Eksekutif",
    tabAnalysis: "Analisis · Rangka & Kuiz",
    statusLabels: {
      pending: "Menunggu",
      running: "Memproses",
      done: "Selesai",
      failed: "Cuba Semula",
    },

    translationBadgePrefix: "Bahasa: ",
    switchToSingleCol: "⇄ Tukar: Satu Lajur Terjemahan",
    switchToBilingual: "⇄ Tukar: Paparan Dwibahasa Bersebelahan",
    exportTransMd: "↓ Terjemahan (.md)",
    exportTransDocx: "↓ Terjemahan (.docx)",
    exportGlossaryCsv: "↓ Glosari (.csv)",
    transRunningMsg: (prog) => `Menterjemah bab & mengesahkan keutuhan formula (${prog})...`,
    transFailedPrefix: "Terjemahan gagal:",
    retryTransBtn: "↻ Cuba Semula",
    sourceTag: "Teks Asal",
    targetTagSuffix: "Terjemahan",
    glossaryHeading: "✦ Glosari Istilah Terkunci (Konsisten Seluruh Dokumen)",
    glossarySearchPlaceholder: "Cari istilah asal atau terjemahan...",

    collapseAllSummary: "▲ Lipat Semua Ringkasan Bab",
    expandAllSummary: "▼ Buka Semua Ringkasan Bab",
    exportSummaryMd: "↓ Ringkasan (.md)",
    exportSummaryDocx: "↓ Ringkasan (.docx)",
    summaryRunningMsg: "Menjana ringkasan eksekutif dan isi penting...",
    summaryFailedPrefix: "Ringkasan gagal:",
    retrySummaryBtn: "↻ Cuba Semula",
    execSummaryHeading: "★ Ringkasan Eksekutif",
    charCapBadge: (len) => `${len} / had 300`,
    keyPointsHeading: "✦ Intipati Utama",
    sectionSummariesHeading: "✦ Ringkasan Mengikut Bab",

    exportAnalysisMd: "↓ Analisis Penuh (.md)",
    exportAnalysisDocx: "↓ Analisis Penuh (.docx)",
    exportOutlineMd: "↓ Rangka Kuliah (.md)",
    exportQuizMd: "↓ Kuiz (.md)",
    exportQuizCsv: "↓ Kuiz (.csv + Jawapan)",
    analysisRunningMsg: "Membina struktur bab, prasyarat, rangka kuliah & soalan kuiz...",
    analysisFailedPrefix: "Analisis gagal:",
    retryAnalysisBtn: "↻ Cuba Semula",

    structureTreeHeading: "✦ Pohon Struktur Bab (Klik untuk lihat teks asal)",
    studyOrderHeading: "✦ Urutan Pembelajaran Disyorkan",
    difficultPointsHeading: "✦ Konsep Sukar & Pengetahuan Prasyarat",
    reasonLabel: "Sebab mengelirukan: ",
    prereqBadge: "Prasyarat",
    outlineHeading: "★ Rangka Ulang Kaji Kuliah",
    outlineCheckHint: "Tandakan objektif yang telah dikuasai",
    objectivesHeading: "Objektif Pembelajaran",
    keyTermsHeading: "✦ Jadual Istilah Utama (Asal + Terjemahan + Definisi)",
    termFilterPlaceholder: "Tapis istilah atau definisi...",
    colTerm: "Istilah Asal",
    colTranslation: "Terjemahan",
    colDefinition: "Definisi Akademik",
    colContext: "Konteks Kuliah",

    quizHeading: "★ Kuiz Kendiri Berjejak Sumber",
    quizSubHint:
      "Jawapan dilipat secara lalai; klik pilihan untuk menguji diri dan klik lencana bab untuk rujukan teks asal.",
    quizScorePill: (ans, total, corr) => `Dijawab ${ans} / ${total} · Betul ${corr}`,
    sourceRefBtn: (ref) => `⌖ Rujukan: ${ref}`,
    hideAnswerBtn: "▲ Sembunyikan Jawapan",
    showAnswerBtn: "▼ Papar Jawapan & Huraian",
    correctAnswerLabel: "✦ Jawapan Betul: ",

    modalSourceBadge: "Semakan Teks Asal Bab",
    copyCodeBtn: "Salin Kod",
    copiedCodeBtn: "Disalin",
    footerText:
      "ASTRAL LEXICON · Peta Bintang Ilmu ｜ Dibina untuk ILMUcode : Jom Bina Hackathon · Gemini 4",
  },

  ja: {
    pageTitle: "Astral Lexicon · 知海星図 — 学術講義ドキュメント精密翻訳・要約・解析",
    brandCnSubtitle: "知海星図",
    epigraph: "銀河に浮かぶ微塵なれど、星明かりを借りて万物の理を窮む。",
    autoMatchedHint: "ブラウザ言語を自動適用",
    autoBadgeShort: "自動",
    telemetryStripLeft: "深宇宙観測 // 赤経 17h 45m 40.04s · 赤緯 −29° 00′ 28.1″",
    telemetryStripRight: "いて座A* 銀河中心領域 · 地平スケール 10²⁶ m",
    proverbCapsuleLabel: "星辰の箴言 · 知の謙虚と探究",
    nextProverbBtn: "↻ 別の格言",
    proverbs: [
      {
        quote: "少年老い易く学成り難し、一寸の光陰軽んずべからず。",
        source: "朱熹『偶成』（日本の座右の銘）",
        reflection: "星々を巡る宇宙の時間の中で、一瞬の学びを慈しみ、本質を掴み取る。",
      },
      {
        quote: "螢雪の功（蛍の光、窓の雪）。",
        source: "日本の故事成語・唱歌",
        reflection: "かすかな星明かりや蛍火の下でも、地道な思索の積み重ねが知の山を拓く。",
      },
      {
        quote: "仰げば尊し、知の大海は果てしなく。",
        source: "東洋の学問精神",
        reflection: "未知の広大さを知るほどに謙虚となり、一節一節の定義を大切に読み解く。",
      },
    ],
    uiLangLabel: "表示言語",
    resumeGalaxyBtn: "✦ 銀河アニメーション再生",
    pauseGalaxyBtn: "✧ 星空を静止",
    motionToggleTitle: "星空アニメーション切替（アクセシビリティ設定）",
    loadSampleBtn: "★ サンプル講義を読込",

    heroEyebrow: "GEMINI 4 · CELESTIAL KNOWLEDGE ENGINE",
    heroHeading: "果てなき星漢を仰ぎ · 万巻の微言を洞見す",
    heroSubtitle: "講義資料の精密翻訳 · 構造化要約 · 講義アウトライン＆出典付き演習問題",
    heroDesc:
      "LaTeX 数式・コードブロック・専門用語の一貫性を 100% 保持し、前提知識の分解から原文セクションへ遡れる確認テストまで自動生成します。",

    dropzoneUploading: (pct) => `ドキュメントをアップロード・解析中... ${pct}%`,
    dropzoneIdle: "講義資料をここにドラッグ＆ドロップ、またはクリックして選択",
    dropzoneSub:
      "PDF（スキャンOCR自動対応） · Word (.docx) · PowerPoint (.pptx) · Markdown (.md) · テキスト (.txt) ｜ 上限 ≤ 50 MB",
    dropzoneAria: "講義ドキュメントをアップロード（PDF、Word、PowerPoint、Markdown、TXT、最大50MB）",

    targetLangLabel: "翻訳ターゲット言語（複数選択可・任意の ISO 639-1 コード）：",
    incrementalTranslateBtn: "✦ 選択言語を追加翻訳",
    customLangPlaceholder: "他言語コード 例: vi / th",
    addBtn: "+ 追加",
    customLangTag: (code) => `✦ カスタム (${code})`,
    invalidIsoLangError: "有効な ISO 639-1 言語コードを入力してください（例: zh, ms, ja, fr）。",
    alertPrefix: "⚠ システム通知：",
    closeBtn: "閉じる",

    metaFile: "ファイル：",
    metaSourceLang: "原文言語：",
    metaSections: (n) => `セクション数：${n}`,
    metaPages: (n) => `ページ数：${n}`,
    metaOcrUsed: "✦ スキャンOCR適用済",

    tabTranslation: "精密対訳ビュー",
    tabSummary: "構造化要約",
    tabAnalysis: "深層解析・大綱＆演習",
    statusLabels: {
      pending: "待機中",
      running: "解析中",
      done: "完了",
      failed: "再試行可能",
    },

    translationBadgePrefix: "訳文：",
    switchToSingleCol: "⇄ 訳文のみ（1列表示）に切替",
    switchToBilingual: "⇄ 原文 / 訳文の並列対訳に切替",
    exportTransMd: "↓ 訳文 (.md)",
    exportTransDocx: "↓ 訳文 (.docx)",
    exportGlossaryCsv: "↓ 用語集 (.csv)",
    transRunningMsg: (prog) => `セクションごとに精密翻訳・数式整合性を検証中（${prog}）...`,
    transFailedPrefix: "翻訳エラー：",
    retryTransBtn: "↻ 翻訳を再試行",
    sourceTag: "原文",
    targetTagSuffix: "精密訳",
    glossaryHeading: "✦ 全文統一用語集（Glossary · 訳語ロック）",
    glossarySearchPlaceholder: "用語を検索...",

    collapseAllSummary: "▲ セクション要約をすべて折りたたむ",
    expandAllSummary: "▼ セクション要約をすべて展開",
    exportSummaryMd: "↓ 要約 (.md)",
    exportSummaryDocx: "↓ 要約 (.docx)",
    summaryRunningMsg: "エグゼクティブサマリーと要点を抽出中...",
    summaryFailedPrefix: "要約エラー：",
    retrySummaryBtn: "↻ 要約を再試行",
    execSummaryHeading: "★ エグゼクティブサマリー",
    charCapBadge: (len) => `${len} / 300字上限`,
    keyPointsHeading: "✦ 重要ポイント",
    sectionSummariesHeading: "✦ セクション別要約",

    exportAnalysisMd: "↓ 解析レポート (.md)",
    exportAnalysisDocx: "↓ 解析レポート (.docx)",
    exportOutlineMd: "↓ 講義大綱 (.md)",
    exportQuizMd: "↓ 演習問題 (.md)",
    exportQuizCsv: "↓ 演習問題 (.csv 解答付)",
    analysisRunningMsg: "章構造・前提知識・アウトライン・演習問題を生成中...",
    analysisFailedPrefix: "解析エラー：",
    retryAnalysisBtn: "↻ 解析を再試行",

    structureTreeHeading: "✦ 章構造ツリー（クリックで原文プレビュー）",
    studyOrderHeading: "✦ 推奨学習ルート",
    difficultPointsHeading: "✦ つまずきやすい難所と前提知識",
    reasonLabel: "難しさの理由：",
    prereqBadge: "前提知識",
    outlineHeading: "★ 講義復習アウトライン",
    outlineCheckHint: "学習目標をクリックして達成チェック",
    objectivesHeading: "学習目標（Learning Objectives）",
    keyTermsHeading: "✦ 重要専門用語一覧（原語 + 訳語 + 定義）",
    termFilterPlaceholder: "用語・定義を絞り込み...",
    colTerm: "原語 (Term)",
    colTranslation: "訳語",
    colDefinition: "厳密な定義",
    colContext: "文脈・出現箇所",

    quizHeading: "★ 出典リンク付き理解度チェッククイズ",
    quizSubHint: "解答と解説は初期状態で折りたたまれています。選択肢をクリックして自己採点できます。",
    quizScorePill: (ans, total, corr) => `回答済 ${ans} / ${total} 問 · 正解 ${corr} 問`,
    sourceRefBtn: (ref) => `⌖ 原文参照：${ref}`,
    hideAnswerBtn: "▲ 解答と解説を隠す",
    showAnswerBtn: "▼ 解答と解説を表示",
    correctAnswerLabel: "✦ 正解：",

    modalSourceBadge: "原文セクション参照",
    copyCodeBtn: "コピー",
    copiedCodeBtn: "コピー済",
    footerText:
      "ASTRAL LEXICON · 知海星図 ｜ Built for ILMUcode : Jom Bina Hackathon · Powered by Gemini 4",
  },

  ko: {
    pageTitle: "Astral Lexicon · 지해성도 — 지능형 강의 문서 정밀 번역·요약·분석",
    brandCnSubtitle: "知海星图",
    epigraph: "은하수에 깃든 미진이나, 별빛을 빌려 만물의 이치를 궁구하노라.",
    autoMatchedHint: "브라우저 언어 자동 감지됨",
    autoBadgeShort: "자동",
    telemetryStripLeft: "심우주 관측 // 적경 17h 45m 40.04s · 적위 −29° 00′ 28.1″",
    telemetryStripRight: "궁수자리 A* 은하핵 · 관측 척도 10²⁶ m",
    proverbCapsuleLabel: "별빛 잠언 · 학문의 겸손과 탐구",
    nextProverbBtn: "↻ 다른 격언",
    proverbs: [
      {
        quote: "형설지공 (螢雪之功) — 반딧불과 눈빛 아래 쌓은 배움의 공.",
        source: "동아시아 학문 고사성어",
        reflection: "어두운 밤하늘의 희미한 별빛이라도 쉼 없이 읽고 사유하면 마침내 큰 깨달음에 이릅니다.",
      },
      {
        quote: "학여역수행주 (學如逆水行舟) — 배움은 물살을 거슬러 오르는 배와 같다.",
        source: "전통 학문 잠언",
        reflection: "별자리를 나침반 삼아 나아가듯, 끊임없이 점검하고 복습할 때 비로소 지식이 단단해집니다.",
      },
      {
        quote: "별을 바라보는 자는 땅의 경계에 머물지 않는다.",
        source: "성찰의 사유",
        reflection: "거대한 우주 앞에 선 겸손함이 곧 수식과 원리를 끝까지 파고드는 힘입니다.",
      },
    ],
    uiLangLabel: "화면 언어",
    resumeGalaxyBtn: "✦ 은하 애니메이션 켜기",
    pauseGalaxyBtn: "✧ 밤하늘 정지",
    motionToggleTitle: "별자리 애니메이션 전환 (접근성 모션 제어)",
    loadSampleBtn: "★ 샘플 강의 불러오기",

    heroEyebrow: "GEMINI 4 · CELESTIAL KNOWLEDGE ENGINE",
    heroHeading: "끝없는 은하를 우러러 · 만권의 깊은 뜻을 통찰하다",
    heroSubtitle: "강의 문서 정밀 번역 · 핵심 요약 · 강의 개요 및 출처 연동 퀴즈",
    heroDesc:
      "LaTeX 수식, 코드 블록, 전문 용어의 일관성을 100% 보존하며 선수 지식을 분해하고 원문 섹션으로 역추적 가능한 자가 진단 퀴즈를 생성합니다.",

    dropzoneUploading: (pct) => `문서 업로드 및 구조 분석 중... ${pct}%`,
    dropzoneIdle: "강의 자료를 이곳에 끌어다 놓거나 클릭하여 파일 선택",
    dropzoneSub:
      "PDF (스캔본 자동 OCR 지원) · Word (.docx) · PowerPoint (.pptx) · Markdown (.md) · 텍스트 (.txt) ｜ 최대 ≤ 50 MB",
    dropzoneAria: "강의 문서 드래그 앤 드롭 또는 클릭하여 업로드 (PDF, Word, PowerPoint, Markdown, TXT 최대 50MB)",

    targetLangLabel: "번역 대상 언어 (다중 선택, 모든 ISO 639-1 코드 지원):",
    incrementalTranslateBtn: "✦ 선택 언어 추가 번역",
    customLangPlaceholder: "기타 코드 예: vi / th",
    addBtn: "+ 추가",
    customLangTag: (code) => `✦ 사용자 지정 (${code})`,
    invalidIsoLangError: "올바른 ISO 639-1 언어 코드를 입력해 주세요 (예: zh, ms, ko, vi).",
    alertPrefix: "⚠ 시스템 알림:",
    closeBtn: "닫기",

    metaFile: "파일: ",
    metaSourceLang: "원문 언어: ",
    metaSections: (n) => `섹션: ${n}개`,
    metaPages: (n) => `페이지: ${n}쪽`,
    metaOcrUsed: "✦ 스캔 OCR 적용됨",

    tabTranslation: "정밀 대역 보기",
    tabSummary: "핵심 요약",
    tabAnalysis: "심층 분석 · 개요 및 퀴즈",
    statusLabels: {
      pending: "대기 중",
      running: "연산 중",
      done: "완료됨",
      failed: "재시도 필요",
    },

    translationBadgePrefix: "번역: ",
    switchToSingleCol: "⇄ 번역문 단독 보기로 전환",
    switchToBilingual: "⇄ 원문 / 번역문 양단 대조 보기",
    exportTransMd: "↓ 번역문 (.md)",
    exportTransDocx: "↓ 번역문 (.docx)",
    exportGlossaryCsv: "↓ 용어집 (.csv)",
    transRunningMsg: (prog) => `섹션별 정밀 번역 및 수식 무결성 검증 중 (${prog})...`,
    transFailedPrefix: "번역 실패:",
    retryTransBtn: "↻ 번역 재시도",
    sourceTag: "원문",
    targetTagSuffix: "정밀 번역",
    glossaryHeading: "✦ 문서 전체 고정 용어집 (일관된 용어 번역)",
    glossarySearchPlaceholder: "원문 또는 번역 용어 검색...",

    collapseAllSummary: "▲ 섹션 요약 모두 접기",
    expandAllSummary: "▼ 섹션 요약 모두 펼치기",
    exportSummaryMd: "↓ 요약 (.md)",
    exportSummaryDocx: "↓ 요약 (.docx)",
    summaryRunningMsg: "핵심 요약 및 섹션별 요점을 추출하는 중...",
    summaryFailedPrefix: "요약 실패:",
    retrySummaryBtn: "↻ 요약 재시도",
    execSummaryHeading: "★ 핵심 요약 (Executive Summary)",
    charCapBadge: (len) => `${len} / 300자 제한`,
    keyPointsHeading: "✦ 핵심 요점",
    sectionSummariesHeading: "✦ 섹션별 요약 (접기/펼치기)",

    exportAnalysisMd: "↓ 전체 분석 (.md)",
    exportAnalysisDocx: "↓ 전체 분석 (.docx)",
    exportOutlineMd: "↓ 강의 개요 (.md)",
    exportQuizMd: "↓ 퀴즈 (.md)",
    exportQuizCsv: "↓ 퀴즈 (.csv 정답포함)",
    analysisRunningMsg: "구조 트리, 선수 지식, 강의 개요 및 출처 기반 퀴즈 생성 중...",
    analysisFailedPrefix: "분석 실패:",
    retryAnalysisBtn: "↻ 분석 재시도",

    structureTreeHeading: "✦ 섹션 논리 구조 트리 (클릭 시 원문 미리보기)",
    studyOrderHeading: "✦ 추천 학습 경로",
    difficultPointsHeading: "✦ 핵심 난점 및 필수 선수 지식",
    reasonLabel: "혼동하기 쉬운 이유: ",
    prereqBadge: "선수 지식",
    outlineHeading: "★ 강의 복습 개요 (Lecture Outline)",
    outlineCheckHint: "학습 목표를 클릭하여 달성 여부 체크",
    objectivesHeading: "학습 목표 (Learning Objectives)",
    keyTermsHeading: "✦ 핵심 용어 해설표 (원어 + 번역 + 정의)",
    termFilterPlaceholder: "용어 또는 정의 검색...",
    colTerm: "원어 (Term)",
    colTranslation: "번역어",
    colDefinition: "학술적 정의",
    colContext: "문맥 / 출처",

    quizHeading: "★ 출처 추적형 자가 진단 퀴즈",
    quizSubHint: "정답과 해설은 기본적으로 접혀 있습니다. 보기를 클릭해 채점하고 출처 배지로 원문을 확인하세요.",
    quizScorePill: (ans, total, corr) => `풀이 ${ans} / ${total} · 정답 ${corr}`,
    sourceRefBtn: (ref) => `⌖ 원문 출처: ${ref}`,
    hideAnswerBtn: "▲ 정답 및 해설 접기",
    showAnswerBtn: "▼ 정답 및 상세 해설 펼치기",
    correctAnswerLabel: "✦ 정답: ",

    modalSourceBadge: "원문 섹션 대조 확인",
    copyCodeBtn: "코드 복사",
    copiedCodeBtn: "복사됨",
    footerText:
      "ASTRAL LEXICON · 知海星图 ｜ Built for ILMUcode : Jom Bina Hackathon · Powered by Gemini 4",
  },
};

const STORAGE_KEY = "astral_lexicon_ui_locale";

export function mapBrowserTagToLocale(tag: string): UiLocale | null {
  const lower = tag.trim().toLowerCase();
  if (!lower) return null;
  if (lower.startsWith("zh")) return "zh";
  if (lower.startsWith("ms") || lower.startsWith("id") || lower.startsWith("may")) return "ms";
  if (lower.startsWith("ja")) return "ja";
  if (lower.startsWith("ko")) return "ko";
  if (lower.startsWith("en")) return "en";
  return null;
}

/**
 * Detect visitor's preferred UI locale from saved preference or OS/browser `navigator.languages`.
 */
export function detectInitialLocale(): { locale: UiLocale; autoDetected: boolean; rawBrowserLang: string } {
  const rawBrowserLang =
    (typeof navigator !== "undefined" && (navigator.languages?.[0] || navigator.language)) || "en";

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as UiLocale | null;
    if (saved && saved in MESSAGES) {
      return { locale: saved, autoDetected: false, rawBrowserLang };
    }
  } catch {
    // ignore storage errors in restricted webviews
  }

  if (typeof navigator !== "undefined") {
    const candidates = [...(navigator.languages || []), navigator.language].filter(Boolean);
    for (const tag of candidates) {
      const matched = mapBrowserTagToLocale(tag);
      if (matched) {
        return { locale: matched, autoDetected: true, rawBrowserLang: tag };
      }
    }
  }

  return { locale: "en", autoDetected: true, rawBrowserLang };
}

export function persistUserLocale(locale: UiLocale | null) {
  try {
    if (locale === null) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, locale);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Suggest sensible default translation target languages based on the visitor's detected locale.
 * If UI is English (common for judges uploading English slides), preselect `["zh", "ms"]` so translation
 * immediately showcases multilingual capability rather than source==target passthrough.
 */
export function defaultTargetLangsForLocale(locale: UiLocale): string[] {
  if (locale === "en") return ["zh", "ms"];
  return [locale];
}
