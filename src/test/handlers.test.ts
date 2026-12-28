import { expect, test } from "vitest";
import type { PurchaseRequest } from "@/features/dashboard/types/purchaseTypes";
import { db, IDS } from "./db";

test.each(["/v1/ruta-nueva", "/v2/ruta-nueva"])("bloquea %s en cualquier servidor", async (path) => {
  const response = await fetch(`http://backend.invalid${path}`, { method: "POST" });
  expect(response.status).toBe(501);
});

const createSale = async (changes: Partial<PurchaseRequest> = {}) => {
  const response = await fetch("http://api.test/v1/purchase/create", {
    method: "POST",
    body: JSON.stringify({
      customer_document: "900000001",
      id_branch: IDS.bogota,
      purchase_duration: 30,
      payment_type: "Efectivo",
      payment_status: "Pago Completado",
      remaining_balance: 0,
      delivery_type: "Recoger en Sede",
      delivery_comment: "",
      delivery_cost: 0,
      products: [{ id_product: IDS.crema, unit_quantity: 1 }],
      ...changes,
    }),
  });
  return { status: response.status, body: await response.json() };
};

// Los rechazos llegan como un 400 con el código original dentro del texto
test.each([
  ["cliente inexistente", { customer_document: "1" }, "404: Customer data is invalid for customer with document 1"],
  ["cliente inactivo", { customer_document: "900000003" }, "400: Customer inactive. Document 900000003"],
  [
    "stock insuficiente",
    { products: [{ id_product: IDS.jabon, unit_quantity: 1 }] },
    `400: Product with id ${IDS.jabon} does not have enough stock`,
  ],
])("rechaza una venta por %s con el formato real", async (_caso, changes, detail) => {
  expect(await createSale(changes)).toEqual({ status: 400, body: { detail } });
  expect(db.purchases).toEqual([]);
});

test("una cantidad inválida responde 422 con una lista en detail", async () => {
  const { status, body } = await createSale({ products: [{ id_product: IDS.crema, unit_quantity: 0 }] });
  expect(status).toBe(422);
  expect(body.detail[0]).toMatchObject({
    loc: ["body", "products", 0, "unit_quantity"],
    msg: "Value error, The quantity must be greater than 0",
  });
});

test("rechaza un saldo negativo", async () => {
  expect(await createSale({ remaining_balance: -1 })).toEqual({
    status: 400,
    body: { detail: "400: Remaining balance cannot be negative" },
  });
  expect(db.purchases).toEqual([]);
});
