import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LiveGoingCount, setLiveGoingCount } from "./live-going-count";

function Count({ serverCount, id }: { serverCount: number; id: string }) {
  return (
    <p data-testid={id}>
      <LiveGoingCount eventId={id} serverCount={serverCount} />
    </p>
  );
}

describe("LiveGoingCount", () => {
  it("shows the server count until an RSVP says otherwise", () => {
    render(<Count id="plan-a" serverCount={2} />);
    expect(screen.getByTestId("plan-a").textContent).toBe("2");
  });

  it("follows the expected count right away, then the server's once it renders a new one", () => {
    const { rerender } = render(<Count id="plan-b" serverCount={2} />);
    act(() => setLiveGoingCount("plan-b", 2, 3));
    expect(screen.getByTestId("plan-b").textContent).toBe("3");

    rerender(<Count id="plan-b" serverCount={4} />);
    expect(screen.getByTestId("plan-b").textContent).toBe("4");
  });

  it("keeps plans apart", () => {
    render(<Count id="plan-c" serverCount={1} />);
    act(() => setLiveGoingCount("plan-other", 1, 9));
    expect(screen.getByTestId("plan-c").textContent).toBe("1");
  });
});
