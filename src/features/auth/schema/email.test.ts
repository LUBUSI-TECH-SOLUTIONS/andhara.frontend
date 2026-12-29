import { describe, expect, test } from "vitest";
import { customerEschema } from "@/features/customer/schema/customerSchema";
import { formSchema } from "./authSchema";
import { registerSchema } from "./registerSchema";

describe.each([
  ["acceso", formSchema.shape.email],
  ["cliente", customerEschema.shape.email],
  ["usuario", registerSchema.innerType().shape.email],
])("correo de %s", (_formulario, email) => {
  test.each(["ana@demo.co", "ana@demo.com.co", "ana@demo.com"])("acepta %s", (value) => {
    expect(email.safeParse(value).success).toBe(true);
  });

  test.each(["ana@demo", "ana"])("rechaza %s", (value) => {
    expect(email.safeParse(value).success).toBe(false);
  });
});
