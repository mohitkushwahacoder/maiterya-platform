import { describe, it, expect } from "vitest";
import {
  volunteerApplicationSchema, concernReportSchema, enquirySchema, loginSchema,
} from "./schemas";

describe("public form validation (honeypot + consent + minimisation)", () => {
  const baseApp = {
    name: "Meera Sharma",
    email: "meera@example.com",
    stateId: "raj",
    interests: ["plantation"],
    availability: "weekends",
    preferredMode: "field",
    cocAccepted: true,
    consent: true,
  };

  it("accepts a complete volunteer application", () => {
    expect(volunteerApplicationSchema.safeParse(baseApp).success).toBe(true);
  });

  it("rejects missing consent or code-of-conduct", () => {
    expect(volunteerApplicationSchema.safeParse({ ...baseApp, consent: false }).success).toBe(false);
    expect(volunteerApplicationSchema.safeParse({ ...baseApp, cocAccepted: false }).success).toBe(false);
  });

  it("rejects empty interests", () => {
    expect(volunteerApplicationSchema.safeParse({ ...baseApp, interests: [] }).success).toBe(false);
  });

  it("treats a filled honeypot as invalid (bot signal)", () => {
    expect(
      volunteerApplicationSchema.safeParse({ ...baseApp, honeypot: "spammy" }).success,
    ).toBe(false);
    expect(
      volunteerApplicationSchema.safeParse({ ...baseApp, honeypot: "" }).success,
    ).toBe(true);
  });

  it("normalises email to lowercase", () => {
    const r = volunteerApplicationSchema.parse({ ...baseApp, email: "Meera@Example.com" });
    expect(r.email).toBe("meera@example.com");
  });

  it("concern report: requires description ≥ 20 chars and consent", () => {
    const ok = {
      category: "waste", description: "x".repeat(20), stateId: "del",
      observedOn: "2026-12-20", consent: true,
    };
    expect(concernReportSchema.safeParse(ok).success).toBe(true);
    expect(concernReportSchema.safeParse({ ...ok, description: "short" }).success).toBe(false);
    expect(concernReportSchema.safeParse({ ...ok, consent: false }).success).toBe(false);
  });

  it("enquiry: type routing enum and message length", () => {
    const ok = {
      enquiryType: "csr", fromName: "Ravi Kumar", fromEmail: "ravi@corp.example",
      message: "We would like to discuss CSR partnership options.", consent: true,
    };
    expect(enquirySchema.safeParse(ok).success).toBe(true);
    expect(enquirySchema.safeParse({ ...ok, enquiryType: "unknown" }).success).toBe(false);
  });

  it("login schema trims and lowercases email", () => {
    const r = loginSchema.parse({ email: "  Admin@Maiterya.Example ", password: "somepassword" });
    expect(r.email).toBe("admin@maiterya.example");
  });
});
