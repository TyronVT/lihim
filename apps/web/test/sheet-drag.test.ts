import { describe, expect, it } from "vitest";
import { flickMs, rubberBand, shouldClose } from "@/components/sheet-drag";

describe("sheet drag", () => {
  it("closes on a flick, or after 40 % unless the finger goes back up", () => {
    expect(shouldClose(30, 400, 0.8)).toBe(true);
    expect(shouldClose(5, 400, 0.8)).toBe(false);
    expect(shouldClose(170, 400, 0)).toBe(true);
    expect(shouldClose(170, 400, -0.4)).toBe(false);
    expect(shouldClose(100, 400, 0.2)).toBe(false);
  });

  it("leaves at the speed of the finger, within limits", () => {
    expect(flickMs(300, 1.5)).toBe(200);
    expect(flickMs(300, 10)).toBe(80);
    expect(flickMs(600, 0.6)).toBe(320);
  });

  it("gives less and less past an edge, in both directions", () => {
    expect(rubberBand(0, 400)).toBe(0);
    expect(rubberBand(-40, 400)).toBeGreaterThan(-40);
    expect(rubberBand(10_000, 400)).toBeLessThan(100);
    expect(rubberBand(80, 400)).toBeLessThan(2 * rubberBand(40, 400));
  });
});
