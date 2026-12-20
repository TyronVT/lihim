import { expect, it } from "vitest";
import { skeletonRest } from "@/lib/data/hooks";

it("a skeleton that shows stays for 450 ms, and a quick or a slow read does not wait", () => {
  expect(skeletonRest(200)).toBe(0);
  expect(skeletonRest(350)).toBe(400);
  expect(skeletonRest(900)).toBe(0);
});
