import { describe, expect, test } from "vitest";
import { customerEschema } from "@/features/customer/schema/customerSchema";

describe("correo de cliente", () => {
  const { email } = customerEschema.shape;

  test.each(["ana@demo.co", "ana@demo.com.co", "ana@demo.com"])("acepta %s", (value) => {
    expect(email.safeParse(value).success).toBe(true);
  });

  test.each(["ana@demo", "ana"])("rechaza %s", (value) => {
    expect(email.safeParse(value).success).toBe(false);
  });
});
