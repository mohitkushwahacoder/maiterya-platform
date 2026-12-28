import { describe, it, expect } from "vitest";
import { stripImageMetadata } from "./sanitize";

/* Hand-crafted minimal containers (structural, not decodable images): the
   strippers walk structure, so they exercise segment/chunk surgery exactly. */

function jpegWithMetadata(): Buffer {
  const parts: Buffer[] = [];
  parts.push(Buffer.from([0xff, 0xd8])); // SOI
  // APP0 "JFIF" — kept (format identification, no privacy data)
  parts.push(Buffer.from([0xff, 0xe0, 0x00, 0x10]));
  parts.push(Buffer.from("JFIF\0", "latin1"));
  parts.push(Buffer.from([0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]));
  // APP1 "Exif" with a TIFF header — must be stripped
  // (JPEG length values count the 2 length bytes themselves: 18-byte payload → length 20)
  parts.push(Buffer.from([0xff, 0xe1, 0x00, 0x14]));
  parts.push(Buffer.from("Exif\0\0", "latin1"));
  parts.push(Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x90, 0x01, 0x07, 0x00]));
  // COM "note: GPS" — must be stripped (9-byte payload → length 11)
  parts.push(Buffer.from([0xff, 0xfe, 0x00, 0x0b]));
  parts.push(Buffer.from("note: GPS", "latin1"));
  // DQT (kept)
  parts.push(Buffer.from([0xff, 0xdb, 0x00, 0x45]));
  parts.push(Buffer.alloc(67, 0x11));
  // SOF0 (kept) — 14-byte payload → length 16
  parts.push(Buffer.from([0xff, 0xc0, 0x00, 0x10, 0x08, 0x00, 0x10, 0x00, 0x10, 0x01, 0x01, 0x22, 0x00, 0x02, 0x11, 0x03, 0x11, 0x01]));
  // SOS header (8-byte payload → length 10) + entropy bytes incl. a stuffed FF00 + EOI
  parts.push(Buffer.from([0xff, 0xda, 0x00, 0x0a, 0x01, 0x01, 0x00, 0x02, 0x00, 0x00, 0x3f, 0x00]));
  parts.push(Buffer.from([0x12, 0xff, 0x00, 0x34, 0x56]));
  parts.push(Buffer.from([0xff, 0xd9]));
  return Buffer.concat(parts);
}

function pngWithMetadata(): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, data, Buffer.from([0xde, 0xad, 0xbe, 0xef])]); // dummy CRC (never validated)
  };
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = chunk("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0])); // 1x1 RGBA
  const text = chunk("tEXt", Buffer.concat([Buffer.from("Comment\0", "latin1"), Buffer.from("secret location", "latin1")]));
  const exif = chunk("eXIf", Buffer.from([0x4d, 0x4d, 0x00, 0x2a]));
  const time = chunk("tIME", Buffer.alloc(7, 0x20));
  const idat = chunk("IDAT", Buffer.from([0x78, 0x9c, 0x63, 0x00, 0x01]));
  const iend = chunk("IEND", Buffer.alloc(0));
  return Buffer.concat([sig, ihdr, text, exif, time, idat, iend]);
}

function webpWithMetadata(): Buffer {
  const sub = (tag: string, data: Buffer): Buffer => {
    const head = Buffer.alloc(8);
    head.write(tag, 0, "latin1");
    head.writeUInt32LE(data.length, 4);
    // valid RIFF pads odd-length chunks to even with a zero byte
    return Buffer.concat([head, data, ...(data.length % 2 === 1 ? [Buffer.from([0x00])] : [])]);
  };
  const vp8l = sub("VP8L", Buffer.from([0x2f, 0x00, 0x00, 0x10])); // even length
  const exif = sub("EXIF", Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00])); // even length
  const xmp = sub("XMP ", Buffer.from("<x:xmpmeta/>", "latin1")); // odd length → pad byte
  const body = Buffer.concat([vp8l, exif, xmp]);
  const head = Buffer.alloc(12);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(4 + body.length, 4);
  head.write("WEBP", 8, "latin1");
  return Buffer.concat([head, body]);
}

const hasMarker = (buf: Buffer, m: number, n: number): boolean => {
  for (let i = 0; i < buf.length - 1; i++) {
    if (buf[i] === m && buf[i + 1] === n) return true;
  }
  return false;
};

/* AVIF (ISO-BMFF): ftyp + meta(Exif, hdlr) + mdat — the Exif sub-box must go. */
function avifWithMetadata(): Buffer {
  const box = (type: string, payload: Buffer): Buffer => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(payload.length + 8, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, payload]);
  };
  const ftyp = box("ftyp", Buffer.concat([
    Buffer.from("avif", "latin1"),            // major brand
    Buffer.alloc(4),                            // minor version
    Buffer.from("avif", "latin1"),            // compatible brand
  ]));
  const exifPayload = Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x90, 0x01]);
  const hdlr = box("hdlr", Buffer.concat([Buffer.alloc(4), Buffer.from("pict", "latin1"), Buffer.alloc(12), Buffer.from("maiterya", "latin1") ]));
  // meta is a FullBox: 4 version/flag bytes before children
  const metaBody = Buffer.concat([Buffer.alloc(4), box("Exif", exifPayload), hdlr]);
  const meta = box("meta", metaBody);
  const mdat = box("mdat", Buffer.from("0123456789abcdef", "latin1"));
  return Buffer.concat([ftyp, meta, mdat]);
}

/* PDF with Info-dict identity strings + an XMP metadata stream. */
function pdfWithMetadata(): Buffer {
  return Buffer.from(
    "%PDF-1.4\n" +
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n" +
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 841] >>\nendobj\n" +
    "4 0 obj\n<< /Type /Metadata /Subtype /XML /Length 74 >>\nstream\n" +
    "<?xpacket begin=\"\uFEFF\" id=\"W5M0MpCehiHzreSzNTczkc9d\"?><x:xmpmeta xmlns:x=\"adobe:ns:meta/\"/>" +
    "\nendstream\nendobj\n" +
    "5 0 obj\n<< /Title (Confidential Report) /Author (Arjun Kumar) /Producer (SomeTool 9.1) /Creator (Scanner with GPS) /Keywords (jaipur, secret) >>\nendobj\n" +
    "trailer\n<< /Size 6 /Root 1 0 R >>\n%%EOF\n",
    "latin1",
  );
}

describe("metadata stripping at ingest (docs/06 §3.5)", () => {
  it("strips EXIF/COM from JPEG while keeping the coding pipeline", () => {
    const out = stripImageMetadata("image/jpeg", jpegWithMetadata());
    expect(out.format).toBe("jpeg");
    expect(out.stripped).toBe(true);
    expect(out.removed).toContain("APP1(EXIF)");
    expect(out.removed).toContain("COM(comment)");
    expect(out.bytes[0]).toBe(0xff);
    expect(out.bytes[1]).toBe(0xd8); // SOI intact
    expect(out.bytes.toString("latin1")).toContain("JFIF"); // APP0 kept
    expect(out.bytes.toString("latin1")).not.toContain("Exif");
    expect(out.bytes.toString("latin1")).not.toContain("note: GPS");
    expect(hasMarker(out.bytes, 0xff, 0xdb)).toBe(true); // DQT kept
    expect(hasMarker(out.bytes, 0xff, 0xc0)).toBe(true); // SOF0 kept
    expect(hasMarker(out.bytes, 0xff, 0xda)).toBe(true); // SOS kept
    expect(hasMarker(out.bytes, 0xff, 0x00)).toBe(true); // stuffed entropy byte kept
    expect(hasMarker(out.bytes, 0xff, 0xd9)).toBe(true); // EOI kept
    expect(out.bytes.length).toBeLessThan(jpegWithMetadata().length);
  });

  it("strips text/EXIF/time chunks from PNG, keeps decoding chunks", () => {
    const out = stripImageMetadata("image/png", pngWithMetadata());
    expect(out.format).toBe("png");
    expect(out.stripped).toBe(true);
    expect(out.removed).toEqual(expect.arrayContaining(["tEXt", "eXIf", "tIME"]));
    expect(out.bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
    expect(out.bytes.toString("latin1")).toContain("IHDR");
    expect(out.bytes.toString("latin1")).toContain("IDAT");
    expect(out.bytes.toString("latin1")).toContain("IEND");
    expect(out.bytes.toString("latin1")).not.toContain("secret location");
    expect(out.bytes.toString("latin1")).not.toContain("eXIf");
  });

  it("strips EXIF/XMP subchunks from WebP and rebuilds the RIFF header", () => {
    const out = stripImageMetadata("image/webp", webpWithMetadata());
    expect(out.format).toBe("webp");
    expect(out.stripped).toBe(true);
    expect(out.removed).toEqual(expect.arrayContaining(["EXIF", "XMP"]));
    expect(out.bytes.toString("latin1", 0, 4)).toBe("RIFF");
    expect(out.bytes.toString("latin1", 8, 12)).toBe("WEBP");
    expect(out.bytes.readUInt32LE(4)).toBe(out.bytes.length - 8); // RIFF size = "WEBP" + VP8L subchunk
    expect(out.bytes.toString("latin1")).toContain("VP8L");
    expect(out.bytes.toString("latin1")).not.toContain("EXIF");
    expect(out.bytes.toString("latin1")).not.toContain("XMP");
    expect(out.bytes.length).toBe(8 + 4 + 8 + 4); // RIFF header + "WEBP" + VP8L chunk
  });

  it("is idempotent — a sanitized file is returned unchanged on a second pass", () => {
    const once = stripImageMetadata("image/jpeg", jpegWithMetadata());
    const twice = stripImageMetadata("image/jpeg", once.bytes);
    expect(twice.stripped).toBe(false);
    expect(twice.bytes.equals(once.bytes)).toBe(true);
  });

  it("fails safe on unparseable images and unsupported types", () => {
    const junk = Buffer.from([0x01, 0x02, 0x03]);
    const jpegJunk = stripImageMetadata("image/jpeg", junk);
    expect(jpegJunk.stripped).toBe(false);
    expect(jpegJunk.bytes.equals(junk)).toBe(true);

    // %PDF header but no metadata found → unchanged, format identified
    const pdf = Buffer.from("%PDF-1.7 rest of a document");
    const pdfOut = stripImageMetadata("application/pdf", pdf);
    expect(pdfOut.format).toBe("pdf");
    expect(pdfOut.stripped).toBe(false);
    expect(pdfOut.bytes.equals(pdf)).toBe(true);

    // ftyp box with an impossible size → fail-safe passthrough
    const avif = Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70]);
    const avifOut = stripImageMetadata("image/avif", avif);
    expect(avifOut.format).toBe("avif");
    expect(avifOut.stripped).toBe(false);
    expect(avifOut.bytes.equals(avif)).toBe(true);

    const empty = stripImageMetadata("image/png", Buffer.alloc(0));
    expect(empty.format).toBe("passthrough");

    const truncated = stripImageMetadata("image/png", Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from([0, 0, 0, 13]), Buffer.from("IHDR"), Buffer.alloc(13, 0x7f), // no crc, no more chunks
    ]));
    expect(truncated.stripped).toBe(false);
    expect(truncated.bytes.subarray(0, 8).toString("latin1")).toContain("PNG");
  });
});

describe("AVIF (ISO-BMFF) metadata stripping (R4 hardening)", () => {
  it("drops the Exif sub-box inside meta, recomputes box sizes, keeps image data", () => {
    const src = avifWithMetadata();
    const out = stripImageMetadata("image/avif", src);
    expect(out.format).toBe("avif");
    expect(out.stripped).toBe(true);
    expect(out.removed).toContain("Exif");
    const latin = out.bytes.toString("latin1");
    // ftyp + meta + mdat all survive
    expect(latin.slice(4, 8)).toBe("ftyp");
    expect(latin).toContain("meta");
    expect(latin).toContain("mdat");
    expect(latin).toContain("hdlr");
    // the TIFF/Exif payload bytes are gone
    expect(out.bytes.toString("latin1")).not.toContain("Exif");
    expect(out.bytes.length).toBeLessThan(src.length);
    // walk the rebuilt boxes: sizes must be consistent end-to-end
    let pos = 0;
    const types: string[] = [];
    while (pos + 8 <= out.bytes.length) {
      const size = out.bytes.readUInt32BE(pos);
      types.push(out.bytes.toString("latin1", pos + 4, pos + 8));
      pos += size;
    }
    expect(pos).toBe(out.bytes.length); // exact cover, no gaps
    expect(types).toEqual(["ftyp", "meta", "mdat"]);
  });

  it("passes AVIF-like junk through untouched", () => {
    const cases = [
      Buffer.from([0x00, 0x00, 0x00, 0x01, 0x66, 0x74, 0x79, 0x70]),                 // size 1 (largesize convention) → give up
      Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]), Buffer.alloc(10)]), // truncated mid-box
      Buffer.from([0x00, 0x00, 0x00, 0x00, 0x66, 0x74, 0x79, 0x70, 0x01, 0x02]),     // size 0 then trailing junk
    ];
    for (const junk of cases) {
      const out = stripImageMetadata("image/avif", junk);
      expect(out.stripped).toBe(false);
      expect(out.bytes.equals(junk)).toBe(true);
    }
  });
});

describe("PDF metadata stripping (R4 hardening, byte-preserving)", () => {
  it("blanks identity strings and the XMP stream without moving any byte", () => {
    const src = pdfWithMetadata();
    const out = stripImageMetadata("application/pdf", src);
    expect(out.format).toBe("pdf");
    expect(out.stripped).toBe(true);
    expect(out.bytes.length).toBe(src.length); // byte-preserving: xref stays valid
    const latin = out.bytes.toString("latin1");
    expect(latin).not.toContain("Arjun Kumar");
    expect(latin).not.toContain("Confidential Report");
    expect(latin).not.toContain("jaipur, secret");
    expect(latin).not.toContain("x:xmpmeta");
    expect(latin).not.toContain("SomeTool 9.1");
    // structure words survive
    expect(latin).toContain("%PDF-1.4");
    expect(latin).toContain("/Catalog");
    expect(latin).toContain("endobj");
    // the keys themselves survive (the dict stays parseable), values blanked to spaces
    expect(latin).toContain("/Author");
    expect(latin).toMatch(/\/Author \( *\)/); // blanked value, same byte width
  });

  it("preserves escaped parens inside literals while blanking (tokenisation stays intact)", () => {
    const src = Buffer.from(
      "%PDF-1.4\n1 0 obj\n<< /Title (Deep \\(parenthesised\\) title) /Author (X) >>\nendobj\ntrailer\n%%EOF\n",
      "latin1",
    );
    const out = stripImageMetadata("application/pdf", src);
    expect(out.bytes.length).toBe(src.length);
    const latin = out.bytes.toString("latin1");
    expect(latin).not.toContain("Deep");
    expect(latin).toContain("\\("); // escape pair kept, so parens stay balanced
    expect(latin).toContain("\\)");
  });

  it("is byte-stable on a second pass", () => {
    const once = stripImageMetadata("application/pdf", pdfWithMetadata());
    const twice = stripImageMetadata("application/pdf", once.bytes);
    expect(twice.bytes.equals(once.bytes)).toBe(true);
  });

  it("leaves PDFs without metadata untouched", () => {
    const src = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n%%EOF\n", "latin1");
    const out = stripImageMetadata("application/pdf", src);
    expect(out.stripped).toBe(false);
    expect(out.bytes.equals(src)).toBe(true);
  });
});

describe("upload fuzzing (R4 hardening: adversarial buffers never crash or hang)", () => {
  // deterministic PRNG so a failure is reproducible
  const rng = (seed: number) => () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  it("random buffers through every accepted mime never throw and never grow", () => {
    const rand = rng(20261228);
    const mimes = ["image/jpeg", "image/png", "image/webp", "image/avif", "application/pdf"];
    for (let i = 0; i < 300; i++) {
      const len = 1 + Math.floor(rand() * 512);
      const bytes = Buffer.alloc(len);
      for (let j = 0; j < len; j++) bytes[j] = Math.floor(rand() * 256);
      // sprinkle recognisable magics so some inputs look structured
      if (rand() < 0.3) bytes.write("\xff\xd8\xff", 0, "latin1");
      if (rand() < 0.3) bytes.write("\x89PNG", 0, "latin1");
      if (rand() < 0.3) bytes.write("RIFF", 0, "latin1");
      if (rand() < 0.3) bytes.write("%PDF-", 0, "latin1");
      if (rand() < 0.3) bytes.write("\x00\x00\x00\x18ftyp", 0, "latin1");
      for (const mime of mimes) {
        let out;
        try {
          out = stripImageMetadata(mime, bytes);
        } catch (err) {
          throw new Error(`threw on ${mime}: ${(err as Error).message}`);
        }
        if (out.bytes.length > bytes.length) throw new Error(`grew on ${mime}`);
        expect(out.bytes.length).toBeGreaterThan(0);
      }
    }
  });

  it("pathological lengths and size fields fail safe", () => {
    const huge = Buffer.alloc(8);
    huge.writeUInt32BE(0xfffffff0, 0); // absurd box/segment size
    huge.write("ftyp", 4, "latin1");
    const avifOut = stripImageMetadata("image/avif", Buffer.concat([huge, Buffer.alloc(16)]));
    expect(avifOut.stripped).toBe(false);
    expect(avifOut.bytes.length).toBe(24);

    const jpegBadLen = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x02]); // segLen 2 < 2
    expect(stripImageMetadata("image/jpeg", jpegBadLen).stripped).toBe(false);

    const pdfUnterminated = Buffer.from("%PDF-1.4 /Author (unterminated…", "latin1");
    const out = stripImageMetadata("application/pdf", pdfUnterminated);
    expect(out.bytes.equals(pdfUnterminated)).toBe(true); // literal never closed → untouched
  });
});
