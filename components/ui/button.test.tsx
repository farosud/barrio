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

  it("applies the secondary variant", () => {
    render(<Button variant="secondary">secundario</Button>);
    expect(screen.getByRole("button")).toHaveClass("bg-bg-card");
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
