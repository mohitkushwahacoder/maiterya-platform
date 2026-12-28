import type { Certificate } from "./certificates";

/* ── Certificate PDF rendering (docs/06 §5.5: "PDF certificate … P1.
   Numbered; verification endpoint") ──
   Minimal in-process PDF writer: a single page, Helvetica text, no external
   dependencies (docs/12 §4 keeps PDF generation in-process). Output is a
   valid PDF 1.4 byte stream. A4 portrait. ── */

const PAGE_W = 595.28; // A4 width in points
const PAGE_H = 841.89;

interface TextRun {
  text: string;
  x: number;
  y: number;
  size: number;
  font: "F1" | "F2"; // Helvetica, Helvetica-Bold
  gray?: number; // 0=black, 1=white; 0.45 for muted
}

/** Latin-1-safe escape: parentheses/backslash escaped, non-latin chars dropped. */
const pdfStr = (s: string) =>
  s.replace(/[^\u0000-\u00ff]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");

function contentStream(runs: TextRun[]): string {
  const parts = runs.map((r) =>
    `BT /${r.font} ${r.size} Tf ${r.gray !== undefined ? `${r.gray} g ` : ""}${r.x} ${r.y} Td (${pdfStr(r.text)}) Tj ET`,
  );
  return parts.join("\n");
}

/** Layout the certificate of participation onto one A4 page. */
function layout(c: Certificate): TextRun[] {
  const cx = PAGE_W / 2;
  const revoked = c.revokedAt !== null;
  const runs: TextRun[] = [
    { text: "MAITERYA", x: cx - 60, y: PAGE_H - 120, size: 30, font: "F2" },
    { text: "Certificate of Participation", x: cx - 155, y: PAGE_H - 160, size: 17, font: "F2" },
    { text: "This certifies that", x: cx - 52, y: PAGE_H - 210, size: 11, font: "F1", gray: 0.45 },
    { text: c.userName, x: cx - 90, y: PAGE_H - 245, size: 22, font: "F2" },
    { text: `participated in ${c.activityType.replace(/_/g, " ")} on`, x: cx - 130, y: PAGE_H - 280, size: 11, font: "F1" },
    { text: `${new Date(c.activityDate).toLocaleDateString("en-IN")} (${c.hours} volunteer hours)`, x: cx - 130, y: PAGE_H - 295, size: 11, font: "F1" },
    { text: `Project: ${c.projectId}`, x: cx - 60, y: PAGE_H - 320, size: 11, font: "F1" },
    { text: `Certificate ID: ${c.id}`, x: cx - 90, y: 140, size: 12, font: "F2" },
    { text: `Issued ${new Date(c.issuedAt).toLocaleDateString("en-IN")} by ${c.issuedByName}`, x: cx - 130, y: 118, size: 10, font: "F1", gray: 0.45 },
    { text: `Verify at /verify/${c.id}`, x: cx - 60, y: 104, size: 10, font: "F1", gray: 0.45 },
  ];
  if (revoked) {
    runs.push({ text: "REVOKED", x: cx - 55, y: PAGE_H - 330, size: 16, font: "F2" });
    runs.push({
      text: `Reason: ${c.revokedReason ?? "revoked by issuer"}`,
      x: cx - 90, y: PAGE_H - 350, size: 10, font: "F1",
    });
  }
  return runs;
}

/** Assemble the full PDF file bytes for one certificate. */
export function certificatePdf(c: Certificate): Buffer {
  const content = contentStream(layout(c));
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
