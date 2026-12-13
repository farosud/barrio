import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { signOutAction, deletePushSubscriptionAction, removeDevicePushOnSignOut } = vi.hoisted(() => ({
  signOutAction: vi.fn(async () => undefined),
  deletePushSubscriptionAction: vi.fn(async () => ({ ok: true as const })),
  removeDevicePushOnSignOut: vi.fn(async () => undefined),
}));
vi.mock("@/lib/auth/actions", () => ({ signOutAction }));
vi.mock("@/lib/push/actions", () => ({ deletePushSubscriptionAction }));
vi.mock("@/lib/push/sign-out", () => ({ removeDevicePushOnSignOut }));

import { SignOutButton } from "./sign-out-button";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SignOutButton", () => {
  it("removes this device's push subscription before signing out", async () => {
    const order: string[] = [];
    removeDevicePushOnSignOut.mockImplementation(async () => {
      order.push("push");
    });
    signOutAction.mockImplementation(async () => {
      order.push("sign-out");
    });

    render(<SignOutButton />);
    const button = screen.getByRole("button", { name: "cerrar sesión" });
    fireEvent.click(button);

    await waitFor(() => expect(signOutAction).toHaveBeenCalledTimes(1));
    expect(removeDevicePushOnSignOut).toHaveBeenCalledWith({ deleteOnServer: deletePushSubscriptionAction });
    expect(order).toEqual(["push", "sign-out"]);
  });

  it("signs out once even if tapped twice", async () => {
    let release: () => void = () => undefined;
    removeDevicePushOnSignOut.mockImplementation(() => new Promise<undefined>((resolve) => (release = () => resolve(undefined))));

    render(<SignOutButton />);
    fireEvent.click(screen.getByRole("button", { name: "cerrar sesión" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "saliendo..." })).toBeDisabled());
    fireEvent.click(screen.getByRole("button", { name: "saliendo..." }));
    release();

    await waitFor(() => expect(signOutAction).toHaveBeenCalledTimes(1));
    expect(removeDevicePushOnSignOut).toHaveBeenCalledTimes(1);
  });
});
