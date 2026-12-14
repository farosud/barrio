import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RadioCardGroup } from "./radio-card-group";

const OPTIONS = [
  { value: "juntada", label: "juntada", hint: "se publica al toque" },
  { value: "con_pago", label: "con pago", hint: "solo hosts de confianza", locked: true },
] as const;

describe("RadioCardGroup", () => {
  it("names each row by its title and describes it with the hint", () => {
    render(<RadioCardGroup label="tipo de plan" options={[...OPTIONS]} value="juntada" onChange={() => {}} />);
    const row = screen.getByRole("button", { name: "juntada" });
    expect(row.getAttribute("aria-pressed")).toBe("true");
    expect(row.getAttribute("aria-describedby")).toBeTruthy();
  });

  it("chooses an open row and only reports a tap on a locked one", () => {
    const onChange = vi.fn();
    const onLockedPress = vi.fn();
    render(<RadioCardGroup label="tipo de plan" options={[...OPTIONS]} value={null} onChange={onChange} onLockedPress={onLockedPress} />);
    fireEvent.click(screen.getByRole("button", { name: "juntada" }));
    expect(onChange).toHaveBeenCalledWith("juntada");
    fireEvent.click(screen.getByRole("button", { name: "con pago" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onLockedPress).toHaveBeenCalledWith("con_pago");
    expect(screen.getByRole("button", { name: "con pago" }).getAttribute("aria-disabled")).toBe("true");
  });
});
