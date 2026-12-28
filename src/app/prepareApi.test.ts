import { expect, test, vi } from "vitest";
import { prepareApi } from "./prepareApi";

test("en modo simulado inicia la API simulada", async () => {
  const start = vi.fn().mockResolvedValue(undefined);
  expect(await prepareApi({ DEV: true, VITE_MOCK_API: "true" }, start)).toBe(true);
  expect(start).toHaveBeenCalledOnce();
});

test.each([
  { DEV: true },
  { DEV: false, VITE_MOCK_API: "true" },
])("no la inicia con %o", async (env) => {
  const start = vi.fn();
  expect(await prepareApi(env, start)).toBe(false);
  expect(start).not.toHaveBeenCalled();
});

test("si la API simulada no arranca, propaga el error", async () => {
  const start = vi.fn().mockRejectedValue(new Error("sin service worker"));
  await expect(prepareApi({ DEV: true, VITE_MOCK_API: "true" }, start)).rejects.toThrow("sin service worker");
});
