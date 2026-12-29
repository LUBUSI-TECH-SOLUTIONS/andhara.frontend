import { describe, expect, test } from "vitest";
import { db, IDS } from "@/test/db";
import { BRANCHES } from "@/shared/static";
import type { ProductFormValues } from "../schema/productSchema";
import type { Product } from "../types/productTypes";
import { toCreatePayload, toUpdatePayload } from "./productPayload";

const PALMIRA = BRANCHES[2].id_branch;

/** El formulario tal como se abre para editar `product`, con `quantities` cambiadas. */
const toValues = (product: Product, quantities: Record<string, number> = {}): ProductFormValues => ({
  id_product: product.id_product,
  id_supplier: product.id_supplier,
  product_name: product.product_name,
  product_description: product.product_description,
  purchase_price: String(product.purchase_price),
  product_discount: String(product.product_discount),
  sale_price: String(product.sale_price),
  profit_margin: product.profit_margin,
  vat: String(product.vat),
  product_state: product.product_state,
  stock: BRANCHES.map(({ id_branch }) => ({
    id_branch,
    quantity:
      quantities[id_branch] ?? product.stock.find((s) => s.id_branch === id_branch)?.quantity ?? 0,
  })),
});

const fields = {
  id_supplier: expect.any(String),
  product_name: "Crema Demo",
  product_description: "Crema Demo de ejemplo",
  purchase_price: 5000,
  product_discount: 0,
  sale_price: 10000,
  vat: 19,
  product_state: true,
};

describe("toUpdatePayload", () => {
  const crema = () => db.products[0];

  test("sin cambios de stock no envía la clave stock", () => {
    const payload = toUpdatePayload(toValues(crema()), crema());

    expect(payload).not.toHaveProperty("stock");
    // Ni id_product ni profit_margin; los precios, el descuento y el IVA salen como números
    expect(payload).toStrictEqual(fields);
  });

  test("envía solo la sede cuya cantidad cambió", () => {
    const payload = toUpdatePayload(toValues(crema(), { [IDS.bogota]: 9 }), crema());

    expect(payload.stock).toStrictEqual([{ id_branch: IDS.bogota, quantity: 9 }]);
  });

  test("envía una sede que pasa a 0", () => {
    const payload = toUpdatePayload(toValues(crema(), { [IDS.bogota]: 0 }), crema());

    expect(payload.stock).toStrictEqual([{ id_branch: IDS.bogota, quantity: 0 }]);
  });

  test("una sede sin registro cuenta como 0", () => {
    const original = { ...crema(), stock: crema().stock.filter((s) => s.id_branch !== PALMIRA) };

    expect(toUpdatePayload(toValues(original), original)).not.toHaveProperty("stock");
    expect(toUpdatePayload(toValues(original, { [PALMIRA]: 2 }), original).stock).toStrictEqual([
      { id_branch: PALMIRA, quantity: 2 },
    ]);
  });
});

test("toCreatePayload envía las tres sedes, también las que están en 0", () => {
  const payload = toCreatePayload(toValues(db.products[0], { [PALMIRA]: 0 }));

  expect(payload).toStrictEqual({
    ...fields,
    stock: [
      { id_branch: IDS.bogota, quantity: 5 },
      { id_branch: IDS.valledupar, quantity: 3 },
      { id_branch: PALMIRA, quantity: 0 },
    ],
  });
});
