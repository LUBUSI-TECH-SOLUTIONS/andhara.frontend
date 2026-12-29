import { expect, test } from "vitest";
import { purchaseSchema } from "./purchaseSchema";

const valid = {
  purchase_duration: "30",
  payment_type: "Efectivo",
  payment_status: "Pago Completado",
  remaining_balance: "0",
  delivery_type: "Rappi",
  delivery_comment: "",
  delivery_cost: "0",
};
const isValid = (change: object) => purchaseSchema.safeParse({ ...valid, ...change }).success;

test.each(["-1", "0", "1.5", "", "1e2"])("rechaza la duración %j", (v) =>
  expect(isValid({ purchase_duration: v })).toBe(false));

test.each(["-1", "-0.5", "abc"])("rechaza %j en saldo y envío", (v) => {
  expect(isValid({ remaining_balance: v })).toBe(false);
  expect(isValid({ delivery_cost: v })).toBe(false);
});

// Los dos campos son opcionales: vacío equivale a 0
test.each(["", "0", "1500", "1500.5"])("acepta %j en saldo y envío", (v) =>
  expect(isValid({ remaining_balance: v, delivery_cost: v })).toBe(true));
