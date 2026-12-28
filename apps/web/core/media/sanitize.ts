/* ── Metadata stripping at ingest (docs/06 §3.5: "EXIF stripped at ingest") ──
   Pure-TS structural strippers for every container format the evidence upload
   route accepts (JPEG/PNG/WebP/AVIF/PDF — R4 hardening pass). Parsing
   failures are fail-safe: the original bytes are stored unchanged and the
   audit trail records that stripping was not applied, so an unparseable file
   is never silently rewritten or dropped. ── */

export interface SanitizeResult {
  bytes: Buffer;
  /** true when the structure parsed and at least one metadata segment was removed */
  stripped: boolean;
  /** human-readable labels of what was removed (audit trail) */
  removed: string[];
  /** format the stripper ran for, or "passthrough" */
  format: "jpeg" | "png" | "webp" | "avif" | "pdf" | "passthrough";
}

const passthrough = (bytes: Buffer, format: SanitizeResult["format"] = "passthrough"): SanitizeResult => ({
  bytes, stripped: false, removed: [], format,
});

/* JPEG ───────────────────────────────────────────────────────────────────
   Walk SOI → segments → SOS(entropy) → EOI. Kept: APP0 "JFIF"/"JFXX",
   DQT, DHT, DRI, SOF*, DAC, RSTn, SOS+entropy, EOI. Dropped: every other
   APPn (EXIF, XMP, ICC, FlashPix…), COM comments, bytes after EOI. */

const JPEG_KEEP_APP0 = new Set(["JFIF", "JFXX"]);

function stripJpeg(bytes: Buffer): SanitizeResult {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return passthrough(bytes, "jpeg");
  const parts: Buffer[] = [bytes.subarray(0, 2)]; // SOI
  const removed: string[] = [];
  let pos = 2;
  let sawEntropy = false;
  let guard = 0;
  while (pos < bytes.length) {
    if (++guard > 5_000_000) return passthrough(bytes, "jpeg"); // pathological loop guard
    if (bytes[pos] !== 0xff) return passthrough(bytes, "jpeg"); // desynced → keep original
    const marker = bytes[pos + 1];
    if (marker === undefined) return passthrough(bytes, "jpeg");
    if (marker === 0xd9) { // EOI: normal end
      parts.push(bytes.subarray(pos, pos + 2));
      if (pos + 2 < bytes.length) removed.push(`trailing-bytes(${bytes.length - pos - 2})`);
      return { bytes: Buffer.concat(parts), stripped: removed.length > 0, removed, format: "jpeg" };
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { // TEM / RSTn: standalone
      parts.push(bytes.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    if (pos + 4 > bytes.length) return passthrough(bytes, "jpeg"); // no room for a length → desynced junk
    const segLen = bytes.readUInt16BE(pos + 2);
    const segEnd = pos + 2 + segLen;
    if (segLen < 2 || segEnd > bytes.length) return passthrough(bytes, "jpeg");
    if (marker === 0xe0 && JPEG_KEEP_APP0.has(bytes.toString("latin1", pos + 4, pos + 8))) {
      parts.push(bytes.subarray(pos, segEnd));
    } else if (marker >= 0xe0 && marker <= 0xef) {
      const tag = bytes.toString("latin1", pos + 4, Math.min(pos + 12, segEnd)).replace(/[^\x20-\x7e]/g, "");
      removed.push(marker === 0xe1 && tag.startsWith("Exif")
        ? "APP1(EXIF)"
        : marker === 0xe1 ? "APP1" : marker === 0xe2 ? "APP2(ICC)" : `APP${marker - 0xe0}`);
    } else if (marker === 0xfe) {
      removed.push("COM(comment)");
    } else {
      parts.push(bytes.subarray(pos, segEnd)); // DQT/DHT/SOF/DRI/DAC tables + headers
    }
    pos = segEnd;
    if (marker === 0xda) { // SOS: copy scan header, then raw entropy data
      sawEntropy = true;
      let p = pos;
      while (p < bytes.length - 1) {
        if (bytes[p] !== 0xff) { p++; continue; }
        const next = bytes[p + 1];
        if (next !== undefined && (next === 0x00 || (next >= 0xd0 && next <= 0xd7))) { p += 2; continue; } // stuffed / RST
        break; // a real marker (EOI, next SOS/DHT for progressive, …)
      }
      parts.push(bytes.subarray(pos, p));
      pos = p;
    }
  }
  // no EOI found — malformed; only trust the rewrite when entropy data existed
  return sawEntropy ? { bytes: Buffer.concat(parts), stripped: removed.length > 0, removed, format: "jpeg" }
    : passthrough(bytes, "jpeg");
}

/* PNG ───────────────────────────────────────────────────────────────────
   Keep the decoding-critical chunks (plus colour ones that change pixels if
   dropped); strip text/EXIF/time/physical + any private ancillary chunk. */

const PNG_KEEP = new Set([
  "IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "hIST",
]);

function stripPng(bytes: Buffer): SanitizeResult {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length < 12 || !bytes.subarray(0, 8).equals(sig)) return passthrough(bytes, "png");
  const parts: Buffer[] = [sig];
  const removed: string[] = [];
  let pos = 8;
  let ended = false;
  while (pos + 8 <= bytes.length && !ended) {
    const len = bytes.readUInt32BE(pos);
    const type = bytes.toString("latin1", pos + 4, pos + 8);
    const end = pos + 12 + len; // len + type + data + crc
    if (len > bytes.length || end > bytes.length) return passthrough(bytes, "png");
    if (!/^[A-Za-z]{4}$/.test(type)) return passthrough(bytes, "png");
    if (PNG_KEEP.has(type)) {
      parts.push(bytes.subarray(pos, end));
    } else {
      removed.push(type);
    }
    pos = end;
    if (type === "IEND") ended = true;
  }
  if (!ended) return passthrough(bytes, "png");
  return { bytes: Buffer.concat(parts), stripped: removed.length > 0, removed, format: "png" };
}

/* WebP (RIFF) ─────────────────────────────────────────────────────────────
   Drop EXIF / XMP / ICCP subchunks; recompute the RIFF container size. */

const WEBP_KEEP = new Set(["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF"]);

function stripWebp(bytes: Buffer): SanitizeResult {
  if (bytes.length < 12 || bytes.toString("latin1", 0, 4) !== "RIFF"
    || bytes.toString("latin1", 8, 12) !== "WEBP") return passthrough(bytes, "webp");
  const parts: Buffer[] = [bytes.subarray(8, 12)]; // "WEBP"
  const removed: string[] = [];
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const tag = bytes.toString("latin1", pos, pos + 4);
    const len = bytes.readUInt32LE(pos + 4);
    const dataStart = pos + 8;
    const padded = len + (len % 2);
    const end = dataStart + padded;
    if (end > bytes.length) return passthrough(bytes, "webp");
    if (WEBP_KEEP.has(tag)) {
      parts.push(bytes.subarray(pos, dataStart + len));
      if (len % 2 === 1 && dataStart + len < bytes.length) parts.push(Buffer.from([0])); // pad byte
    } else {
      removed.push(tag.trim());
    }
    pos = end;
  }
  if (pos !== bytes.length) return passthrough(bytes, "webp"); // trailing junk
  const body = Buffer.concat(parts); // starts with "WEBP" + kept subchunks
  const head = Buffer.alloc(8);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(body.length, 4); // RIFF size = bytes after the 8-byte header
  return { bytes: Buffer.concat([head, body]), stripped: removed.length > 0, removed, format: "webp" };
}

/* AVIF (ISO-BMFF) ──────────────────────────────────────────────────────────
   Top-level box walk; inside the `meta` box (a FullBox: 4 version/flag bytes
   before children) drop the `Exif`/`iptc` sub-boxes that carry camera and
   location data. Everything else (ftyp, image data, colour) is kept; box
   sizes are recomputed on rebuild. Fail-safe passthrough on any desync. */

const AVIF_META_DROP = new Set(["Exif", "iptc", "Exif2"]);

function stripAvif(bytes: Buffer): SanitizeResult {
  if (bytes.length < 12 || bytes.toString("latin1", 4, 8) !== "ftyp") return passthrough(bytes, "avif");
  const removed: string[] = [];

  // returns [rebuilt sub-buffer, removedLabels] for the box at pos, or null on parse failure
  const rebuildMeta = (metaStart: number, metaEnd: number): Buffer | null => {
    // FullBox: skip 4 bytes of version/flags before child boxes
    let pos = metaStart + 4;
    const parts: Buffer[] = [];
    while (pos + 8 <= metaEnd) {
      const size = bytes.readUInt32BE(pos);
      const type = bytes.toString("latin1", pos + 4, pos + 8);
      if (size < 8 || pos + size > metaEnd) return null; // desync
      if (AVIF_META_DROP.has(type)) {
        removed.push(type);
      } else {
        // recurse into `iprp` never needed for metadata; copy child verbatim
        parts.push(bytes.subarray(pos, pos + size));
      }
      pos += size;
    }
    if (pos !== metaEnd) return null;
    const body = Buffer.concat(parts);
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length + 8, 0);
    head.write("meta", 4, "latin1");
    return Buffer.concat([head, body]);
  };

  const parts: Buffer[] = [];
  let pos = 0;
  while (pos + 8 <= bytes.length) {
    const size = bytes.readUInt32BE(pos);
    const type = bytes.toString("latin1", pos + 4, pos + 8);
    const end = size === 0 ? bytes.length : pos + size;
    if (size === 1 || end > bytes.length || end < pos + 8) return passthrough(bytes, "avif"); // largesize/oversize → give up safely
    if (type === "meta") {
      const rebuilt = rebuildMeta(pos + 8, end);
      if (!rebuilt) return passthrough(bytes, "avif");
      parts.push(rebuilt);
    } else {
      parts.push(bytes.subarray(pos, end));
    }
    pos = end;
  }
  if (pos !== bytes.length) return passthrough(bytes, "avif"); // trailing junk → keep original
  return { bytes: Buffer.concat(parts), stripped: removed.length > 0, removed, format: "avif" };
}

/* PDF ────────────────────────────────────────────────────────────────────
   Byte-preserving metadata surgery so xref offsets never move:
   1. XMP streams (`/Metadata` objects, containing `x:xmpmeta`/`<?xpacket`)
      have their stream content blanked with spaces, same byte length;
   2. Info-dict string values for the identity keys are blanked inside their
      parentheses, preserving backslash escapes so tokenization stays intact.
   Nothing is deleted and nothing grows — a malformed PDF just passes through. */

const PDF_INFO_KEYS = [
  "/Title", "/Author", "/Subject", "/Keywords", "/Creator", "/Producer",
  "/CreationDate", "/ModDate", "/CompanyName", "/PhoneNumber", "/EmailAddress",
];

function blankPdfLiteral(src: Buffer, from: number, to: number, out: Buffer): void {
  // blank bytes inside the parentheses, keeping `\X` escape pairs intact
  let i = from;
  while (i < to) {
    const b = src[i]!;
    if (b === 0x5c /* \ */ && i + 1 < to) {
      out[i] = b;
      out[i + 1] = src[i + 1]!;
      i += 2;
    } else {
      out[i] = 0x20; // space
      i += 1;
    }
  }
}

function stripPdf(bytes: Buffer): SanitizeResult {
  if (bytes.length < 8 || bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return passthrough(bytes, "pdf");
  const latin = bytes.toString("latin1");
  const out = Buffer.from(bytes); // same length; mutate copy
  const removed: string[] = [];

  // 1. blank XMP metadata stream contents (between `stream\n` and `endstream`)
  let idx = 0;
  while (true) {
    const streamAt = latin.indexOf("stream", idx);
    if (streamAt === -1) break;
    const endAt = latin.indexOf("endstream", streamAt + 6);
    if (endAt === -1) break;
    let contentStart = streamAt + 6;
    if (latin[contentStart] === "\r") contentStart += 1;
    if (latin[contentStart] === "\n") contentStart += 1;
    const content = latin.slice(contentStart, endAt);
    if (content.includes("x:xmpmeta") || content.includes("<?xpacket")) {
      // blank everything up to (but not including) the trailing newline before endstream
      let contentEnd = endAt;
      if (latin[contentEnd - 1] === "\n") contentEnd -= 1;
      if (latin[contentEnd - 1] === "\r") contentEnd -= 1;
      for (let i = contentStart; i < contentEnd; i++) out[i] = 0x20;
      removed.push("XMP-metadata-stream");
    }
    idx = endAt + 9;
    if (idx >= latin.length) break;
  }

  // 2. blank Info-dict identity strings: /Key (literal)
  for (const key of PDF_INFO_KEYS) {
    let search = 0;
    while (true) {
      const keyAt = latin.indexOf(key + " (", search);
      if (keyAt === -1) break;
      // find the string end honouring escapes
      const open = keyAt + key.length + 1; // position of '('
      let depth = 0;
      let i = open;
      let closed = -1;
      while (i < latin.length) {
        const c = latin[i]!;
        if (c === "\\") { i += 2; continue; }
        if (c === "(") depth++;
        if (c === ")") {
          depth--;
          if (depth === 0) { closed = i; break; }
        }
        i += 1;
      }
      if (closed === -1) break; // unterminated literal → leave untouched
      blankPdfLiteral(bytes, open + 1, closed, out);
      removed.push(`${key.slice(1)}(info)`);
      search = closed + 1;
    }
  }

  if (removed.length === 0) return passthrough(bytes, "pdf");
  return { bytes: out, stripped: true, removed, format: "pdf" };
}

/** Strip EXIF/XMP/comment metadata from image containers; fail-safe passthrough. */
export function stripImageMetadata(mime: string, bytes: Buffer): SanitizeResult {
  if (bytes.length === 0) return passthrough(bytes);
  switch (mime) {
    case "image/jpeg": return stripJpeg(bytes);
    case "image/png": return stripPng(bytes);
    case "image/webp": return stripWebp(bytes);
    case "image/avif": return stripAvif(bytes);
    case "application/pdf": return stripPdf(bytes);
    default: return passthrough(bytes);
  }
}
