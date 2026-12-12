import { describe, expect, it } from "vitest";
import { canChangeRole, isRoleChangeAllowed } from "./role-change";
import type { RoleChangeInput } from "./role-change";

const BASE: RoleChangeInput = {
  actorUserId: "actor-1",
  actorRole: "organizer",
  targetUserId: "target-1",
  targetRole: "member",
  newRole: "trusted_host",
  reason: "buen laburo organizando el asado",
  targetIsLastAdmin: false,
};

describe("canChangeRole", () => {
  it("allows an organizer to promote a member to trusted host with a reason", () => {
    expect(canChangeRole(BASE)).toEqual({ allowed: true });
  });

  it("requires a non-empty reason", () => {
    expect(canChangeRole({ ...BASE, reason: "" })).toEqual({ allowed: false, reason: "reason_required" });
    expect(canChangeRole({ ...BASE, reason: "   " })).toEqual({ allowed: false, reason: "reason_required" });
  });

  it("blocks changing your own role, even for an admin", () => {
    const decision = canChangeRole({
      ...BASE,
      actorRole: "admin",
      actorUserId: "same-id",
      targetUserId: "same-id",
      targetRole: "admin",
      newRole: "organizer",
    });
    expect(decision).toEqual({ allowed: false, reason: "self_change" });
  });

  it("members and trusted hosts cannot change anyone's role", () => {
    expect(canChangeRole({ ...BASE, actorRole: "member" })).toEqual({ allowed: false, reason: "not_manager" });
    expect(canChangeRole({ ...BASE, actorRole: "trusted_host" })).toEqual({
      allowed: false,
      reason: "not_manager",
    });
  });

  it("organizers cannot touch an admin's role in either direction", () => {
    expect(canChangeRole({ ...BASE, targetRole: "admin", newRole: "organizer" })).toEqual({
      allowed: false,
      reason: "cannot_manage_role",
    });
  });

  it("organizers cannot promote anyone to admin", () => {
    expect(canChangeRole({ ...BASE, targetRole: "member", newRole: "admin" })).toEqual({
      allowed: false,
      reason: "cannot_manage_role",
    });
  });

  it("organizers can set member, trusted host, or organizer roles (below admin)", () => {
    for (const newRole of ["member", "trusted_host", "organizer"] as const) {
      expect(canChangeRole({ ...BASE, newRole }).allowed).toBe(true);
    }
  });

  it("only an admin can grant the admin role", () => {
    expect(canChangeRole({ ...BASE, actorRole: "admin", newRole: "admin" })).toEqual({ allowed: true });
  });

  it("an admin can change another admin's role", () => {
    expect(
      canChangeRole({
        ...BASE,
        actorRole: "admin",
        targetRole: "admin",
        newRole: "organizer",
        targetIsLastAdmin: false,
      }),
    ).toEqual({ allowed: true });
  });

  it("blocks demoting the last admin of a community", () => {
    expect(
      canChangeRole({
        ...BASE,
        actorRole: "admin",
        targetRole: "admin",
        newRole: "organizer",
        targetIsLastAdmin: true,
      }),
    ).toEqual({ allowed: false, reason: "last_admin" });
  });

  it("does not block setting the last admin's role to admin again", () => {
    expect(
      canChangeRole({
        ...BASE,
        actorRole: "admin",
        targetRole: "admin",
        newRole: "admin",
        targetIsLastAdmin: true,
      }),
    ).toEqual({ allowed: true });
  });

  it("isRoleChangeAllowed mirrors canChangeRole's allowed flag", () => {
    expect(isRoleChangeAllowed(BASE)).toBe(true);
    expect(isRoleChangeAllowed({ ...BASE, reason: "" })).toBe(false);
  });
});
