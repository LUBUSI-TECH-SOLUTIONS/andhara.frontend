import { expect, test } from "vitest";
import { db, IDS } from "@/test/db";
import { productsSchema } from "./productSchema";

const parseQuantity = (quantity: unknown) =>
  productsSchema.safeParse({
    ...db.products[0],
    purchase_price: "5000",
    product_discount: "0",
    sale_price: "10000",
    vat: "19",
    stock: [{ id_branch: IDS.bogota, quantity }],
  });

test.each([
  ["", "La cantidad es requerida"],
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
