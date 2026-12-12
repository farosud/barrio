import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Chip } from "./chip";

describe("Chip", () => {
  it("is not pressed by default", () => {
    render(<Chip>esta semana</Chip>);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false");
  });

  it("reflects the selected state", () => {
    render(<Chip selected>todos</Chip>);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  });
});
