import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const status = { pending: false };
vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return { ...actual, useFormStatus: () => status };
});

import { SubmitButton } from "./submit-button";

describe("SubmitButton", () => {
  it("is enabled and shows its label when idle", () => {
    status.pending = false;
    render(<SubmitButton pendingLabel="guardando...">seguir</SubmitButton>);
    const button = screen.getByRole("button", { name: "seguir" });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("type", "submit");
  });

  it("disables itself while the form action is pending so extra taps can't queue more actions", () => {
    status.pending = true;
    render(<SubmitButton pendingLabel="guardando...">seguir</SubmitButton>);
    const button = screen.getByRole("button", { name: "guardando..." });
    expect(button).toBeDisabled();
  });
});
