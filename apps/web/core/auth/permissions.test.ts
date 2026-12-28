import { describe, it, expect } from "vitest";
import {
  can, canOnRecord, canGrantRole, canAssignChildFacing, inScope, geoScope,
  type AuthUser,
} from "./permissions";

const user = (roles: AuthUser["roles"], scopes: AuthUser["scopes"] = [{ type: "global" }]): AuthUser => ({
  id: "u1", roles, scopes,
});

describe("authorisation engine (docs/05 §4)", () => {
  it("denies by default for anonymous users", () => {
    expect(can(null, "project.create")).toBe(false);
  });

  it("denies unknown capabilities", () => {
    expect(can(user(["super_admin"]), "no.such.capability" as never)).toBe(false);
  });

  it("grants programme_manager project.create but not users.manage", () => {
    expect(can(user(["programme_manager"]), "project.create")).toBe(true);
    expect(can(user(["programme_manager"]), "users.manage")).toBe(false);
  });

  it("keeps finance capabilities exclusive to finance_manager", () => {
    expect(can(user(["finance_manager"]), "donations.manage")).toBe(true);
    expect(can(user(["admin"]), "donations.manage")).toBe(false);
    expect(can(user(["programme_manager"]), "donations.manage")).toBe(false);
  });

  it("keeps safeguarding capabilities exclusive to safeguarding_officer", () => {
    expect(can(user(["safeguarding_officer"]), "child_facing.authorise")).toBe(true);
    expect(can(user(["admin"]), "child_facing.authorise")).toBe(false);
    expect(can(user(["super_admin"]), "sg.referrals.access")).toBe(false);
  });

  it("scope check: district coordinator limited to own district", () => {
    const coord = user(["district_coordinator"], [{ type: "district", ref: "d-jaipur" }]);
    expect(canOnRecord(coord, "field_report.approve", { scope: { districtId: "d-jaipur" } })).toBe(true);
    expect(canOnRecord(coord, "field_report.approve", { scope: { districtId: "d-ajmer" } })).toBe(false);
  });

  it("global scope passes everything the role allows", () => {
    const pm = user(["programme_manager"], [{ type: "global" }]);
    expect(canOnRecord(pm, "field_report.approve", { scope: { districtId: "x" } })).toBe(true);
  });

  it("R5 scope checks: state scope covers its districts; multi-scope unions", () => {
    const stateCoord = user(["state_coordinator"], [{ type: "state", ref: "raj" }]);
    // a state scope covers every district row of that state (record carries stateId)
    expect(inScope(stateCoord, { scope: { stateId: "raj", districtId: "raj-ajmer" } })).toBe(true);
    expect(inScope(stateCoord, { scope: { stateId: "del", districtId: "del-new" } })).toBe(false);
    // role ∧ scope still both required for record capabilities
    expect(canOnRecord(stateCoord, "concern.review", { scope: { stateId: "raj" } })).toBe(true);
    expect(canOnRecord(stateCoord, "users.manage", { scope: { stateId: "raj" } })).toBe(false);
    // multiple district scopes union
    const multi = user(["district_coordinator"], [{ type: "district", ref: "raj-jaipur" }, { type: "district", ref: "raj-kota" }]);
    expect(inScope(multi, { scope: { districtId: "raj-kota" } })).toBe(true);
    expect(inScope(multi, { scope: { districtId: "raj-ajmer" } })).toBe(false);
    // anonymous never in scope
    expect(inScope(null, { scope: { stateId: "raj" } })).toBe(false);
  });

  it("R5 geoScope summary for list filtering", () => {
    expect(geoScope(user(["programme_manager"]))).toBe("all");
    expect(geoScope(null)).toEqual({ stateIds: [], districtIds: [] });
    const g = geoScope(user(["state_coordinator"], [{ type: "state", ref: "raj" }, { type: "district", ref: "del-east" }]));
    expect(g).toEqual({ stateIds: ["raj"], districtIds: ["del-east"] });
  });

  it("volunteers cannot review applications; coordinators can", () => {
    expect(can(user(["volunteer"]), "volunteer_application.review")).toBe(false);
    expect(can(user(["district_coordinator"]), "volunteer_application.review")).toBe(true);
  });

  it("role grants: admin cannot grant sensitive roles; super_admin can", () => {
    const admin = user(["admin"]);
    expect(canGrantRole(admin, ["finance_manager"])).toBe(false);
    expect(canGrantRole(admin, ["programme_manager"])).toBe(true);
    const sup = user(["super_admin"]);
    expect(canGrantRole(sup, ["finance_manager"])).toBe(true);
  });

  it("child-facing gate requires BOTH training and authorisation (FR-VOL-005)", () => {
    expect(canAssignChildFacing({ trainingCompleted: false, childFacingAuthorised: true })).toBe(false);
    expect(canAssignChildFacing({ trainingCompleted: true, childFacingAuthorised: false })).toBe(false);
    expect(canAssignChildFacing({ trainingCompleted: true, childFacingAuthorised: true })).toBe(true);
  });
});
