import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// Ticket 024: no unit test may ever send a web push. The `web-push` package
// is replaced for every test file, and sending through the replacement
// throws - so a test that reaches the real sender by accident fails loudly
// instead of contacting a push service. Tests of the job use the fake
// sender (lib/push/testing.ts); lib/push/sender.test.ts, the one place
// that exercises the real sender's code, installs its own mock explicitly.
vi.mock("web-push", () => {
  const refuse = (name: string) => () => {
    throw new Error(`web-push.${name}() was called from a unit test - tests must use a fake PushSender (lib/push/testing.ts)`);
  };
  const stub = {
    sendNotification: refuse("sendNotification"),
    setVapidDetails: refuse("setVapidDetails"),
    setGCMAPIKey: refuse("setGCMAPIKey"),
    generateRequestDetails: refuse("generateRequestDetails"),
    generateVAPIDKeys: refuse("generateVAPIDKeys"),
  };
  return stub;
});
