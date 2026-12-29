import { expect, test } from "vitest";
import { getYearOptions } from "./years";

test("va del año actual a 2022", () => {
  expect(getYearOptions(2026)).toEqual([2026, 2025, 2024, 2023, 2022]);
  expect(getYearOptions()[0]).toBe(new Date().getFullYear());
});
