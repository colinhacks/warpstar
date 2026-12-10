import { describe, expect, it } from "vitest";
import { cumulative } from "./history";

describe("cumulative", () => {
  it("runs a total", () => {
    expect(cumulative([1, 0, 2, 3])).toEqual([1, 1, 3, 6]);
  });
});
