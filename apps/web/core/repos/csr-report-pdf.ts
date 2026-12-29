import type { CsrUtilisationReport } from "./institutions";

/* ── CSR utilisation report PDF (docs/15 §7: generated from the same
   aggregates — one source of truth; no separate spreadsheet path; docs/15 §9
   rule 3: no donor identities on partnership-facing surfaces).
   Same minimal in-process PDF writer as receipts/certificates: one A4 page,
   Helvetica text, valid PDF 1.4 bytes (docs/12 §4 keeps PDF in-process). ── */

const PAGE_W = 595.28;
const PAGE_H = 841.89;

interface TextRun {
  text: string;
  x: number;
  y: number;
  size: number;
  font: "F1" | "F2";
  gray?: number;
}

const pdfStr = (s: string) =>
  s.replace(/[^\u0000-\u00ff]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");

const inr = (paise: number) => `INR ${(paise / 100).toLocaleString("en-IN")}`;

function wrap(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > maxChars) {
      if (line) lines.push(line.trim());
      line = w;
    } else {
      line = (line + " " + w).trim();
    }
  }
  if (line) lines.push(line.trim());
  return lines;
}

function layout(report: CsrUtilisationReport): TextRun[] {
  const left = 64;
  const runs: TextRun[] = [
    { text: "MAITERYA", x: left, y: PAGE_H - 90, size: 26, font: "F2" },
    { text: "CSR Utilisation Report", x: left, y: PAGE_H - 118, size: 15, font: "F2" },
    { text: `Prepared for ${report.institution.name}`, x: left, y: PAGE_H - 148, size: 11, font: "F1" },
    { text: `${report.institution.institutionType} partner — engagement period ${report.period.from} to ${report.period.to}`,
      x: left, y: PAGE_H - 164, size: 10, font: "F1", gray: 0.45 },
    { text: "Project utilisation (earmarked funds)", x: left, y: PAGE_H - 200, size: 12, font: "F2" },
  ];

  let y = PAGE_H - 224;
  if (report.projects.length === 0) {
    runs.push({ text: "No linked projects — nothing to report yet.", x: left, y, size: 10, font: "F1", gray: 0.45 });
    y -= 16;
  }
  for (const p of report.projects) {
    runs.push({ text: `${p.title} (${p.code}) — ${p.stateName}`, x: left, y, size: 10.5, font: "F2" });
    y -= 14;
    runs.push({ text: `Funds received: ${inr(p.receivedPaise)}   Refunded: ${inr(p.refundedPaise)}   Utilised: ${inr(p.spentPaise)}   Balance: ${inr(p.balancePaise)}`,
      x: left + 12, y, size: 10, font: "F1" });
    y -= 20;
  }

  if (report.projects.length > 0) {
    runs.push({ text: `Total received ${inr(report.totals.receivedPaise)} — utilised ${inr(report.totals.spentPaise)} — balance ${inr(report.totals.balancePaise)}`,
      x: left, y, size: 10.5, font: "F2" });
    y -= 26;
  }

  if (report.impact.length > 0) {
    runs.push({ text: "Verified impact evidence (approved aggregates)", x: left, y, size: 12, font: "F2" });
    y -= 20;
    for (const m of report.impact.slice(0, 6)) {
      runs.push({ text: `• ${m.name}: ${m.value.toLocaleString("en-IN")} ${m.unit} (${m.periodLabel}, verified)`, x: left + 12, y, size: 10, font: "F1" });
      y -= 14;
    }
    y -= 10;
  }

  const foot = [
    "Figures are computed from the platform's finance and verified-impact records at generation time.",
    "Donor identities are excluded from partner-facing reports; amounts are in Indian Rupees.",
    `Generated ${new Date(report.generatedAt).toLocaleString("en-IN")} — platform record ${report.institution.id}.`,
  ];
  let fy = 120;
  for (const f of foot) {
    for (const line of wrap(f, 100)) {
      runs.push({ text: line, x: left, y: fy, size: 8.5, font: "F1", gray: 0.45 });
      fy -= 11;
    }
  }
  return runs;
}

function contentStream(runs: TextRun[]): string {
  return runs.map((r) =>
    `BT /${r.font} ${r.size} Tf ${r.gray !== undefined ? `${r.gray} g ` : ""}${r.x} ${r.y} Td (${pdfStr(r.text)}) Tj ET`,
  ).join("\n");
}

/** Assemble the full PDF file bytes for one CSR utilisation report. */
export function csrReportPdf(report: CsrUtilisationReport): Buffer {
  const content = contentStream(layout(report));
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}
