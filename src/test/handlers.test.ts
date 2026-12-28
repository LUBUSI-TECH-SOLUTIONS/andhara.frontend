import { expect, test } from "vitest";

test.each(["/v1/ruta-nueva", "/v2/ruta-nueva"])("bloquea %s en cualquier servidor", async (path) => {
  const response = await fetch(`http://backend.invalid${path}`, { method: "POST" });
  expect(response.status).toBe(501);
});
