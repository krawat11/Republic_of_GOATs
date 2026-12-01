import { describe, expect, it } from "vitest";
import { normalise } from "./normalise";

// Same cases as supabase/tests/database/01_schema_and_rls.test.sql
describe("normalise", () => {
  it.each([
    ["  Cristiano  Ronaldo! ", "cristiano ronaldo"],
    ["The Beatles", "beatles"],
    ["Pelé", "pele"],
    ["CR7", "cr7"],
    ["Lord of the Rings", "lord of rings"],
    ["Beyoncé Knowles-Carter", "beyonce knowles carter"],
  ])("%s -> %s", (input, expected) => {
    expect(normalise(input)).toBe(expected);
  });
});
