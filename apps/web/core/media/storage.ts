import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { st } from "@db/client";

/* ── Media storage driver seam (R4: "object storage for media", docs/06 §3.5)
   Private evidence BLOBs no longer have to live inside SQLite (ADR-003
   interim was a stopgap). Drivers, selected by MEDIA_STORAGE_DRIVER:

     sqlite (default) — bytes stay in the evidence_files.data column,
                        exactly the pre-R4 behaviour (backward compatible);
     fs               — content-addressed files under MAITERYA_MEDIA_DIR
                        (default data/media), sharded by first hex pair;
                        the DB stores only a reference row (media_objects).

   The `fs` driver is the object-storage seam: a mounted S3-compatible
   bucket, NAS or PVC lands at the same interface. A real S3 driver is
   attached at this seam in production; nothing in the app layer changes. ── */

export type StorageDriver = "sqlite" | "fs";

export function configuredDriver(): StorageDriver {
  const raw = (process.env.MEDIA_STORAGE_DRIVER ?? "sqlite").trim().toLowerCase();
  return raw === "fs" ? "fs" : "sqlite";
}

function mediaDir(): string {
  const raw = (process.env.MAITERYA_MEDIA_DIR ?? "data/media").trim();
  return resolve(raw);
}

const nowIso = () => new Date().toISOString();

export interface StoredMedia {
  driver: StorageDriver;
  /** content address when driver='fs'; null when bytes go to the DB column */
  key: string | null;
  size: number;
}

/**
 * Persist media bytes for an evidence id. SQLite driver: returns
 * { driver: "sqlite" } and the caller writes bytes into evidence_files.data.
 * fs driver: writes the content-addressed file, records the reference row.
 */
export function saveMedia(id: string, bytes: Buffer): StoredMedia {
  const driver = configuredDriver();
  if (driver === "sqlite") return { driver, key: null, size: bytes.length };

  const key = createHash("sha256").update(bytes).digest("hex");
  const dir = join(mediaDir(), key.slice(0, 2));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, key), bytes);
  st(
    `INSERT INTO media_objects (id, driver, key, size, created_at) VALUES (?, 'fs', ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET driver = 'fs', key = excluded.key, size = excluded.size`,
  ).run(id, key, bytes.length, nowIso());
  return { driver, key, size: bytes.length };
}

/**
 * Read back bytes recorded through the fs driver. Returns null when the
 * media id is DB-resident (caller falls back to evidence_files.data) or when
 * the backing file is missing — the caller decides how to surface that.
 */
export function readMediaBytes(id: string): Buffer | null {
  const row = st(`SELECT driver, key FROM media_objects WHERE id = ?`).get(id) as { driver: string; key: string } | undefined;
  if (!row || row.driver !== "fs") return null;
  try {
    return readFileSync(join(mediaDir(), row.key.slice(0, 2), row.key));
  } catch {
    return null;
  }
}

/** Housekeeping probe for the fs driver (used by health checks/tests). */
export function storageHealth(): { driver: StorageDriver; writable: boolean } {
  const driver = configuredDriver();
  if (driver !== "fs") return { driver, writable: true };
  try {
    const probeId = `probe-${randomUUID()}`;
    mkdirSync(mediaDir(), { recursive: true });
    writeFileSync(join(mediaDir(), ".probe"), Buffer.from(probeId));
    return { driver, writable: true };
  } catch {
    return { driver, writable: false };
  }
}
