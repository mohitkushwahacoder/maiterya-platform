import { describe, it, expect, afterEach } from "vitest";
import {
  eicarStubScanner, noScanner, clamavScanner, configuredScanner, scanForMalware,
  EICAR_SIGNATURE,
} from "./scan";

describe("malware-scan hook (docs/06 §3.5)", () => {
  const original = process.env.MALWARE_SCANNER;
  afterEach(() => {
    if (original === undefined) delete process.env.MALWARE_SCANNER;
    else process.env.MALWARE_SCANNER = original;
  });

  it("the stub engine flags the EICAR test file and passes clean buffers", () => {
    const infected = eicarStubScanner.scan(Buffer.from(EICAR_SIGNATURE, "latin1"), "test.txt");
    expect(infected.clean).toBe(false);
    expect(infected.engine).toBe("eicar-stub");
    expect(infected.signature).toBe("EICAR-Test-File");

    const clean = eicarStubScanner.scan(Buffer.from("%PDF-1.7 ordinary document"), "report.pdf");
    expect(clean.clean).toBe(true);
    expect(clean.engine).toBe("eicar-stub");

    // EICAR with a leading BOM/prefix still matches (embedded, not just whole-file)
    const padded = eicarStubScanner.scan(Buffer.from(`header\n${EICAR_SIGNATURE}\n`, "latin1"), "e.txt");
    expect(padded.clean).toBe(false);
  });

  it("the none(dev) driver accepts everything and names itself in the verdict", () => {
    const verdict = noScanner.scan(Buffer.from(EICAR_SIGNATURE, "latin1"), "test.txt");
    expect(verdict.clean).toBe(true);
    expect(verdict.engine).toBe("none(dev)");
  });

  it("configuredScanner resolves drivers from MALWARE_SCANNER", () => {
    expect(configuredScanner().engine).toBe("eicar-stub");
    process.env.MALWARE_SCANNER = "clamav";
    expect(configuredScanner().engine).toBe("clamav");
    process.env.MALWARE_SCANNER = "none";
    expect(configuredScanner().engine).toBe("none(dev)");
    delete process.env.MALWARE_SCANNER;
    expect(scanForMalware(Buffer.alloc(4), "x.bin").engine).toBe("eicar-stub");
  });

  it("the clamav driver falls back to the stub when clamscan is unavailable", () => {
    // no clamscan binary in this environment: the driver must fail closed to
    // the stub engine rather than throwing or silently approving. (If a real
    // engine is present — e.g. a future CI image with clamav — accept its
    // verdict instead of the fallback.)
    const verdict = clamavScanner.scan(Buffer.from("clean bytes"), "a.jpg");
    expect(verdict.clean).toBe(true);
    expect(verdict.engine.startsWith("clamav") || verdict.engine === "eicar-stub(clamav-unavailable)").toBe(true);

    const dirty = clamavScanner.scan(Buffer.from(EICAR_SIGNATURE, "latin1"), "a.jpg");
    expect(dirty.clean).toBe(false); // EICAR is caught by a real engine AND by the fallback stub
  });

  it("rejects PDF active content (JavaScript, OpenAction, Launch) as unclean", () => {
    const jsPdf = Buffer.from(
      "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R /OpenAction 4 0 R /JavaScript << /S /JavaScript /JS (app.alert(1)) >> >>\nendobj\ntrailer\n%%EOF\n",
      "latin1",
    );
    const verdict = scanForMalware(jsPdf, "evil.pdf");
    expect(verdict.clean).toBe(false);
    expect(verdict.signature).toMatch(/^PDF-Active-Content\(\/(JavaScript|OpenAction|Launch|RichMedia)\)$/);

    const launchPdf = Buffer.from("%PDF-1.4\n<< /Type /Catalog /Launch << /F (cmd.exe) >> >>\ntrailer\n%%EOF", "latin1");
    expect(scanForMalware(launchPdf, "launch.pdf").clean).toBe(false);

    // a plain inert PDF stays clean
    expect(scanForMalware(Buffer.from("%PDF-1.7 plain inert bytes", "latin1"), "ok.pdf").clean).toBe(true);

    // non-PDF bytes containing those words are not PDFs — not flagged by this rule
    expect(scanForMalware(Buffer.from("a /JavaScript b", "latin1"), "note.txt").clean).toBe(true);
  });
});
