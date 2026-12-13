import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InboxBell } from "./inbox-bell";

describe("InboxBell", () => {
  it("links to /avisos with a plain label and no badge when nothing is unread", () => {
    render(<InboxBell unreadCount={0} />);
    expect(screen.getByRole("link", { name: "avisos" })).toHaveAttribute("href", "/avisos");
    expect(screen.queryByTestId("bell-badge")).not.toBeInTheDocument();
  });

  it("spells the unread count out in the accessible name and shows it as a badge", () => {
    render(<InboxBell unreadCount={3} />);
    expect(screen.getByRole("link", { name: "avisos, 3 avisos sin leer" })).toHaveAttribute("href", "/avisos");
    expect(screen.getByTestId("bell-badge")).toHaveTextContent("3");
    expect(screen.getByTestId("bell-badge")).toHaveAttribute("aria-hidden", "true");
  });

  it("caps the visible badge at 9+ while the accessible name keeps the real number", () => {
    render(<InboxBell unreadCount={14} />);
    expect(screen.getByRole("link", { name: "avisos, 14 avisos sin leer" })).toBeInTheDocument();
    expect(screen.getByTestId("bell-badge")).toHaveTextContent("9+");
  });
});
