import katex from "katex";
import "katex/dist/katex.min.css";
import { useState, type ReactNode } from "react";
import { API_BASE } from "../api/client";

interface MarkdownRendererProps {
  markdown: string;
  copyLabel?: string;
  copiedLabel?: string;
}

function renderKatexSafe(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: "ignore",
    });
  } catch {
    return tex;
  }
}

function resolveAssetUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("/api/") && API_BASE) {
    return `${API_BASE}${trimmed}`;
  }
  return trimmed;
}

function renderInlineNodes(text: string): ReactNode[] {
  // Tokenize inline code, inline math ($...$ or \(...\)), images, bold, and citations [1]
  const pattern =
    /(`[^`]+`)|(\\\([^\n]+?\\\))|((?<!\$)\$(?!\$)[^\$\n]+?(?<!\$)\$(?!\$))|(!\[[^\]]*\]\([^)]+\))|(\*\*[^*]+\*\*)|(\[\d+(?:\s*,\s*\d+)*\])/g;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    keyIdx += 1;

    if (match[1]) {
      nodes.push(
        <code key={keyIdx} className="inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (match[2]) {
      const html = renderKatexSafe(token.slice(2, -2), false);
      nodes.push(
        <span
          key={keyIdx}
          className="math-inline"
          dangerouslySetInnerHTML={{ __html: html }}
        />,
      );
    } else if (match[3]) {
      const html = renderKatexSafe(token.slice(1, -1), false);
      nodes.push(
        <span
          key={keyIdx}
          className="math-inline"
          dangerouslySetInnerHTML={{ __html: html }}
        />,
      );
    } else if (match[4]) {
      const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(token);
      if (imgMatch) {
        nodes.push(
          <figure key={keyIdx} className="doc-figure">
            <img
              src={resolveAssetUrl(imgMatch[2])}
              alt={imgMatch[1] || "Document figure"}
              loading="lazy"
            />
            {imgMatch[1] && <figcaption>{imgMatch[1]}</figcaption>}
          </figure>,
        );
      } else {
        nodes.push(token);
      }
    } else if (match[5]) {
      nodes.push(<strong key={keyIdx}>{token.slice(2, -2)}</strong>);
    } else if (match[6]) {
      nodes.push(
        <span key={keyIdx} className="citation-chip" title="文献引用编号">
          {token}
        </span>,
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function CodeBlockCard({
  lang,
  code,
  copyLabel = "复制代码",
  copiedLabel = "已复制",
}: {
  lang: string;
  code: string;
  copyLabel?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="code-block-card">
      <div className="code-block-header">
        <span className="code-lang">{lang || "code"}</span>
        <button
          type="button"
          className="ghost-mini-btn"
          onClick={() => {
            void navigator.clipboard?.writeText(code);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? copiedLabel : copyLabel}
        </button>
      </div>
      <pre className="code-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Academic Markdown renderer preserving LaTeX formulas, code blocks, tables, images, and citations.
 */
export function MarkdownRenderer({
  markdown,
  copyLabel,
  copiedLabel,
}: MarkdownRendererProps) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // 1. Fenced code block ```lang ... ```
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        buf.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blockKey += 1;
      blocks.push(
        <CodeBlockCard
          key={blockKey}
          lang={lang}
          code={buf.join("\n")}
          copyLabel={copyLabel}
          copiedLabel={copiedLabel}
        />,
      );
      continue;
    }

    // 2. Display math $$ ... $$ or \[ ... \]
    if (line.trim().startsWith("$$") || line.trim().startsWith("\\[")) {
      const isDollar = line.trim().startsWith("$$");
      const closeToken = isDollar ? "$$" : "\\]";
      const openLen = 2;
      const trimmed = line.trim();

      // Single-line $$...$$
      if (trimmed.length > 4 && trimmed.endsWith(closeToken)) {
        const tex = trimmed.slice(openLen, -closeToken.length);
        blockKey += 1;
        blocks.push(
          <div
            key={blockKey}
            className="math-display"
            dangerouslySetInnerHTML={{ __html: renderKatexSafe(tex, true) }}
          />,
        );
        i += 1;
        continue;
      }

      const buf: string[] = [trimmed.slice(openLen)];
      i += 1;
      while (i < lines.length && !lines[i].trim().endsWith(closeToken)) {
        buf.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        const lastLine = lines[i].trim();
        buf.push(lastLine.slice(0, -closeToken.length));
        i += 1;
      }
      blockKey += 1;
      blocks.push(
        <div
          key={blockKey}
          className="math-display"
          dangerouslySetInnerHTML={{ __html: renderKatexSafe(buf.join("\n"), true) }}
        />,
      );
      continue;
    }

    // 3. Markdown Table | ... |
    if (
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|[\s:-]+\|/.test(lines[i + 1])
    ) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const headers = parseRow(line);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      blockKey += 1;
      blocks.push(
        <div key={blockKey} className="table-scroll">
          <table className="cosmic-table">
            <thead>
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi}>{renderInlineNodes(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((cell, ci) => (
                    <td key={ci}>{renderInlineNodes(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // 4. Headings # .. ######
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const lvl = headingMatch[1].length;
      const content = renderInlineNodes(headingMatch[2]);
      blockKey += 1;
      if (lvl === 1) blocks.push(<h3 key={blockKey} className="md-h1">{content}</h3>);
      else if (lvl === 2) blocks.push(<h4 key={blockKey} className="md-h2">{content}</h4>);
      else blocks.push(<h5 key={blockKey} className="md-h3">{content}</h5>);
      i += 1;
      continue;
    }

    // 5. Unordered or Ordered Lists
    if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*+]|\d+\.)\s+/, ""));
        i += 1;
      }
      blockKey += 1;
      const ListTag = ordered ? "ol" : "ul";
      blocks.push(
        <ListTag key={blockKey} className="md-list">
          {items.map((it, idx) => (
            <li key={idx}>{renderInlineNodes(it)}</li>
          ))}
        </ListTag>,
      );
      continue;
    }

    // 6. Standard Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !lines[i].trim().startsWith("$$") &&
      !lines[i].trim().startsWith("\\[") &&
      !lines[i].trim().startsWith("|") &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^\s*([-*+]|\d+\.)\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blockKey += 1;
    blocks.push(
      <p key={blockKey} className="md-para">
        {renderInlineNodes(paraLines.join(" "))}
      </p>,
    );
  }

  return <div className="markdown-body">{blocks}</div>;
}
