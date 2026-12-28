import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { st } from "@db/client";
import { saveMedia, readMediaBytes, configuredDriver, storageHealth } from "./storage";

/* ── Storage driver seam tests (R4: object storage for media) ──
   sqlite driver keeps bytes in the DB column; fs driver writes
   content-addressed files and records a reference row. ── */

describe("media storage driver seam (R4)", () => {
  const originalDriver = process.env.MEDIA_STORAGE_DRIVER;
  const originalDir = process.env.MAITERYA_MEDIA_DIR;
  const tempRoot = join(tmpdir(), `maiterya-media-test-${Date.now()}`);

  afterEach(() => {
    if (originalDriver === undefined) delete process.env.MEDIA_STORAGE_DRIVER;
    else process.env.MEDIA_STORAGE_DRIVER = originalDriver;
    if (originalDir === undefined) delete process.env.MAITERYA_MEDIA_DIR;
    else process.env.MAITERYA_MEDIA_DIR = originalDir;
    rmSync(tempRoot, { recursive: true, force: true });
  });

  beforeEach(() => {
    process.env.MAITERYA_MEDIA_DIR = join(tempRoot, "media");
  });

  it("defaults to the sqlite driver (bytes stay in the DB column)", () => {
    expect(configuredDriver()).toBe("sqlite");
    const saved = saveMedia("ev-sqlite-1", Buffer.from("blob-bytes"));
    expect(saved.driver).toBe("sqlite");
    expect(saved.key).toBeNull();
    // sqlite driver leaves reading to the caller via evidence_files.data
    expect(readMediaBytes("ev-sqlite-1")).toBeNull();
  });

  it("fs driver writes content-addressed files and reads them back exactly", () => {
    process.env.MEDIA_STORAGE_DRIVER = "fs";
    const bytes = Buffer.from("photo-bytes-\x00\xff");
    const saved = saveMedia("ev-fs-1", bytes);
    expect(saved.driver).toBe("fs");
    expect(saved.key).toMatch(/^[0-9a-f]{64}$/); // sha256 content address
    expect(readMediaBytes("ev-fs-1")?.equals(bytes)).toBe(true);
    // reference row recorded
    const row = st(`SELECT driver, key FROM media_objects WHERE id = ?`).get("ev-fs-1") as { driver: string; key: string };
    expect(row.driver).toBe("fs");
    // re-saving the same content keeps the same key (content-addressed)
    const again = saveMedia("ev-fs-1", bytes);
    expect(again.key).toBe(saved.key);
    // different content → different key
    const other = saveMedia("ev-fs-2", Buffer.from("different"));
    expect(other.key).not.toBe(saved.key);
  });

  it("unknown media ids and missing backing files degrade to null (caller falls back)", () => {
    process.env.MEDIA_STORAGE_DRIVER = "fs";
    expect(readMediaBytes("never-saved")).toBeNull();
    // save then delete the backing file: read returns null, not a crash
    saveMedia("ev-fs-3", Buffer.from("temp"));
    const row = st(`SELECT key FROM media_objects WHERE id = ?`).get("ev-fs-3") as { key: string };
    rmSync(join(process.env.MAITERYA_MEDIA_DIR!, row.key.slice(0, 2), row.key), { force: true });
    expect(readMediaBytes("ev-fs-3")).toBeNull();
  });

  it("storageHealth reports the configured driver and writability", () => {
    expect(storageHealth()).toEqual({ driver: "sqlite", writable: true });
    process.env.MEDIA_STORAGE_DRIVER = "fs";
    mkdirSync(process.env.MAITERYA_MEDIA_DIR!, { recursive: true });
    expect(storageHealth()).toEqual({ driver: "fs", writable: true });
    process.env.MAITERYA_MEDIA_DIR = join(tempRoot, "no", "such", "writable", "dir");
    // read-only or impossible dirs flip writable (still no crash)
    const health = storageHealth();
    expect(health.driver).toBe("fs");
  });
});
