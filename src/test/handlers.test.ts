import { expect, test } from "vitest";
import type { CustomerRequest, CustomerUpdate } from "@/features/customer";
import type { PurchaseRequest } from "@/features/dashboard/types/purchaseTypes";
import type { Product } from "@/features/products";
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

const updateProduct = async (changes: Partial<Product>) => {
  const response = await fetch(`http://api.test/v1/product/update-product/${IDS.crema}`, {
    method: "PUT",
    body: JSON.stringify({ product_name: "Crema Nueva", ...changes }),
  });
  return { status: response.status, body: await response.json() };
};

const stockByBranch = () =>
  Object.fromEntries(db.products[0].stock.map((s) => [s.id_branch, s.quantity]));

test("al editar un producto, el stock enviado se combina por sede", async () => {
  const before = stockByBranch();
  const { status } = await updateProduct({ stock: [{ id_branch: IDS.bogota, quantity: 9 }] });
  expect(status).toBe(200);
  expect(db.products[0].stock).toHaveLength(3);
  expect(stockByBranch()).toEqual({ ...before, [IDS.bogota]: 9 });
});

test("al editar un producto sin stock, ninguna sede cambia", async () => {
  const before = stockByBranch();
  await updateProduct({});
  expect(db.products[0].product_name).toBe("Crema Nueva");
  expect(stockByBranch()).toEqual(before);
});

test("rechaza una lista de stock vacía sin guardar nada", async () => {
  expect(await updateProduct({ stock: [] })).toEqual({
    status: 400,
    body: { detail: "La lista de stock no puede estar vacía." },
  });
  expect(db.products[0].product_name).toBe("Crema Demo");
  expect(db.products[0].stock).toHaveLength(3);
});

const updateCustomer = async (changes: CustomerUpdate) => {
  const response = await fetch("http://api.test/v1/customer/update-customer/900000001", {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
  return { status: response.status, body: await response.json() };
};

test("al editar un cliente, lo que no llega se conserva", async () => {
  const before = structuredClone(db.customers[0]);
  const expected = { ...before, customer_first_name: "Anita" };

  expect(await updateCustomer({ customer_first_name: "Anita" })).toEqual({ status: 200, body: expected });
  expect(db.customers[0]).toEqual(expected);
});

test("al editar un cliente, los diagnósticos enviados reemplazan la lista", async () => {
  const before = structuredClone(db.customers[0]);
  const other = { ...db.diagnoses[0], id_diagnosis: "otro", diagnosis_name: "Otro Demo" };
  db.diagnoses.push(other);

  await updateCustomer({ customer_diagnosis: ["otro"] });

  expect(db.customers[0]).toEqual({ ...before, customer_diagnosis: [other] });
});

test("al editar un cliente, un texto vacío conserva el valor anterior", async () => {
  const before = structuredClone(db.customers[0]);
  const { status } = await updateCustomer({ customer_first_name: "", phone_number: "", email: "", home_address: "" });

  expect(status).toBe(200);
  expect(db.customers[0]).toEqual(before);
});

const createCustomer = async (changes: Partial<CustomerRequest>) => {
  const response = await fetch("http://api.test/v1/customer/create-customer", {
    method: "POST",
    body: JSON.stringify({
      customer_document: "900000009",
      document_type: "CC",
      customer_first_name: "Nora",
      customer_last_name: "Nueva",
      phone_number: "3000000009",
      email: "nora@demo.com",
      home_address: "Calle Falsa 123",
      customer_diagnosis: [IDS.diagnostico],
      customer_state: true,
      id_branch: IDS.bogota,
      ...changes,
    }),
  });
  return { status: response.status, body: await response.json() };
};

test.each([
  ["un teléfono de 9 caracteres", "phone_number", "300000000"],
  ["un teléfono de 11 caracteres", "phone_number", "30000000001"],
  ["un nombre de 101", "customer_first_name", "a".repeat(101)],
  ["un apellido de 101", "customer_last_name", "a".repeat(101)],
])("crear o editar un cliente con %s responde 422 y no guarda", async (_caso, field, value) => {
  const before = structuredClone(db.customers);

  for (const send of [createCustomer, updateCustomer]) {
    const { status, body } = await send({ [field]: value });
    expect(status).toBe(422);
    expect(body.detail[0].loc).toEqual(["body", field]);
  }
  expect(db.customers).toEqual(before);
});

test("crear un cliente sin teléfono responde 422 y no guarda", async () => {
  expect((await createCustomer({ phone_number: "" })).status).toBe(422);
  expect(db.customers).toHaveLength(3);
});

test("acepta un teléfono de 10 caracteres y nombres de 100", async () => {
  const limits = {
    phone_number: "3000000000",
    customer_first_name: "a".repeat(100),
    customer_last_name: "b".repeat(100),
  };

  expect((await createCustomer(limits)).status).toBe(200);
  expect((await updateCustomer(limits)).status).toBe(200);
  expect(db.customers[0]).toMatchObject(limits);
  expect(db.customers[3]).toMatchObject(limits);
});
