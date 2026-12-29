import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import { usePurchaseStore } from "@/app/stores/purchaseStore";
import { CustomerService } from "@/features/customer/services/customerService";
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

/** El texto está visible y es el único aviso. */
const expectToasts = async (text: string) => {
  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(1);
};

const emptySale = { selectedProducts: [], activeTab: "details" };

const pickLuis = async (user: UserEvent) => {
  await user.clear(screen.getByLabelText("Cliente"));
  await user.type(screen.getByLabelText("Cliente"), "Luis");
  await user.click(await screen.findByRole("option", { name: /Luis Ejemplo/ }, { timeout: 4000 }));
};

const changeToLuis = async (user: UserEvent) => {
  await user.click(screen.getByRole("tab", { name: "Detalle" }));
  await pickLuis(user);
};

/** Deja la petición sin respuesta hasta llamar a `respond`. */
const hold = (method: "get" | "post", path: string) => {
  let respond: (response: Response) => void = () => {};
  const response = new Promise<Response>((resolve) => (respond = resolve));
  const requests: Request[] = [];
  server.use(
    http[method](path, ({ request }) => {
      requests.push(request);
      return response;
    }),
  );
  return { respond, requests };
};

const holdSale = () => hold("post", "*/v1/purchase/create");

const STALE_HISTORY = "No se pudo actualizar el historial. Recarga la página antes de repetir la venta";

const expectedSale = {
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
};

test("registra la venta con los datos elegidos", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(db.purchases).toEqual([expectedSale]));
  expect(await screen.findByText("Aquí puedes gestionar tus ventas y clientes.")).toBeInTheDocument();
});

test("si el backend rechaza la venta, se puede reintentar con los mismos datos", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  let rejected = 0;
  server.use(
    http.post(
      "*/v1/purchase/create",
      () => {
        rejected++;
        return HttpResponse.json({ detail: "400: Error creating purchase, please try again" }, { status: 400 });
      },
      { once: true },
    ),
  );
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(rejected).toBe(1));
  await waitFor(() => expect(screen.getByRole("button", { name: "Crear Venta" })).toBeEnabled());
  expect(db.purchases).toEqual([]);

  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(db.purchases).toEqual([expectedSale]));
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

test("un saldo negativo no deja avanzar", async () => {
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  await fillDetails(user);
  await user.clear(screen.getByLabelText("Saldo Restante"));
  await user.type(screen.getByLabelText("Saldo Restante"), "-5000");
  expect(await screen.findByText("El saldo no puede ser negativo")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled();
});

test("sin productos no se puede crear la venta", async () => {
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  await fillDetails(user);
  await user.click(screen.getByRole("tab", { name: "Resumen" }));
  expect(screen.getByRole("button", { name: "Crear Venta" })).toBeDisabled();
});


test("al abrir por URL directa, la venta se confirma con un solo aviso y va al dashboard", async () => {
  const { user, router } = renderApp("/nueva-compra", { history: [] });
  await fillSale(user);
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
  await expectToasts("Venta creada correctamente");
  expect(usePurchaseStore.getState()).toMatchObject(emptySale);
});

test("un doble clic registra una sola venta", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  await user.dblClick(screen.getByRole("button", { name: "Crear Venta" }));
  await screen.findByText("Aquí puedes gestionar tus ventas y clientes.");
  expect(db.purchases).toHaveLength(1);
});

test("un segundo envío mientras se registra la venta no abandona la pantalla", async () => {
  const { user, router } = renderApp("/nueva-compra");
  await fillSale(user);
  const sale = holdSale();
  const form = screen.getByRole("button", { name: "Crear Venta" }).closest("form")!;
  await act(async () => {
    fireEvent.submit(form);
    fireEvent.submit(form);
  });
  await waitFor(() => expect(sale.requests).toHaveLength(1));
  expect(router.state.location.pathname).toBe("/nueva-compra");

  sale.respond(HttpResponse.error());
  await expectToasts("No se pudo conectar con el servidor");
  expect(sale.requests).toHaveLength(1);
  expect(usePurchaseStore.getState().selectedProducts).toHaveLength(1);
});

test("si se cae la conexión, conserva el carrito y pide revisar el historial", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  server.use(http.post("*/v1/purchase/create", () => HttpResponse.error()));
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await expectToasts("No se pudo conectar con el servidor");
  expect(screen.getByText("Revisa el historial del cliente antes de repetir la venta")).toBeInTheDocument();
  expect(usePurchaseStore.getState().selectedProducts).toEqual([{ id_product: IDS.crema, unit_quantity: 2 }]);
});

test("tras un fallo, vuelve a pedir el historial del cliente", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  // La venta queda registrada, pero la respuesta se pierde
  server.use(
    http.post("*/v1/purchase/create", () => {
      db.customers[0].last_purchase!.total_purchase = 47600;
      return HttpResponse.error();
    }),
  );
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  expect(await screen.findByText(/47\.600/)).toBeInTheDocument();
  expect(screen.queryByText(STALE_HISTORY)).not.toBeInTheDocument();
});

test("cancelar vacía el carrito", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  await user.click(screen.getByRole("tab", { name: "Productos" }));
  expect(usePurchaseStore.getState().selectedProducts).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(usePurchaseStore.getState()).toMatchObject(emptySale);
});

test("cambiar de cliente vacía el carrito", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  expect(usePurchaseStore.getState().selectedProducts).toHaveLength(1);
  await changeToLuis(user);
  expect(usePurchaseStore.getState()).toMatchObject(emptySale);
});

test("salir de la pantalla vacía el carrito", async () => {
  const { user, router } = renderApp("/nueva-compra");
  await fillSale(user);
  expect(usePurchaseStore.getState().selectedProducts).toHaveLength(1);
  await act(() => router.navigate("/clientes"));
  expect(usePurchaseStore.getState()).toMatchObject(emptySale);
});

test("no muestra el historial de otro cliente", async () => {
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  expect(await screen.findByText(/Compra del/)).toBeInTheDocument();
  server.use(http.get("*/v1/customer/purchases", () => HttpResponse.error()));
  await pickLuis(user);
  await expectToasts("No se pudo conectar con el servidor");
  expect(screen.queryByText(/Compra del/)).not.toBeInTheDocument();
});

test("una venta confirmada tras salir de la pantalla no mueve al usuario", async () => {
  const { user, router } = renderApp("/nueva-compra");
  await fillSale(user);
  const sale = holdSale();
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await act(() => router.navigate("/clientes"));

  sale.respond(HttpResponse.json({}));
  await expectToasts("Venta creada correctamente");
  expect(router.state.location.pathname).toBe("/clientes");
});

test("una venta confirmada tras cambiar de cliente no abandona la venta nueva", async () => {
  const { user, router } = renderApp("/nueva-compra");
  await fillSale(user);
  const sale = holdSale();
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await changeToLuis(user);

  sale.respond(HttpResponse.json({}));
  await expectToasts("Venta creada correctamente");
  expect(router.state.location.pathname).toBe("/nueva-compra");
  expect(screen.getByLabelText("Duración de Compra (días)")).toHaveValue(30);
});

test("una venta que falla tras cambiar de cliente no trae el historial anterior", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  const sale = holdSale();
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await changeToLuis(user);
  const history = vi.spyOn(CustomerService, "getCustomerPurchase");

  sale.respond(HttpResponse.error());
  // La pantalla decide si recarga el historial antes de que el aviso llegue a verse
  await expectToasts("No se pudo conectar con el servidor");
  expect(history).not.toHaveBeenCalled();
  history.mockRestore();
});

test("si tampoco se puede actualizar el historial, lo conserva y avisa en la pantalla", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  expect(screen.getByText(/Compra del/)).toBeInTheDocument();
  server.use(http.post("*/v1/purchase/create", () => HttpResponse.error()));
  const history = hold("get", "*/v1/customer/purchases");
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(history.requests).toHaveLength(1));
  expect(screen.getByText(/Compra del/)).toBeInTheDocument();

  history.respond(HttpResponse.error());
  expect(await screen.findByText(STALE_HISTORY)).toBeInTheDocument();
  expect(screen.getByText(/Compra del/)).toBeInTheDocument();
  await expectToasts("No se pudo conectar con el servidor");
});

test("el aviso de historial sin actualizar desaparece al cambiar de cliente", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  server.use(
    http.post("*/v1/purchase/create", () => HttpResponse.error()),
    http.get("*/v1/customer/purchases", () => HttpResponse.error(), { once: true }),
  );
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  expect(await screen.findByText(STALE_HISTORY)).toBeInTheDocument();

  await changeToLuis(user);
  expect(screen.queryByText(STALE_HISTORY)).not.toBeInTheDocument();
});

const openProducts = async (user: UserEvent) => {
  await selectCustomer(user);
  await fillDetails(user);
  await goNext(user);
};

test("no permite más unidades que el stock de la sede", async () => {
  const { user } = renderApp("/nueva-compra");
  await openProducts(user);
  const increase = (await productRow("Crema Demo")).getByRole("button", { name: "Aumentar" });
  for (let i = 0; i < 5; i++) await user.click(increase);

  const card = screen.getByRole("heading", { level: 4, name: "Crema Demo" }).closest<HTMLElement>(".flex")!;
  expect(increase).toBeDisabled();
  expect(within(card).getByRole("button", { name: "Aumentar" })).toBeDisabled();
  expect(usePurchaseStore.getState().selectedProducts).toEqual([{ id_product: IDS.crema, unit_quantity: 5 }]);
});

test("un producto que se agotó se puede quitar desde la tabla", async () => {
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  // Estaba en el carrito antes de agotarse
  usePurchaseStore.getState().addOrUpdateProduct(IDS.jabon, 1);
  await fillDetails(user);
  await goNext(user);
  const heading = await screen.findByRole("heading", { level: 2, name: "Jabón Demo" });
  const jabon = within(heading.closest("tr")!);
  await user.click(jabon.getByRole("button", { name: "Disminuir" }));
  expect(usePurchaseStore.getState().selectedProducts).toEqual([]);
});

test("no muestra productos inactivos", async () => {
  db.products[1].product_state = false;
  const { user } = renderApp("/nueva-compra");
  await openProducts(user);
  expect(await screen.findByRole("heading", { name: "Crema Demo" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Jabón Demo" })).not.toBeInTheDocument();
});

/** Cada importe aparece junto a su etiqueta. Los decimales de COP dependen de la versión de Node. */
const expectTotals = (title: string) => {
  const section = within(screen.getByRole("heading", { name: title }).parentElement!);
  for (const [label, amount] of [
    ["Subtotal:", "20\\.000"],
    ["IVA:", "3\\.800"],
    ["Costo de envio:", "5\\.000"],
    ["Total:", "28\\.800"],
  ]) {
    expect(section.getByText(label).parentElement).toHaveTextContent(new RegExp(`\\$ ${amount}(,00)?$`));
  }
};

test("el resumen muestra subtotal, IVA, envío y total", async () => {
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  await fillDetails(user);
  await user.clear(screen.getByLabelText("Costo de Entrega"));
  await user.type(screen.getByLabelText("Costo de Entrega"), "5000");
  await goNext(user);
  const increase = (await productRow("Crema Demo")).getByRole("button", { name: "Aumentar" });
  await user.click(increase);
  await user.click(increase);
  expectTotals("Productos seleccionados");
  await goNext(user);
  expectTotals("Resumen de Costos");
});
