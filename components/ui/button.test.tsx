import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("renders its label", () => {
    render(<Button>proponé un plan</Button>);
    expect(screen.getByRole("button", { name: "proponé un plan" })).toBeInTheDocument();
  });

  it("defaults to the primary variant", () => {
    render(<Button>primario</Button>);
    expect(screen.getByRole("button")).toHaveClass("bg-white");
  });

  it("makes secondary an outlined pill, never a second solid white", () => {
    render(<Button variant="secondary">secundario</Button>);
    const button = screen.getByRole("button");
    expect(button).toHaveClass("border", "bg-transparent");
    expect(button).not.toHaveClass("bg-white");
  });

  it("makes tertiary a text link with a 44px hit area", () => {
    render(<Button variant="tertiary">cancelar</Button>);
    const button = screen.getByRole("button");
    expect(button).toHaveClass("bg-transparent", "min-h-11");
    expect(button).not.toHaveClass("border");
  });

  it("tints destructive buttons instead of filling them white", () => {
    render(<Button variant="danger">eliminar</Button>);
    expect(screen.getByRole("button")).toHaveClass("bg-danger-surface", "text-danger");
  });

  it("takes its type from the button roles", () => {
    render(
      <>
        <Button size="lg">grande</Button>
        <Button size="sm">chico</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "grande" })).toHaveClass("text-button");
    expect(screen.getByRole("button", { name: "chico" })).toHaveClass("text-button-sm");
  });

  it("applies the requested size", () => {
    render(<Button size="sm">chico</Button>);
    expect(screen.getByRole("button")).toHaveClass("h-9");
  });

  it("has a visible focus state", () => {
    render(<Button>enfoque</Button>);
    expect(screen.getByRole("button")).toHaveClass("focus-visible:ring-2");
  });

  it("respects reduced motion", () => {
    render(<Button>movimiento</Button>);
    expect(screen.getByRole("button")).toHaveClass("motion-reduce:transition-none");
  });
});
