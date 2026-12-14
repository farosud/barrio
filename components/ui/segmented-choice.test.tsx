import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { SegmentedChoice } from "./segmented-choice";

function Harness({ initial }: { initial: "everyone" | "scout" | null }) {
  const [value, setValue] = useState<"everyone" | "scout" | null>(initial);
  return (
    <SegmentedChoice
      label="a quién le llega"
      value={value}
      onChange={setValue}
      options={[
        { value: "everyone", label: "mandar a todos", hint: "le llega a toda la comunidad" },
        { value: "scout", label: "scoutear", hint: "pocas personas" },
      ]}
    />
  );
}

describe("SegmentedChoice", () => {
  it("starts with nothing chosen when there is no default", () => {
    render(<Harness initial={null} />);
    for (const button of screen.getAllByRole("button")) expect(button.getAttribute("aria-pressed")).toBe("false");
  });

  it("marks the tapped option as chosen and the other as not", () => {
    render(<Harness initial={null} />);
    fireEvent.click(screen.getByRole("button", { name: /mandar a todos/ }));
    expect(screen.getByRole("button", { name: /mandar a todos/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /scoutear/ }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: /scoutear/ }));
    expect(screen.getByRole("button", { name: /scoutear/ }).getAttribute("aria-pressed")).toBe("true");
  });
});
