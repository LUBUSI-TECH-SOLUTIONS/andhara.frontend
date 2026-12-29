import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { db, IDS } from "@/test/db";
import { server } from "@/test/server";
import { usePurchaseStore } from "./purchaseStore";

const cart = () => usePurchaseStore.getState();

test("agregar dos veces suma unidades", () => {
  cart().addOrUpdateProduct("a", 5);
  cart().addOrUpdateProduct("a", 5);
  expect(cart().selectedProducts).toEqual([{ id_product: "a", unit_quantity: 2 }]);
});

test("no agrega más unidades que el máximo", () => {
  cart().addOrUpdateProduct("sin-stock", 0);
  cart().addOrUpdateProduct("a", 1);
  cart().addOrUpdateProduct("a", 1);
  expect(cart().selectedProducts).toEqual([{ id_product: "a", unit_quantity: 1 }]);
});

test("si el máximo baja, no suma ni recorta lo que ya hay en el carrito", () => {
  cart().addOrUpdateProduct("a", 5);
  cart().addOrUpdateProduct("a", 5);
  cart().addOrUpdateProduct("a", 1);
  expect(cart().selectedProducts).toEqual([{ id_product: "a", unit_quantity: 2 }]);
});

test("quitar la última unidad elimina el producto", () => {
  cart().addOrUpdateProduct("a", 5);
  cart().removeUnitFromProduct("a");
  expect(cart().selectedProducts).toEqual([]);
});

test("eliminar un producto conserva los demás", () => {
  cart().addOrUpdateProduct("a", 5);
  cart().addOrUpdateProduct("b", 5);
  cart().removeProductCompletely("a");
  expect(cart().selectedProducts).toEqual([{ id_product: "b", unit_quantity: 1 }]);
});

const sale = {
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
};

test("reiniciar la venta vacía el carrito y vuelve al detalle", () => {
  cart().addOrUpdateProduct("a", 5);
  cart().setActiveTab("summary");
  cart().resetSale();
  expect(cart()).toMatchObject({ selectedProducts: [], activeTab: "details" });
});

test("mientras se registra una venta no se envía otra", async () => {
  await Promise.all([cart().createPurchase(sale), cart().createPurchase(sale)]);
  expect(db.purchases).toHaveLength(1);
});

test("un fallo se propaga con el motivo y conserva el carrito", async () => {
  server.use(http.post("*/v1/purchase/create", () => HttpResponse.error()));
  cart().addOrUpdateProduct("a", 5);
  await expect(cart().createPurchase(sale)).rejects.toMatchObject({
    name: "ApiError",
    message: "No se pudo conectar con el servidor",
  });
  expect(cart().selectedProducts).toHaveLength(1);
  expect(cart().isLoading).toBe(false);
});

test("al confirmarse una venta no vacía un carrito posterior", async () => {
  cart().addOrUpdateProduct(IDS.crema, 5);
  const pending = cart().createPurchase({ ...sale, products: cart().selectedProducts });
  cart().resetSale();
  cart().addOrUpdateProduct("b", 5);
  await pending;
  expect(cart().selectedProducts).toEqual([{ id_product: "b", unit_quantity: 1 }]);
});
