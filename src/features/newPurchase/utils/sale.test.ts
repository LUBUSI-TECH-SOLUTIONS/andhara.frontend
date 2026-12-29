import { expect, test } from "vitest";
import { db, IDS } from "@/test/db";
import { getBranchStock, getSaleTotals } from "./sale";

test("el stock es el de la sede, y 0 si la sede no aparece", () => {
  expect(getBranchStock(db.products[0], IDS.bogota)).toBe(5);
  expect(getBranchStock(db.products[0], "otra-sede")).toBe(0);
  expect(getBranchStock(db.products[0], undefined)).toBe(0);
});

test("suma el IVA de cada producto y el envío, sin aplicar el descuento", () => {
  const products = [
    { ...db.products[0], sale_price: 10000, vat: 19, product_discount: 50 },
    { ...db.products[1], sale_price: 8000, vat: 0 },
  ];
  const selected = [{ id_product: IDS.crema, unit_quantity: 2 }, { id_product: IDS.jabon, unit_quantity: 1 }];
  expect(getSaleTotals(products, selected, 5000))
    .toEqual({ subtotal: 28000, vat: 3800, delivery: 5000, total: 36800 });
});

test("sin IVA informado cuenta como 0", () => {
  const products = [{ ...db.products[0], vat: undefined }];
  expect(getSaleTotals(products, [{ id_product: IDS.crema, unit_quantity: 1 }], 0))
    .toEqual({ subtotal: 10000, vat: 0, delivery: 0, total: 10000 });
});

test("una venta solo con productos sin IVA suma el subtotal y el envío", () => {
  const products = [
    { ...db.products[0], sale_price: 10000, vat: 0 },
    { ...db.products[1], sale_price: 8000, vat: undefined },
  ];
  const selected = [{ id_product: IDS.crema, unit_quantity: 2 }, { id_product: IDS.jabon, unit_quantity: 1 }];
  expect(getSaleTotals(products, selected, 5000))
    .toEqual({ subtotal: 28000, vat: 0, delivery: 5000, total: 33000 });
});
