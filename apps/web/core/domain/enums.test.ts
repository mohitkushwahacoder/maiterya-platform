import { describe, it, expect } from "vitest";
import {
  PROJECT_TRANSITIONS, CONTENT_TRANSITIONS, FIELD_REPORT_TRANSITIONS,
  VOLUNTEER_APPLICATION_TRANSITIONS, CAMPAIGN_TRANSITIONS, canTransition,
} from "./enums";

describe("status machines (docs/11 §4 — enums are the single source of truth)", () => {
  it("project: draft → in_review → approved → published → active is valid", () => {
    const path = ["draft", "in_review", "approved", "published", "active"] as const;
    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransition(PROJECT_TRANSITIONS, path[i]!, path[i + 1]!)).toBe(true);
    }
  });

  it("project: draft cannot jump directly to published", () => {
    expect(canTransition(PROJECT_TRANSITIONS, "draft", "published")).toBe(false);
  });

  it("project: archived is terminal", () => {
    expect(PROJECT_TRANSITIONS.archived).toEqual([]);
    expect(canTransition(PROJECT_TRANSITIONS, "archived", "draft")).toBe(false);
  });

  it("project: in_review can be returned to draft; approved cannot regress to in_review", () => {
    expect(canTransition(PROJECT_TRANSITIONS, "in_review", "draft")).toBe(true);
    expect(canTransition(PROJECT_TRANSITIONS, "approved", "in_review")).toBe(false);
  });

  it("content: publication requires the review chain", () => {
    expect(canTransition(CONTENT_TRANSITIONS, "draft", "published")).toBe(false);
    expect(canTransition(CONTENT_TRANSITIONS, "draft", "in_review")).toBe(true);
    expect(canTransition(CONTENT_TRANSITIONS, "in_review", "approved")).toBe(true);
    expect(canTransition(CONTENT_TRANSITIONS, "approved", "published")).toBe(true);
  });

  it("field report: unapproved data cannot become approved directly from draft", () => {
    expect(canTransition(FIELD_REPORT_TRANSITIONS, "draft", "approved")).toBe(false);
    expect(canTransition(FIELD_REPORT_TRANSITIONS, "submitted", "approved")).toBe(true);
    expect(canTransition(FIELD_REPORT_TRANSITIONS, "submitted", "returned")).toBe(true);
    expect(canTransition(FIELD_REPORT_TRANSITIONS, "returned", "draft")).toBe(true);
  });

  it("volunteer application: review chain with info request loop", () => {
    expect(canTransition(VOLUNTEER_APPLICATION_TRANSITIONS, "submitted", "under_review")).toBe(true);
    expect(canTransition(VOLUNTEER_APPLICATION_TRANSITIONS, "under_review", "approved")).toBe(true);
    expect(canTransition(VOLUNTEER_APPLICATION_TRANSITIONS, "under_review", "info_requested")).toBe(true);
    expect(canTransition(VOLUNTEER_APPLICATION_TRANSITIONS, "info_requested", "under_review")).toBe(true);
    expect(canTransition(VOLUNTEER_APPLICATION_TRANSITIONS, "submitted", "approved")).toBe(false);
  });

  it("campaign: review chain before activation, archived is terminal", () => {
    expect(canTransition(CAMPAIGN_TRANSITIONS, "draft", "active")).toBe(false);
    expect(canTransition(CAMPAIGN_TRANSITIONS, "approved", "active")).toBe(true);
    expect(canTransition(CAMPAIGN_TRANSITIONS, "active", "completed")).toBe(true);
    expect(canTransition(CAMPAIGN_TRANSITIONS, "completed", "archived")).toBe(true);
    expect(canTransition(CAMPAIGN_TRANSITIONS, "archived", "draft")).toBe(false);
    expect(CAMPAIGN_TRANSITIONS.archived).toEqual([]);
  });
});
