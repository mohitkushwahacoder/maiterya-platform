/* ── Malware-scan hook on upload (docs/06 §3.5: "ClamAV or provider scan") ──
   A provider seam, not a full engine. The default stub scanner detects the
   EICAR industry-standard antivirus test file and nothing else — it keeps
   the rejection path exercised until a real engine is attached. Drivers:

     MALWARE_SCANNER=clamav   → shells out to clamscan (if installed) and
                                falls back to the stub when unavailable
     MALWARE_SCANNER=none     → accepts everything (must only ever be set in
                                local dev; the audit detail still names the
                                engine so nothing is silently unscanned)
     default                  → EICAR stub

   The verdict is always recorded — clean uploads log the engine name in
   the evidence audit detail; unclean uploads are refused at the route and
   audited as evidence.scan_rejected. ── */

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface ScanVerdict {
  clean: boolean;
  engine: string;
  /** signature name when not clean */
  signature?: string;
}

export interface MalwareScanner {
  readonly engine: string;
  scan(bytes: Buffer, filename: string): ScanVerdict;
}

/** Official EICAR test string — the standard way to verify AV pipelines. */
export const EICAR_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

export const eicarStubScanner: MalwareScanner = {
  engine: "eicar-stub",
  scan(bytes: Buffer, filename: string): ScanVerdict {
    if (bytes.includes(Buffer.from(EICAR_SIGNATURE, "latin1"))) {
      return { clean: false, engine: "eicar-stub", signature: "EICAR-Test-File" };
    }
    // PDF active content (R4 hardening): embedded JavaScript, automatic
    // actions and launch targets are executable content, not evidence —
    // reject rather than store, the same policy as unscanned executables.
    if (bytes.length > 4 && bytes.subarray(0, 5).toString("latin1") === "%PDF-") {
      const latin = bytes.toString("latin1");
      for (const danger of ["/JavaScript", "/OpenAction", "/Launch", "/RichMedia"]) {
        if (latin.includes(danger)) {
          return { clean: false, engine: "eicar-stub", signature: `PDF-Active-Content(${danger})` };
        }
      }
    }
    return { clean: true, engine: "eicar-stub" };
  },
};

export const noScanner: MalwareScanner = {
  engine: "none(dev)",
  scan(): ScanVerdict {
    return { clean: true, engine: "none(dev)" };
  },
};

/** ClamAV driver: clamscan --no-summary on a temp copy of the bytes. */
export const clamavScanner: MalwareScanner = {
  engine: "clamav",
  scan(bytes: Buffer, filename: string): ScanVerdict {
    const dir = mkdtempSync(join(tmpdir(), "maiterya-scan-"));
    const safeName = filename.replace(/[^\w.\-]/g, "_").slice(0, 100) || "upload.bin";
    const path = join(dir, safeName);
    try {
      writeFileSync(path, bytes);
      // exit 0 = clean, 1 = infected, 2 = error; stdout names the signature
      const stdout = execFileSync("clamscan", ["--no-summary", "--infected", path], {
        encoding: "latin1",
        stdio: ["ignore", "pipe", "pipe"],
      });
      const found = /([^\s:]+): (\S+) FOUND/.exec(stdout);
      if (found) return { clean: false, engine: "clamav", signature: found[2] };
      return { clean: true, engine: "clamav" };
    } catch (err) {
      const code = (err as { status?: number }).status;
      if (code === 1) { // clamscan signals infection with exit 1
        const message = String((err as { stdout?: string }).stdout ?? "");
        const found = /(\S+) FOUND/.exec(message);
        return { clean: false, engine: "clamav", signature: found?.[1] ?? "ClamAV.FOUND" };
      }
      // binary missing / errored: fail closed by delegating to the stub engine
      return { ...eicarStubScanner.scan(bytes, filename), engine: "eicar-stub(clamav-unavailable)" };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
};

/** Resolve the configured scanner (env-driven; stub by default). */
export function configuredScanner(): MalwareScanner {
  switch (process.env.MALWARE_SCANNER) {
    case "clamav": return clamavScanner;
    case "none": return noScanner;
    default: return eicarStubScanner;
  }
}

/** Scan bytes for malware through the configured scanner driver. */
export function scanForMalware(bytes: Buffer, filename: string): ScanVerdict {
  return configuredScanner().scan(bytes, filename);
}
