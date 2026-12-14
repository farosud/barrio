import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BottomTabBar } from "./bottom-tab-bar";

describe("BottomTabBar", () => {
  it("links semana, planes and proponer into the given community, and vos to /profile", () => {
    render(<BottomTabBar communitySlug="faro-test-015" />);
    expect(screen.getByRole("link", { name: "semana" })).toHaveAttribute("href", "/c/faro-test-015");
    expect(screen.getByRole("link", { name: "planes" })).toHaveAttribute(
      "href",
      "/c/faro-test-015/planes/proximos",
    );
    expect(screen.getByRole("link", { name: "proponer" })).toHaveAttribute("href", "/c/faro-test-015/propose");
    expect(screen.getByRole("link", { name: "vos" })).toHaveAttribute("href", "/profile");
  });

  it("falls back every community link to / when there is no community", () => {
    render(<BottomTabBar communitySlug={null} />);
    expect(screen.getByRole("link", { name: "semana" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "planes" })).toHaveAttribute("href", "/");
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
    for (const name of ["semana", "planes", "proponer", "vos"]) {
      expect(screen.getByRole("link", { name })).not.toHaveAttribute("aria-current");
    }
  });

  it("shows no badge and keeps the plain 'vos' name when nothing is unread", () => {
    render(<BottomTabBar communitySlug="faro-test-021" unreadCount={0} />);
    expect(screen.getByRole("link", { name: "vos" })).toHaveAttribute("href", "/profile");
    expect(screen.queryByTestId("unread-badge")).not.toBeInTheDocument();
  });

  it("shows the unread count on vos, with the count spelled out in the accessible name", () => {
    render(<BottomTabBar communitySlug="faro-test-021" unreadCount={3} />);
    const vos = screen.getByRole("link", { name: "vos, 3 avisos sin leer" });
    expect(vos).toHaveAttribute("href", "/profile");
    expect(screen.getByTestId("unread-badge")).toHaveTextContent("3");
    expect(screen.getByTestId("unread-badge")).toHaveAttribute("aria-hidden", "true");
  });

  it("uses the singular for a single unread notice", () => {
    render(<BottomTabBar communitySlug="faro-test-021" unreadCount={1} />);
    expect(screen.getByRole("link", { name: "vos, 1 aviso sin leer" })).toBeInTheDocument();
  });

  it("caps the visible badge at 9+ while the accessible name keeps the real number", () => {
    render(<BottomTabBar communitySlug="faro-test-021" unreadCount={23} />);
    expect(screen.getByRole("link", { name: "vos, 23 avisos sin leer" })).toBeInTheDocument();
    expect(screen.getByTestId("unread-badge")).toHaveTextContent("9+");
  });

  it("only badges vos, and still marks it current when active", () => {
    render(<BottomTabBar communitySlug="faro-test-021" active="perfil" unreadCount={2} />);
    expect(screen.getAllByTestId("unread-badge")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "vos, 2 avisos sin leer" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "semana" })).not.toHaveAttribute("aria-label");
  });

  it("has exactly four tabs and no explorar until search ships (P1)", () => {
    render(<BottomTabBar communitySlug="faro-test-015" />);
    expect(screen.getAllByRole("link")).toHaveLength(4);
    expect(screen.queryByText("explorar")).not.toBeInTheDocument();
  });

  it("is fixed to the bottom of the screen so it never scrolls away", () => {
    render(<BottomTabBar communitySlug="faro-test-015" />);
    expect(screen.getByRole("navigation", { name: "navegación principal" })).toHaveClass("fixed");
  });

  it("shows a dot and spells out pending approvals on vos when nothing is unread", () => {
    render(<BottomTabBar communitySlug="faro-test-015" pendingApprovals={2} />);
    expect(screen.getByRole("link", { name: "vos, 2 para aprobar" })).toBeInTheDocument();
    expect(screen.getByTestId("approvals-dot")).toBeInTheDocument();
    expect(screen.queryByTestId("unread-badge")).not.toBeInTheDocument();
  });
});
