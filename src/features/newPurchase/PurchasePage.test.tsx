import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { usePurchaseStore } from "@/app/stores/purchaseStore";
import { db, IDS } from "@/test/db";
import { renderApp } from "@/test/renderApp";
import { server } from "@/test/server";

const pick = async (user: UserEvent, label: string, option: string) => {
  await user.click(screen.getByLabelText(label));
  await user.click(await screen.findByRole("option", { name: option }));
};

const selectCustomer = async (user: UserEvent) => {
  await user.type(screen.getByLabelText("Cliente"), "Ana");
  // La búsqueda espera 500 ms antes de consultar
  await user.click(await screen.findByRole("option", { name: /Ana Prueba/ }, { timeout: 4000 }));
};

const fillDetails = async (user: UserEvent) => {
  await user.type(screen.getByLabelText("Duración de Compra (días)"), "30");
  await pick(user, "Tipo de Entrega", "Recoger en Sede");
  await pick(user, "Tipo de pago", "Efectivo");
  await pick(user, "Estado del pago", "Pago Completado");
  await user.type(screen.getByLabelText("Saldo Restante"), "0");
};

const goNext = (user: UserEvent) => user.click(screen.getByRole("button", { name: "Siguiente" }));

const productRow = async (name: string) =>
  within((await screen.findByRole("heading", { name })).closest("tr")!);

const fillSale = async (user: UserEvent): Promise<void> => {
  await selectCustomer(user);
  await fillDetails(user);
  await goNext(user);
  const crema = await productRow("Crema Demo");
  await user.click(crema.getByRole("button", { name: "Aumentar" }));
  await user.click(crema.getByRole("button", { name: "Aumentar" }));
  await goNext(user);
};

test("registra la venta con los datos elegidos", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(db.purchases).toHaveLength(1));
  expect(db.purchases[0]).toEqual({
    customer_document: "900000001",
    id_branch: IDS.bogota,
    purchase_duration: 30,
    payment_type: "Efectivo",
    payment_status: "Pago Completado",
    remaining_balance: 0,
    delivery_type: "Recoger en Sede",
    delivery_comment: "",
    delivery_cost: 0,
    products: [{ id_product: IDS.crema, unit_quantity: 2 }],
  });
  expect(await screen.findByText("Aquí puedes gestionar tus ventas y clientes.")).toBeInTheDocument();
});

test("si el backend rechaza la venta, conserva todo para reintentar", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  server.use(
    http.post("*/v1/purchase/create", () => HttpResponse.json({ detail: "Sin stock" }, { status: 400 })),
  );
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  expect((await screen.findAllByText(/Error al crear la venta|status code 400/)).length).toBeGreaterThan(0);
  expect(screen.getByRole("button", { name: "Crear Venta" })).toBeEnabled();
  expect(usePurchaseStore.getState().selectedProducts).toEqual([{ id_product: IDS.crema, unit_quantity: 2 }]);

  await user.click(screen.getByRole("tab", { name: "Detalle" }));
  expect(screen.getByLabelText("Duración de Compra (días)")).toHaveValue(30);
  expect(screen.getByLabelText("Nombre del Cliente")).toHaveValue("Ana");
});

test("sin cliente no se puede avanzar", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillDetails(user);
  expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled();
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();
  expect(screen.getByRole("tab", { name: "Resumen" })).toBeDisabled();

  await selectCustomer(user);
  expect(screen.getByRole("button", { name: "Siguiente" })).toBeEnabled();
});

test("un producto sin stock no se puede agregar", async () => {
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  await fillDetails(user);
  await goNext(user);
  const jabon = await productRow("Jabón Demo");
  expect(jabon.getByText("Sin Stock")).toBeInTheDocument();
  expect(jabon.getByRole("button", { name: "Aumentar" })).toBeDisabled();
});
