import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SectionLabel } from "./section-label";

describe("SectionLabel", () => {
  it("is a lowercase, tertiary, tracked heading (never uppercase)", () => {
    render(<SectionLabel>tus comunidades</SectionLabel>);
    const heading = screen.getByRole("heading", { name: "tus comunidades" });
    expect(heading.tagName).toBe("H2");
    expect(heading).toHaveClass("text-section", "text-text-tertiary");
    expect(heading).not.toHaveClass("uppercase");
  });

  it("can render as another heading level", () => {
    render(<SectionLabel as="h3">hoy</SectionLabel>);
    expect(screen.getByRole("heading", { level: 3, name: "hoy" })).toBeInTheDocument();
  });

  it("spaces itself from the group above", () => {
    render(<SectionLabel spacing="group">ajustes</SectionLabel>);
    expect(screen.getByRole("heading")).toHaveClass("mt-8", "mb-2");
  });

  it("shows a right-hand action beside the label", () => {
    render(<SectionLabel action={<a href="/x">editar</a>}>lo que te gusta</SectionLabel>);
    expect(screen.getByRole("heading", { name: "lo que te gusta" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "editar" })).toBeInTheDocument();
  });
});
