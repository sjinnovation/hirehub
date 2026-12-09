/**
 * Render Assessment 4 submission + Amol closeout reply markdown to PDF
 * via Playwright Chromium (no extra PDF deps).
 */
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const __dirname = dirname(fileURLToPath(import.meta.url));
const docsDir = resolve(__dirname, "..");

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Minimal markdown → HTML (headings, tables, lists, code, bold, links, images, paragraphs). */
function mdToHtml(md, basedir) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  let inCode = false;
  let codeBuf = [];
  let inUl = false;
  let inTable = false;

  const flushUl = () => {
    if (inUl) {
      out.push("</ul>");
      inUl = false;
    }
  };
  const flushTable = () => {
    if (inTable) {
      out.push("</tbody></table>");
      inTable = false;
    }
  };

  const inline = (text) => {
    let t = escapeHtml(text);
    t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt, src) => {
      const abs = src.startsWith("http") ? src : pathToFileURL(resolve(basedir, src)).href;
      return `<img alt="${alt}" src="${abs}" />`;
    });
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
    t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    return t;
  };

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      flushUl();
      flushTable();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
        inCode = false;
        codeBuf = [];
      }
      i++;
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      i++;
      continue;
    }

    if (/^\|/.test(line)) {
      flushUl();
      const cells = line
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim());
      const isSep = cells.every((c) => /^:?-+:?$/.test(c));
      if (!inTable) {
        out.push("<table><thead><tr>");
        for (const c of cells) out.push(`<th>${inline(c)}</th>`);
        out.push("</tr></thead><tbody>");
        inTable = true;
        i++;
        continue;
      }
      if (isSep) {
        i++;
        continue;
      }
      out.push("<tr>");
      for (const c of cells) out.push(`<td>${inline(c)}</td>`);
      out.push("</tr>");
      i++;
      continue;
    }
    flushTable();

    if (/^### /.test(line)) {
      flushUl();
      out.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (/^## /.test(line)) {
      flushUl();
      out.push(`<h2>${inline(line.slice(3))}</h2>`);
    } else if (/^# /.test(line)) {
      flushUl();
      out.push(`<h1>${inline(line.slice(2))}</h1>`);
    } else if (/^---+$/.test(line.trim())) {
      flushUl();
      out.push("<hr />");
    } else if (/^[-*] /.test(line)) {
      if (!inUl) {
        out.push("<ul>");
        inUl = true;
      }
      out.push(`<li>${inline(line.slice(2))}</li>`);
    } else if (line.trim() === "") {
      flushUl();
    } else {
      flushUl();
      out.push(`<p>${inline(line)}</p>`);
    }
    i++;
  }
  flushUl();
  flushTable();
  return out.join("\n");
}

function wrapHtml(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Segoe UI, Helvetica, Arial, sans-serif; font-size: 11pt; line-height: 1.45; color: #111; max-width: 900px; margin: 24px auto; padding: 0 16px; }
    h1, h2, h3 { color: #0f3d2e; }
    img { max-width: 100%; height: auto; border: 1px solid #ddd; border-radius: 6px; margin: 8px 0 16px; }
    table { border-collapse: collapse; width: 100%; font-size: 10pt; margin: 12px 0; }
    th, td { border: 1px solid #ccc; padding: 6px 8px; vertical-align: top; }
    th { background: #eef6f2; }
    code { font-size: 9.5pt; }
    pre { background: #f6f8f7; padding: 10px; overflow: auto; border-radius: 6px; }
    a { color: #0b5; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

const jobs = [
  {
    md: "ASSESSMENT_4_SUBMISSION.md",
    pdf: "ASSESSMENT_4_SUBMISSION.pdf",
    title: "HireHub Assessment 4 Submission — Memory Layer",
  },
  {
    md: "ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.md",
    pdf: "ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.pdf",
    title: "HireHub Assessment 4 — Reply to Amol (closeout)",
  },
];

const browser = await chromium.launch({ headless: true });
try {
  for (const job of jobs) {
    const mdPath = resolve(docsDir, job.md);
    const pdfPath = resolve(docsDir, job.pdf);
    const tmpHtml = resolve(docsDir, `.tmp-${job.pdf.replace(/\.pdf$/, ".html")}`);
    const md = readFileSync(mdPath, "utf8");
    writeFileSync(tmpHtml, wrapHtml(job.title, mdToHtml(md, docsDir)), "utf8");
    const page = await browser.newPage();
    await page.goto(pathToFileURL(tmpHtml).href, { waitUntil: "networkidle", timeout: 120_000 });
    await page.pdf({
      path: pdfPath,
      format: "A4",
      printBackground: true,
      margin: { top: "14mm", right: "12mm", bottom: "14mm", left: "12mm" },
    });
    await page.close();
    unlinkSync(tmpHtml);
    console.log("wrote", pdfPath);
  }
} finally {
  await browser.close();
}
