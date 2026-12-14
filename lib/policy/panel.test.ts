import { describe, expect, it } from "vitest";
import {
  assignableRoles,
  canEditSettings,
  canExportCommunity,
  canLiftSuspension,
  canOpenPanel,
  canRemoveMember,
  suspensionOptions,
} from "./panel";

describe("panel policy (ticket 023)", () => {
  it("only organizers and admins open the panel", () => {
    expect(canOpenPanel("member")).toBe(false);
    expect(canOpenPanel("trusted_host")).toBe(false);
    expect(canOpenPanel("organizer")).toBe(true);
    expect(canOpenPanel("admin")).toBe(true);
  });

  it("only admins edit settings or remove people, and never themselves", () => {
    expect(canEditSettings("organizer")).toBe(false);
    expect(canEditSettings("admin")).toBe(true);
    expect(canRemoveMember("organizer", "t", "a")).toBe(false);
    expect(canRemoveMember("admin", "t", "a")).toBe(true);
    expect(canRemoveMember("admin", "a", "a")).toBe(false);
  });

  it("organizers suspend members and trusted hosts for 7 days; admins anyone else for 7 or 30", () => {
    expect(suspensionOptions("organizer", "a", "member", "t")).toEqual([7]);
    expect(suspensionOptions("organizer", "a", "trusted_host", "t")).toEqual([7]);
    expect(suspensionOptions("organizer", "a", "organizer", "t")).toEqual([]);
    expect(suspensionOptions("organizer", "a", "admin", "t")).toEqual([]);
    expect(suspensionOptions("admin", "a", "organizer", "t")).toEqual([7, 30]);
    expect(suspensionOptions("admin", "a", "member", "a")).toEqual([]);
    expect(suspensionOptions("member", "a", "member", "t")).toEqual([]);
  });

  it("who may lift a suspension", () => {
    expect(canLiftSuspension("organizer", "member")).toBe(true);
    expect(canLiftSuspension("organizer", "organizer")).toBe(false);
    expect(canLiftSuspension("admin", "organizer")).toBe(true);
    expect(canLiftSuspension("member", "member")).toBe(false);
  });

  it("only admins export the full community (members, attendance, feedback)", () => {
    expect(canExportCommunity("member")).toBe(false);
    expect(canExportCommunity("trusted_host")).toBe(false);
    expect(canExportCommunity("organizer")).toBe(false);
    expect(canExportCommunity("admin")).toBe(true);
  });

  it("assignable roles follow the fixed rules and exclude self and the current role", () => {
    expect(assignableRoles("organizer", "a", "member", "t")).toEqual(["trusted_host", "organizer"]);
    expect(assignableRoles("organizer", "a", "admin", "t")).toEqual([]);
    expect(assignableRoles("organizer", "a", "member", "a")).toEqual([]);
    expect(assignableRoles("admin", "a", "organizer", "t")).toEqual(["member", "trusted_host", "admin"]);
    expect(assignableRoles("member", "a", "member", "t")).toEqual([]);
  });
});
