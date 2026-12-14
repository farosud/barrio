import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { SwitchCard } from "./switch-card";

function Harness() {
  const [on, setOn] = useState(false);
  return <SwitchCard title="repetir semanal" hint="un solo día" checked={on} onChange={setOn} />;
}

describe("SwitchCard", () => {
  it("flips once when the chip itself is tapped", () => {
    render(<Harness />);
    const toggle = screen.getByRole("switch", { name: "repetir semanal" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
  });

  it("flips once when the card text is tapped", () => {
    render(<Harness />);
    fireEvent.click(screen.getByText("repetir semanal"));
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
  });
});
