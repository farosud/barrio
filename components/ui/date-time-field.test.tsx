import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DateField, TimeField } from "./date-time-field";

describe("DateField", () => {
  it("shows the day in Spanish whatever the native input would show", () => {
    render(<DateField label="día" value="2026-12-20" onChange={() => {}} />);
    expect(screen.getByText("dom 20 dic")).toBeTruthy();
  });

  it("passes the picked YYYY-MM-DD value up", () => {
    const onChange = vi.fn();
    render(<DateField label="día" value="2026-12-20" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("día"), { target: { value: "2026-12-22" } });
    expect(onChange).toHaveBeenCalledWith("2026-12-22");
  });
});

describe("TimeField", () => {
  it("lists 24h quarter-hour slots and keeps an off-grid time", () => {
    render(<TimeField label="hora" value="19:07" onChange={() => {}} />);
    const select = screen.getByLabelText("hora") as HTMLSelectElement;
    expect(select.value).toBe("19:07");
    expect(Array.from(select.options).map((o) => o.value)).toContain("23:45");
    expect(select.options.length).toBe(97);
  });
});
