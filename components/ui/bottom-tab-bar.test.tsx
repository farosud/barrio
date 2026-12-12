import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BottomTabBar } from "./bottom-tab-bar";

describe("BottomTabBar", () => {
  it("renders all four tabs", () => {
    render(<BottomTabBar />);
    for (const label of ["semana", "explorar", "proponer", "vos"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
  });

  it("marks the active tab as current", () => {
    render(<BottomTabBar active="explorar" />);
    expect(screen.getByRole("button", { name: "explorar" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("button", { name: "semana" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});
