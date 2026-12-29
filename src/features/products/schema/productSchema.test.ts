import { expect, test } from "vitest";
import { db, IDS } from "@/test/db";
import { productsSchema } from "./productSchema";

const parse = (changes: Record<string, unknown>) =>
  productsSchema.safeParse({
    ...db.products[0],
    purchase_price: "5000",
    product_discount: "0",
    sale_price: "10000",
    vat: "19",
    ...changes,
  });

const parseQuantity = (quantity: unknown) => parse({ stock: [{ id_branch: IDS.bogota, quantity }] });

test.each([
  ["", "La cantidad es requerida"],
  ["  ", "La cantidad es requerida"],
  ["-1", "La cantidad no puede ser negativa"],
  [-1, "La cantidad no puede ser negativa"],
  ["1.5", "La cantidad debe ser un número entero"],
  [1.5, "La cantidad debe ser un número entero"],
])("rechaza la cantidad %j", (quantity, message) => {
  const result = parseQuantity(quantity);

  expect(result.error?.issues.map((issue) => issue.message)).toEqual([message]);
});

test.each([
  ["0", 0],
  [0, 0],
  ["12", 12],
])("acepta la cantidad %j como número", (quantity, expected) => {
  expect(parseQuantity(quantity).data?.stock[0].quantity).toBe(expected);
});

test.each([
  ["vat", "", "El IVA es requerido. Escribe 0 si el producto no tiene IVA"],
  ["vat", "  ", "El IVA es requerido. Escribe 0 si el producto no tiene IVA"],
  ["product_discount", "", "El descuento es requerido"],
  ["product_discount", "  ", "El descuento es requerido"],
])("rechaza %s vacío (%j)", (field, value, message) => {
  const result = parse({ [field]: value });

  expect(result.error?.issues.map((issue) => issue.message)).toEqual([message]);
});

test.each(["vat", "product_discount"])("acepta 0 en %s", (field) => {
  expect(parse({ [field]: "0" }).success).toBe(true);
});
