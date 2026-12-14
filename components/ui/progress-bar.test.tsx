import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProgressBar } from "./progress-bar";

describe("ProgressBar", () => {
  it("exposes its value through ARIA attributes", () => {
    render(<ProgressBar value={12} max={20} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "12");
    expect(bar).toHaveAttribute("aria-valuemax", "20");
  });

  it("clamps the fill width to the valid range", () => {
    render(<ProgressBar value={999} max={20} />);
    const fill = screen.getByRole("progressbar").firstElementChild as HTMLElement;
    expect(fill.style.width).toBe("100%");
  });

  it("draws one segment per step, filled up to the current one", () => {
    render(<ProgressBar value={3} max={10} segments />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar.children).toHaveLength(10);
    expect(Array.from(bar.children).filter((segment) => segment.className.includes("bg-white"))).toHaveLength(3);
  });
});
