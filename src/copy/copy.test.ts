import { describe, expect, it } from "vitest";
import * as copy from "./index";

describe("copy", () => {
  it("never calls people citizens", () => {
    const text = JSON.stringify(copy, (_k, v) => (typeof v === "function" ? v("x", 1, 2) : v));
    expect(text.toLowerCase()).not.toContain("citizen");
  });

  it("the Rulebook's voice table matches the formula", () => {
    for (const row of copy.rulebook.formula.table) {
      expect(Math.round(1 + Math.sqrt(row.seconds))).toBe(row.voice);
    }
  });
});
