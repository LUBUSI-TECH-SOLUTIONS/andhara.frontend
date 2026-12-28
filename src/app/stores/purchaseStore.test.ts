import { expect, test } from "vitest";
import { usePurchaseStore } from "./purchaseStore";

const cart = () => usePurchaseStore.getState();

test("agregar dos veces suma unidades", () => {
  cart().addOrUpdateProduct("a");
  cart().addOrUpdateProduct("a");
  expect(cart().selectedProducts).toEqual([{ id_product: "a", unit_quantity: 2 }]);
});

test("quitar la última unidad elimina el producto", () => {
  cart().addOrUpdateProduct("a");
  cart().removeUnitFromProduct("a");
  expect(cart().selectedProducts).toEqual([]);
});

test("eliminar un producto conserva los demás", () => {
  cart().addOrUpdateProduct("a");
  cart().addOrUpdateProduct("b");
  cart().removeProductCompletely("a");
  expect(cart().selectedProducts).toEqual([{ id_product: "b", unit_quantity: 1 }]);
});
