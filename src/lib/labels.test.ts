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

  it("moves a crowded pair apart around its middle, not all one way", () => {
    expect(spreadLabels([100, 108], 20, 0, 400)).toEqual([94, 114]);
    expect(spreadLabels([100, 100, 100], 20, 0, 400)).toEqual([80, 100, 120]);
  });

  it("spreads a crowd from its middle while leaving a label clear of it alone", () => {
    expect(spreadLabels([10, 100, 104, 300], 20, 0, 400)).toEqual([10, 92, 112, 300]);
  });

  it("keeps a pile at the top edge inside the bounds", () => {
    expect(spreadLabels([0, 2, 1], 20, 0, 200)).toEqual([0, 40, 20]);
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
