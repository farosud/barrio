import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl, scrollLeftToCenter } from "./segmented-control";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("scrollLeftToCenter", () => {
  const track = { clientWidth: 390, scrollWidth: 800 };

  it("centers a pill that is cut off on the right", () => {
    expect(scrollLeftToCenter(track, { offsetLeft: 600, offsetWidth: 100 })).toBe(410);
  });

  it("never scrolls past the end of the track", () => {
    expect(scrollLeftToCenter(track, { offsetLeft: 700, offsetWidth: 100 })).toBe(410);
  });

  it("stays at the start for a pill that is already visible", () => {
    expect(scrollLeftToCenter(track, { offsetLeft: 10, offsetWidth: 80 })).toBe(0);
  });
});

describe("SegmentedControl", () => {
  const items = [
    { key: "inicio", label: "inicio", href: "/p" },
    { key: "ajustes", label: "ajustes", href: "/p/ajustes" },
  ];

  it("marks the active section as the current page and links the rest", () => {
    render(<SegmentedControl label="secciones" active="ajustes" items={items} />);
    expect(screen.getByText("ajustes")).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "inicio" })).toHaveAttribute("href", "/p");
  });

  it("scrolls the track so the active pill is in view on mount", () => {
    const clientWidth = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
    const scrollWidth = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(800);
    const offsetLeft = vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockReturnValue(600);
    const offsetWidth = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(100);
    try {
      render(<SegmentedControl label="secciones" active="ajustes" items={items} />);
      expect(screen.getByRole("navigation", { name: "secciones" }).scrollLeft).toBe(410);
    } finally {
      for (const spy of [clientWidth, scrollWidth, offsetLeft, offsetWidth]) spy.mockRestore();
    }
  });
});
