import type { DonationRecord, ReceiptRecord } from "./finance";

/* ── Donation receipt PDF (docs/15 §3: receipt + PDF issuance; docs/15 §10:
   bilingual fields where needed) ──
   Same minimal in-process PDF writer as certificates (docs/12 §4 keeps PDF
   generation in-process): one A4 page, Helvetica text, valid PDF 1.4 bytes. ── */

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

/** Indian-system number to words for the receipt amount line (₹ paise → words). */
export function rupeesInWords(amountPaise: number): string {
  const rupees = Math.floor(amountPaise / 100);
  const paise = amountPaise % 100;
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const twoDigits = (n: number): string =>
    n < 20 ? ones[n]! : n < 100 ? `${tens[Math.floor(n / 10)]!}${n % 10 ? " " + ones[n % 10] : ""}` : "";

  const threeDigits = (n: number): string => {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    return `${h ? ones[h] + " Hundred" : ""}${h && rest ? " " : ""}${rest ? twoDigits(rest) : ""}`.trim();
  };

  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const remainder = rupees % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${threeDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${threeDigits(thousand)} Thousand`);
  if (remainder) parts.push(threeDigits(remainder));

  const words = parts.join(" ") || "Zero";
  const paiseWords = paise ? ` and ${twoDigits(paise)} Paise` : "";
  return `Rupees ${words}${paiseWords} Only`;
}

function layout(receipt: ReceiptRecord, donation: DonationRecord): TextRun[] {
  const cx = PAGE_W / 2;
  const amountInr = `INR ${(receipt.amountPaise / 100).toLocaleString("en-IN")}`;
  const runs: TextRun[] = [
    { text: "MAITERYA", x: cx - 60, y: PAGE_H - 120, size: 30, font: "F2" },
    { text: "Donation Receipt", x: cx - 100, y: PAGE_H - 160, size: 17, font: "F2" },
    { text: "Received with thanks from", x: cx - 105, y: PAGE_H - 210, size: 11, font: "F1", gray: 0.45 },
    { text: donation.donorName, x: cx - 90, y: PAGE_H - 245, size: 22, font: "F2" },
    { text: `${amountInr} (${rupeesInWords(receipt.amountPaise)})`, x: cx - 130, y: PAGE_H - 280, size: 11, font: "F1" },
    { text: `Purpose: ${donation.purpose === "general" ? "General fund — climate action and child rights work" : `Project fund (${donation.projectId})`}`,
      x: cx - 130, y: PAGE_H - 305, size: 11, font: "F1" },
    { text: `Received on ${new Date(donation.receivedAt).toLocaleDateString("en-IN")} by online payment`,
      x: cx - 130, y: PAGE_H - 320, size: 11, font: "F1" },
    { text: `Receipt No: ${receipt.id}`, x: cx - 100, y: 150, size: 12, font: "F2" },
    { text: `Issued ${new Date(receipt.issuedAt).toLocaleDateString("en-IN")}`, x: cx - 80, y: 128, size: 10, font: "F1", gray: 0.45 },
  ];
  // 80G sentence appears ONLY with verified registration (docs/15 §2 rule 2)
  if (receipt.wording80g && !receipt.voidedAt) {
    const lines = wrap(receipt.wording80g, 92);
    lines.forEach((line, i) => {
      runs.push({ text: line, x: cx - 130, y: 190 - i * 13, size: 9.5, font: "F1", gray: 0.45 });
    });
  }
  if (receipt.voidedAt) {
    runs.push({ text: "VOID — REFUNDED", x: cx - 90, y: PAGE_H - 360, size: 16, font: "F2" });
    if (receipt.voidReason) {
      runs.push({ text: receipt.voidReason.slice(0, 80), x: cx - 130, y: PAGE_H - 378, size: 10, font: "F1" });
    }
  }
  return runs;
}

/** Greedy word wrap at ~maxChars; Hindi/Latin alike — latin1-safe later. */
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

function contentStream(runs: TextRun[]): string {
  return runs.map((r) =>
    `BT /${r.font} ${r.size} Tf ${r.gray !== undefined ? `${r.gray} g ` : ""}${r.x} ${r.y} Td (${pdfStr(r.text)}) Tj ET`,
  ).join("\n");
}

/** Assemble the full PDF file bytes for one donation receipt. */
export function receiptPdf(receipt: ReceiptRecord, donation: DonationRecord): Buffer {
  const content = contentStream(layout(receipt, donation));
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
