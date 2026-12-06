import { Document as DocxDocument, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import type {
  Analysis,
  Document,
  GlossaryItem,
  Summary,
  TranslationItem,
} from "../types/contract";

function saveBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = window.document.createElement("a");
  a.href = url;
  a.download = filename;
  window.document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadMarkdown(filename: string, mdContent: string) {
  const blob = new Blob([mdContent], { type: "text/markdown;charset=utf-8" });
  saveBlob(filename, blob);
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsvUtf8Bom(filename: string, headers: string[], rows: (string | number)[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ];
  // UTF-8 BOM (\uFEFF) ensures Excel on Windows/macOS opens CJK text cleanly
  const blob = new Blob(["\uFEFF" + lines.join("\r\n") + "\r\n"], {
    type: "text/csv;charset=utf-8",
  });
  saveBlob(filename, blob);
}

async function buildAndSaveDocx(
  filename: string,
  title: string,
  sections: { heading: string; lines: string[] }[],
) {
  const children: Paragraph[] = [
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 240 },
    }),
  ];

  for (const sec of sections) {
    children.push(
      new Paragraph({
        text: sec.heading,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 280, after: 120 },
      }),
    );
    for (const line of sec.lines) {
      if (!line.trim()) continue;
      children.push(
        new Paragraph({
          children: [new TextRun({ text: line, size: 22 })],
          spacing: { after: 100 },
        }),
      );
    }
  }

  const doc = new DocxDocument({
    sections: [{ properties: {}, children }],
  });
  const blob = await Packer.toBlob(doc);
  saveBlob(filename, blob);
}

function stemName(filename: string): string {
  return filename.replace(/\.[^.]+$/, "") || "document";
}

// ==========================================
// R7 Exporters: Translation (.md / .docx)
// ==========================================
export function exportTranslationMd(doc: Document, item: TranslationItem) {
  const parts: string[] = [
    `# ${doc.title} (${item.lang.toUpperCase()} Translation)`,
    "",
    ...item.sections.flatMap((s) => [`## ${s.heading}`, "", s.content_md, ""]),
  ];
  if (item.glossary.length > 0) {
    parts.push("## Terminology Glossary", "", "| Source | Translation | Lang |", "|---|---|---|");
    for (const g of item.glossary) {
      parts.push(`| ${g.src} | ${g.tgt} | ${g.lang} |`);
    }
  }
  downloadMarkdown(`${stemName(doc.meta.filename)}.${item.lang}.md`, parts.join("\n"));
}

export async function exportTranslationDocx(doc: Document, item: TranslationItem) {
  const sections = item.sections.map((s) => ({
    heading: s.heading,
    lines: s.content_md.split("\n"),
  }));
  if (item.glossary.length > 0) {
    sections.push({
      heading: "专业术语对照表 (Glossary)",
      lines: item.glossary.map((g) => `${g.src}  →  ${g.tgt} (${g.lang})`),
    });
  }
  await buildAndSaveDocx(
    `${stemName(doc.meta.filename)}.${item.lang}.docx`,
    `${doc.title} [${item.lang.toUpperCase()}]`,
    sections,
  );
}

// ==========================================
// R7 Exporters: Summary (.md / .docx)
// ==========================================
export function exportSummaryMd(doc: Document, summary: Summary) {
  const lines = [
    `# ${doc.title} — 结构化总结`,
    "",
    "## 执行摘要 (Executive Summary)",
    "",
    summary.executive_summary,
    "",
    "## 核心要点 (Key Points)",
    "",
    ...summary.key_points.map((kp) => `- ${kp}`),
    "",
    "## 分节摘要 (Section Summaries)",
    "",
    ...summary.section_summaries.flatMap((s) => [`### ${s.heading} (${s.id})`, "", s.summary, ""]),
  ];
  downloadMarkdown(`${stemName(doc.meta.filename)}.summary.md`, lines.join("\n"));
}

export async function exportSummaryDocx(doc: Document, summary: Summary) {
  await buildAndSaveDocx(`${stemName(doc.meta.filename)}.summary.docx`, `${doc.title} — 总结`, [
    { heading: "执行摘要 (Executive Summary)", lines: [summary.executive_summary] },
    { heading: "核心要点 (Key Points)", lines: summary.key_points.map((kp, i) => `${i + 1}. ${kp}`) },
    ...summary.section_summaries.map((s) => ({
      heading: `${s.heading} (${s.id})`,
      lines: [s.summary],
    })),
  ]);
}

// ==========================================
// R7 Exporters: Analysis (.md / .docx) + Outline (.md) + Glossary (.csv) + Quiz (.md / .csv)
// ==========================================
export function exportAnalysisMd(doc: Document, an: Analysis) {
  const lines = [
    `# ${doc.title} — 深度教学分析报告`,
    "",
    "## 1. 章节结构与教学定位",
    "",
    ...an.structure.map((s) => `- **${s.heading}** (\`${s.id}\`, L${s.level})：${s.purpose}`),
    "",
    "## 2. 核心术语表",
    "",
    "| 原文术语 | 译法 | 释义 | 出处/上下文 |",
    "|---|---|---|---|",
    ...an.key_terms.map((k) => `| ${k.term} | ${k.translation} | ${k.definition} | ${k.context} |`),
    "",
    "## 3. 难点拆解与前置知识",
    "",
    ...an.difficult_points.flatMap((d) => [
      `- **难点**：${d.point}`,
      `  - 易错原因：${d.reason}`,
      `  - 前置知识：${d.prerequisite}`,
    ]),
    "",
    "## 4. 建议学习顺序",
    "",
    ...an.suggested_study_order.map((step, i) => `${i + 1}. ${step}`),
    "",
    "## 5. 讲义大纲 (Lecture Outline)",
    "",
    "### 学习目标",
    ...an.outline.objectives.map((o) => `- ${o}`),
    "",
    ...an.outline.sections.flatMap((os) => [
      `### ${os.title} (\`${os.id}\`)`,
      ...os.points.map((p) => `- ${p}`),
      "",
    ]),
    "## 6. 自测题 (Quiz)",
    "",
    ...an.quiz.flatMap((q, i) => [
      `### Q${i + 1}. ${q.question} *(来源: ${q.source_ref})*`,
      ...q.options.map((opt, oi) => `- ${String.fromCharCode(65 + oi)}. ${opt}`),
      "",
      `> **正确答案**：${String.fromCharCode(65 + q.answer_index)}  `,
      `> **解析**：${q.explanation}`,
      "",
    ]),
  ];
  downloadMarkdown(`${stemName(doc.meta.filename)}.analysis.md`, lines.join("\n"));
}

export async function exportAnalysisDocx(doc: Document, an: Analysis) {
  await buildAndSaveDocx(
    `${stemName(doc.meta.filename)}.analysis.docx`,
    `${doc.title} — 深度教学分析`,
    [
      {
        heading: "1. 章节结构与用途",
        lines: an.structure.map((s) => `[${s.id}] ${s.heading}: ${s.purpose}`),
      },
      {
        heading: "2. 核心术语表",
        lines: an.key_terms.map(
          (k) => `${k.term}（${k.translation}）：${k.definition} [${k.context}]`,
        ),
      },
      {
        heading: "3. 难点与前置知识",
        lines: an.difficult_points.map(
          (d) => `难点：${d.point} | 原因：${d.reason} | 前置知识：${d.prerequisite}`,
        ),
      },
      {
        heading: "4. 建议学习顺序",
        lines: an.suggested_study_order.map((s, i) => `${i + 1}. ${s}`),
      },
      {
        heading: "5. 讲义大纲 (Outline)",
        lines: [
          ...an.outline.objectives.map((o) => `目标：${o}`),
          ...an.outline.sections.flatMap((os) => [
            `【${os.title}】`,
            ...os.points.map((p) => `  • ${p}`),
          ]),
        ],
      },
      {
        heading: "6. 自测题与解析 (Quiz)",
        lines: an.quiz.flatMap((q, i) => [
          `Q${i + 1}. ${q.question} (${q.source_ref})`,
          ...q.options.map((opt, oi) => `   ${String.fromCharCode(65 + oi)}. ${opt}`),
          `   答案：${String.fromCharCode(65 + q.answer_index)} — ${q.explanation}`,
        ]),
      },
    ],
  );
}

export function exportOutlineMd(doc: Document, an: Analysis) {
  const lines = [
    `# ${doc.title} — 讲义大纲 (Lecture Outline)`,
    "",
    "## 学习目标 (Learning Objectives)",
    "",
    ...an.outline.objectives.map((o) => `- ${o}`),
    "",
    "## 分节核心要点",
    "",
    ...an.outline.sections.flatMap((sec) => [
      `### ${sec.title} (\`${sec.id}\`)`,
      ...sec.points.map((p) => `- ${p}`),
      "",
    ]),
  ];
  downloadMarkdown(`${stemName(doc.meta.filename)}.outline.md`, lines.join("\n"));
}

export function exportGlossaryCsv(
  doc: Document,
  an: Analysis | null,
  trGlossary: GlossaryItem[] = [],
) {
  const rows: (string | number)[][] = [];
  const seen = new Set<string>();

  if (an) {
    for (const kt of an.key_terms) {
      seen.add(kt.term.toLowerCase());
      rows.push([kt.term, kt.translation, kt.definition, kt.context]);
    }
  }
  for (const g of trGlossary) {
    if (!seen.has(g.src.toLowerCase())) {
      seen.add(g.src.toLowerCase());
      rows.push([g.src, g.tgt, "", g.lang]);
    }
  }
  downloadCsvUtf8Bom(
    `${stemName(doc.meta.filename)}.glossary.csv`,
    ["Term (原文)", "Translation (译法)", "Definition (释义)", "Context (出处/语种)"],
    rows,
  );
}

export function exportQuizMd(doc: Document, an: Analysis) {
  const lines = [
    `# ${doc.title} — 自测题集 (Quiz)`,
    "",
    ...an.quiz.flatMap((q, i) => [
      `## Q${i + 1}. ${q.question}`,
      `- **来源章节**：\`${q.source_ref}\``,
      ...q.options.map((opt, oi) => `- **${String.fromCharCode(65 + oi)}**. ${opt}`),
      "",
      `<details><summary>点击查看答案与解析</summary>`,
      "",
      `- **正确答案**：**${String.fromCharCode(65 + q.answer_index)}** (${q.options[q.answer_index] ?? ""})`,
      `- **解析**：${q.explanation}`,
      `</details>`,
      "",
    ]),
  ];
  downloadMarkdown(`${stemName(doc.meta.filename)}.quiz.md`, lines.join("\n"));
}

export function exportQuizCsv(doc: Document, an: Analysis) {
  const rows = an.quiz.map((q, idx) => [
    idx + 1,
    q.question,
    q.options[0] ?? "",
    q.options[1] ?? "",
    q.options[2] ?? "",
    q.options[3] ?? "",
    String.fromCharCode(65 + q.answer_index),
    q.options[q.answer_index] ?? "",
    q.explanation,
    q.source_ref,
  ]);
  downloadCsvUtf8Bom(
    `${stemName(doc.meta.filename)}.quiz.csv`,
    [
      "No.",
      "Question",
      "Option A",
      "Option B",
      "Option C",
      "Option D",
      "Answer Letter",
      "Answer Text",
      "Explanation",
      "Source Section",
    ],
    rows,
  );
}
