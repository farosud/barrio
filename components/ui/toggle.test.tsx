import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Toggle } from "./toggle";

afterEach(cleanup);

describe("Toggle", () => {
  it("is a switch that reports its state and name", () => {
    render(<Toggle checked label="recordatorios, en la app" />);
    const toggle = screen.getByRole("switch", { name: "recordatorios, en la app" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
  });

  it("is off when not checked", () => {
    render(<Toggle checked={false} label="push" />);
    expect(screen.getByRole("switch", { name: "push" })).toHaveAttribute("aria-checked", "false");
  });

  it("calls its handler when used as a plain button", () => {
    const onClick = vi.fn();
    render(<Toggle checked={false} label="push" type="button" onClick={onClick} />);
    fireEvent.click(screen.getByRole("switch", { name: "push" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("cannot be tapped while disabled", () => {
    render(<Toggle checked label="push" disabled />);
    expect(screen.getByRole("switch", { name: "push" })).toBeDisabled();
  });
});
