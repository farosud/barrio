import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BottomTabBar } from "./bottom-tab-bar";

describe("BottomTabBar", () => {
  it("links semana, mis planes and proponer into the given community, and vos to /profile", () => {
    render(<BottomTabBar communitySlug="faro-test-015" />);
    expect(screen.getByRole("link", { name: "semana" })).toHaveAttribute("href", "/c/faro-test-015");
    expect(screen.getByRole("link", { name: "mis planes" })).toHaveAttribute(
      "href",
      "/c/faro-test-015/planes/proximos",
    );
    expect(screen.getByRole("link", { name: "proponer" })).toHaveAttribute("href", "/c/faro-test-015/propose");
    expect(screen.getByRole("link", { name: "vos" })).toHaveAttribute("href", "/profile");
  });

  it("falls back every community link to / when there is no community", () => {
    render(<BottomTabBar communitySlug={null} />);
    expect(screen.getByRole("link", { name: "semana" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "mis planes" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "proponer" })).toHaveAttribute("href", "/");
  });

  it("marks the active tab as current and leaves the rest unmarked", () => {
    render(<BottomTabBar communitySlug="faro-test-015" active="proponer" />);
    expect(screen.getByRole("link", { name: "proponer" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "semana" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "vos" })).not.toHaveAttribute("aria-current");
  });

  it("marks no tab as current when the page isn't one of the four", () => {
    render(<BottomTabBar communitySlug="faro-test-015" />);
    for (const name of ["semana", "mis planes", "proponer", "vos"]) {
      expect(screen.getByRole("link", { name })).not.toHaveAttribute("aria-current");
    }
  });

  it("shows explorar disabled with a pronto label instead of a link", () => {
    render(<BottomTabBar communitySlug="faro-test-015" />);
    expect(screen.getByText("explorar")).toBeInTheDocument();
    expect(screen.getByText("pronto")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /explorar/ })).not.toBeInTheDocument();
    expect(screen.getByText("explorar").closest("[aria-disabled]")).toHaveAttribute("aria-disabled", "true");
  });
});
