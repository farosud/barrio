import { describe, expect, it, vi } from "vitest";
import { removeDevicePushOnSignOut } from "./sign-out";

const ENDPOINT = "https://push.invalid/sign-out-test";

function subscription() {
  return { endpoint: ENDPOINT, unsubscribe: vi.fn(async () => true) };
}

describe("removeDevicePushOnSignOut", () => {
  it("deletes this browser's row on the server, then unsubscribes in the browser", async () => {
    const order: string[] = [];
    const sub = subscription();
    sub.unsubscribe.mockImplementation(async () => {
      order.push("unsubscribe");
      return true;
    });
    const deleteOnServer = vi.fn(async () => {
      order.push("delete");
      return { ok: true as const };
    });

    await removeDevicePushOnSignOut({ getSubscription: async () => sub, deleteOnServer });

    expect(deleteOnServer).toHaveBeenCalledWith(ENDPOINT);
    expect(sub.unsubscribe).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["delete", "unsubscribe"]);
  });

  it("does nothing when this browser has no push subscription", async () => {
    const deleteOnServer = vi.fn();
    await removeDevicePushOnSignOut({ getSubscription: async () => null, deleteOnServer });
    expect(deleteOnServer).not.toHaveBeenCalled();
  });

  it("still unsubscribes in the browser when the server delete fails", async () => {
    const sub = subscription();
    await removeDevicePushOnSignOut({
      getSubscription: async () => sub,
      deleteOnServer: async () => {
        throw new Error("network");
      },
    });
    expect(sub.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("resolves when looking up the subscription throws", async () => {
    await expect(
      removeDevicePushOnSignOut({
        getSubscription: async () => {
          throw new Error("no service worker");
        },
        deleteOnServer: vi.fn(),
      }),
    ).resolves.toBeUndefined();
  });

  it("gives up after the timeout when the browser never answers", async () => {
    const deleteOnServer = vi.fn();
    await removeDevicePushOnSignOut({
      getSubscription: () => new Promise(() => undefined),
      deleteOnServer,
      timeoutMs: 20,
    });
    expect(deleteOnServer).not.toHaveBeenCalled();
  });
});
