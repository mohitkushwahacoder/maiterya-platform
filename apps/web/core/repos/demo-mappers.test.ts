import { describe, it, expect } from "vitest";
import { repos } from "./demo";
import type { VolunteerApplicationInput, ConcernReportInput, EnquiryInput } from "../validation/schemas";

/* ── Row-mapper regression (found while wiring R5 scope enforcement):
   SQLite SELECTs alias snake_case to camelCase; mappers must read the
   aliases. The old snake_case reads silently produced undefined fields
   (stateId, ticketNo, submittedAt, …) — which scope filtering then surfaced. ── */

const appInput: VolunteerApplicationInput = {
  name: "Mapper Test", email: "mapper.app@example.org",
  stateId: "raj", districtId: "raj-kota", city: "Kota",
  interests: ["plantation"], availability: "weekends", preferredMode: "field",
  skills: "", source: "",
  cocAccepted: true, consent: true, honeypot: "",
};

const concernInput: ConcernReportInput = {
  category: "waste", description: "Mapper regression: waste piling at the corner plot for two weeks straight.",
  stateId: "kar", districtId: "kar-mysuru", locality: "Test street",
  observedOn: "2026-12-22", contactEmail: "", consent: true, honeypot: "",
};

const enquiryInput: EnquiryInput = {
  enquiryType: "school", fromName: "Mapper Test", fromEmail: "mapper.enq@example.org",
  fromPhone: "", organisation: "Test School", stateId: "up",
  message: "Mapper regression: a school asking about the RTE awareness sessions in detail.",
  consent: true, honeypot: "",
};

describe("demo repo row mappers read SELECT aliases (regression)", () => {
  it("volunteer application round-trips with geography + metadata intact", async () => {
    const created = await repos().volunteerApplications.create(appInput);
    expect(created.stateId).toBe("raj");
    expect(created.districtId).toBe("raj-kota");
    expect(created.preferredMode).toBe("field");
    expect(created.availability).toBe("weekends");
    expect(created.interests).toEqual(["plantation"]);
    expect(created.submittedAt).toBeTruthy();
    expect(created.status).toBe("submitted");
    const listed = (await repos().volunteerApplications.listAll()).find((a) => a.id === created.id);
    expect(listed?.stateId).toBe("raj");
    expect(listed?.districtId).toBe("raj-kota");
    const reviewed = await repos().volunteerApplications.review(created.id, "approve", "ok");
    expect(reviewed?.status).toBe("approved");
    expect(reviewed?.decidedAt).toBeTruthy();
  });

  it("concern round-trips with ticket number + geography intact", async () => {
    const created = await repos().concerns.create(concernInput);
    expect(created.ticketNo).toMatch(/^ECD-\d{4}-\d{6}$/);
    expect(created.stateId).toBe("kar");
    expect(created.districtId).toBe("kar-mysuru");
    expect(created.observedOn).toBe("2026-12-22");
    expect(created.submittedAt).toBeTruthy();
    const byTicket = await repos().concerns.findByTicket(created.ticketNo);
    expect(byTicket?.stateId).toBe("kar");
    const updated = await repos().concerns.updateStatus(created.id, "under_review", "checking");
    expect(updated?.status).toBe("under_review");
  });

  it("enquiry round-trips with type + state intact", async () => {
    const created = await repos().enquiries.create(enquiryInput);
    expect(created.enquiryType).toBe("school");
    expect(created.fromName).toBe("Mapper Test");
    expect(created.stateId).toBe("up");
    expect(created.submittedAt).toBeTruthy();
    const updated = await repos().enquiries.updateStatus(created.id, "in_progress", "routing");
    expect(updated?.status).toBe("in_progress");
  });
});
