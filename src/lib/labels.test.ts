import { describe, expect, it } from "vitest";
import { shortNames, spreadLabels } from "./labels";

describe("spreadLabels", () => {
  it("leaves labels that are already apart where they are", () => {
    expect(spreadLabels([10, 100, 50], 20, 0, 200)).toEqual([10, 100, 50]);
  });

  it("pushes crowded labels apart, keeping their order", () => {
    const placed = spreadLabels([100, 95, 102], 20, 0, 400);
    const sorted = [...placed].sort((a, b) => a - b);
    expect(sorted[1]! - sorted[0]!).toBeGreaterThanOrEqual(20);
    expect(sorted[2]! - sorted[1]!).toBeGreaterThanOrEqual(20);
    expect(placed[1]).toBeLessThan(placed[0]!);
    expect(placed[0]).toBeLessThan(placed[2]!);
  });

  it("keeps a pile at the bottom edge inside the bounds", () => {
    const placed = spreadLabels([198, 199, 200], 20, 0, 200);
    expect(Math.max(...placed)).toBeLessThanOrEqual(200);
    expect([...placed].sort((a, b) => a - b)).toEqual([160, 180, 200]);
  });
});

describe("shortNames", () => {
  it("drops the owner unless two repos share a name", () => {
    expect(shortNames(["colinhacks/zod", "vercel/next.js", "a/utils", "b/Utils"])).toEqual([
      "zod",
      "next.js",
      "a/utils",
      "b/Utils",
    ]);
  });
});
