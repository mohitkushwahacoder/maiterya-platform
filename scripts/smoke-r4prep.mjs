#!/usr/bin/env node
/* Smoke test for the R4-prep scope: field-report review UI + EXIF strip +
   malware-scan hooks. Runs against the production server on PORT (default 3100).
   Flow: login → create report → attach EXIF-laden JPEG (verify stripped on
   read-back) → EICAR upload rejected 422 → submit → queue/detail pages render
   → approve → certificate issued. */

const PORT = process.env.PORT ?? 3100;
const BASE = `http://localhost:${PORT}`;
const EMAIL = "reviewer@maiterya.example";
const PASSWORD = "ChangeMe!Review123";

let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${extra}`}`);
  if (!cond) failures++;
};

// minimal structural JPEG with EXIF APP1 + COM (payload/length consistent)
function jpegWithExif() {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    Buffer.from([0xff, 0xe0, 0x00, 0x10]),
    Buffer.from("JFIF\0", "latin1"),
    Buffer.from([0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]),
    Buffer.from([0xff, 0xe1, 0x00, 0x14]), // APP1 EXIF (18 payload → len 20)
    Buffer.from("Exif\0\0", "latin1"),
    Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x90, 0x01, 0x07, 0x00]),
    Buffer.from([0xff, 0xfe, 0x00, 0x0b]), // COM "note: GPS" (9 payload → len 11)
    Buffer.from("note: GPS", "latin1"),
    Buffer.from([0xff, 0xdb, 0x00, 0x45]),
    Buffer.alloc(67, 0x11),
    Buffer.from([0xff, 0xda, 0x00, 0x0a, 0x01, 0x01, 0x00, 0x02, 0x00, 0x00, 0x3f, 0x00]),
    Buffer.from([0x12, 0x34, 0x56]),
    Buffer.from([0xff, 0xd9]),
  ]);
}

const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

async function main() {
  // 1. login (programme_manager — no MFA)
  const login = await fetch(`${BASE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  check("login returns 200 with session cookie", login.status === 200 && cookie.startsWith("maiterya_session="), `status=${login.status}`);
  const H = { Cookie: cookie };

  // 2. create a field report
  const created = await fetch(`${BASE}/api/v1/field-reports`, {
    method: "POST",
    headers: { ...H, "Content-Type": "application/json" },
    body: JSON.stringify({
      projectId: "p-smoke", activityType: "cleanup", stateId: "s-del", districtId: "d-ggn",
      activityDate: "2026-12-28", attendanceAdults: 6, attendanceChildren: 0,
      volunteerHours: 3, narrative: "Smoke-test clean-up for the R4-prep review UI.",
    }),
  });
  const report = (await created.json()).report;
  check("field report created", created.status === 200 && !!report?.id, `status=${created.status}`);

  // 3. attach EXIF-laden JPEG evidence
  const fd = new FormData();
  fd.set("file", new Blob([jpegWithExif()], { type: "image/jpeg" }), "geo.jpg");
  fd.set("depictsChildren", "false");
  const upload = await fetch(`${BASE}/api/v1/field-reports/evidence?id=${report.id}`, { method: "POST", headers: H, body: fd });
  const upBody = await upload.json();
  const evidenceId = upBody?.evidence?.id;
  check("evidence upload accepted with scan engine in response", upload.status === 200 && !!evidenceId && upBody.scan?.engine === "eicar-stub", `status=${upload.status} body=${JSON.stringify(upBody).slice(0, 120)}`);

  // 4. read back: EXIF/COM stripped
  const dl = await fetch(`${BASE}/api/v1/field-reports/evidence/${evidenceId}/download`, { headers: H });
  const bytes = Buffer.from(await dl.arrayBuffer());
  check("download is no-store + attachment", dl.status === 200 && (dl.headers.get("cache-control") ?? "").includes("no-store"), `status=${dl.status}`);
  check("stored JPEG has no EXIF/COM segment", !bytes.toString("latin1").includes("Exif") && !bytes.toString("latin1").includes("note: GPS"), bytes.toString("latin1").slice(0, 60));
  check("stored JPEG keeps SOI/EOI", bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.subarray(-2).equals(Buffer.from([0xff, 0xd9])));

  // 5. EICAR upload is rejected
  const fd2 = new FormData();
  fd2.set("file", new Blob([Buffer.from(EICAR, "latin1")], { type: "application/pdf" }), "eicar.com");
  const eicar = await fetch(`${BASE}/api/v1/field-reports/evidence?id=${report.id}`, { method: "POST", headers: H, body: fd2 });
  const eicarBody = await eicar.json();
  check("EICAR upload rejected with MALWARE_DETECTED 422", eicar.status === 422 && eicarBody?.error?.code === "MALWARE_DETECTED", `status=${eicar.status} body=${JSON.stringify(eicarBody).slice(0, 120)}`);

  // 6. submit the report
  const submitted = await fetch(`${BASE}/api/v1/field-reports?id=${report.id}&action=submit`, {
    method: "PUT", headers: { ...H, "Content-Type": "application/json" }, body: "{}",
  });
  check("report submitted", submitted.status === 200 && (await submitted.json()).report?.status === "submitted");

  // 7. queue page renders with the report row (narrative lives on the detail
  //    page; the queue shows activity/project/submitter columns)
  const queuePage = await fetch(`${BASE}/app/admin/field-reports`, { headers: H });
  const queueHtml = await queuePage.text();
  check("queue page renders 200 with nav + report row", queuePage.status === 200 && queueHtml.includes("Field reports") && queueHtml.includes("p-smoke") && queueHtml.includes("Clean-up"), `status=${queuePage.status}`);

  // 8. detail page renders with inline evidence
  const detailPage = await fetch(`${BASE}/app/admin/field-reports/${report.id}`, { headers: H });
  const detailHtml = await detailPage.text();
  check("detail page renders narrative + evidence image", detailPage.status === 200 && detailHtml.includes("Smoke-test clean-up") && detailHtml.includes(`/api/v1/field-reports/evidence/${evidenceId}/download`), `status=${detailPage.status}`);
  check("detail page shows review action bar", detailHtml.includes("Approve") && detailHtml.includes("Return for rework") && detailHtml.includes("Reject"));

  // 9. approve → certificate issued
  const approved = await fetch(`${BASE}/api/v1/field-reports?id=${report.id}&action=approve`, {
    method: "PUT", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ note: "smoke ok" }),
  });
  const apBody = await approved.json();
  check("approval issues a certificate", approved.status === 200 && apBody.report?.status === "approved" && apBody.certificates?.length >= 1, JSON.stringify(apBody).slice(0, 140));

  // 10. evidence is locked after approval (the per-IP form rate limit is
  //     5/min, so let the bucket reset before this final check)
  console.log("  (waiting 61s for the form rate-limit bucket to reset…)");
  await new Promise((r) => setTimeout(r, 61_000));
  const fd3 = new FormData();
  fd3.set("file", new Blob([Buffer.from("tiny")], { type: "image/png" }), "post.png");
  const locked = await fetch(`${BASE}/api/v1/field-reports/evidence?id=${report.id}`, { method: "POST", headers: H, body: fd3 });
  check("evidence locked after approval (400)", locked.status === 400, `status=${locked.status}`);

  console.log(failures === 0 ? "\nALL SMOKE CHECKS PASSED" : `\n${failures} SMOKE CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
