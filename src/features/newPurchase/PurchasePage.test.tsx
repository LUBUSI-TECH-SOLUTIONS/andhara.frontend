import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import apiClient from "@/app/apiClient";
import { queryClient } from "@/app/queryClient";
import { usePurchaseStore } from "@/app/stores/purchaseStore";
import { seedCustomer } from "@/features/customer";
import { formaterDate } from "@/lib/utils";
import { db, findBranch, IDS } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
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

/** Anota la URL de cada petición y deja que la atienda la API simulada. */
const recordUrls = (path: string) => {
  const urls: string[] = [];
  server.use(http.get(path, ({ request }) => void urls.push(request.url)));
  return urls;
};

/** Espera a que no quede ninguna consulta en curso. */
const waitForQueries = () => waitFor(() => expect(queryClient.isFetching()).toBe(0));

const expectNoToasts = () => expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(0);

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
  expect(router.state.location.pathname).toBe("/nueva-compra/900000001");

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
  // Luis es de otra sede, pero no es una sede que haya cambiado
  expectNoToasts();
});

test("salir de la pantalla vacía el carrito", async () => {
  const { user, router } = renderApp("/nueva-compra");
  await fillSale(user);
  expect(usePurchaseStore.getState().selectedProducts).toHaveLength(1);
  await act(() => router.navigate("/clientes"));
  expect(usePurchaseStore.getState()).toMatchObject(emptySale);
});

test("no muestra el historial de otro cliente", async () => {
  db.customers[1].last_purchase = { ...db.customers[0].last_purchase!, id_purchase: "compra-2", total_purchase: 23800 };
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  expect(await screen.findByText(/Compra del/)).toBeInTheDocument();
  server.use(http.get("*/v1/customer/purchases", () => HttpResponse.error(), { once: true }));
  await pickLuis(user);
  expect(await screen.findByText("No se pudo conectar con el servidor")).toBeInTheDocument();
  expect(screen.queryByText(/Compra del/)).not.toBeInTheDocument();
  expectNoToasts();

  await user.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByText(/Compra del/)).toBeInTheDocument();
  expect(screen.getByText(/23\.800/)).toBeInTheDocument();
  expect(screen.queryByText("No se pudo conectar con el servidor")).not.toBeInTheDocument();
  // Reintentar no envía el formulario
  expect(db.purchases).toEqual([]);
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
  expect(router.state.location.pathname).toBe("/nueva-compra/900000002");
  expect(screen.getByLabelText("Duración de Compra (días)")).toHaveValue(30);
});

test("una venta que falla tras cambiar de cliente no trae el historial anterior", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  const sale = holdSale();
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await changeToLuis(user);
  const history = recordUrls("*/v1/customer/purchases");

  sale.respond(HttpResponse.error());
  await expectToasts("No se pudo conectar con el servidor");
  await waitForQueries();
  expect(history.filter((url) => url.includes("document=900000001"))).toEqual([]);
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

test("la primera carga del historial no se confunde con no tener compras", async () => {
  const history = hold("get", "*/v1/customer/purchases");
  renderApp("/nueva-compra/900000001");
  expect(await screen.findByText("Cargando el historial…")).toHaveRole("status");

  history.respond(HttpResponse.json({ historical_purchases: 0, purchases: [] }));
  await waitFor(() => expect(screen.queryByText("Cargando el historial…")).not.toBeInTheDocument());
});

test("tras un fallo, avisa que las compras en pantalla se están actualizando", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  expect(await screen.findByText(/Compra del/)).toBeInTheDocument();
  expect(screen.queryByText("Actualizando el historial…")).not.toBeInTheDocument();
  server.use(http.post("*/v1/purchase/create", () => HttpResponse.error()));
  const history = hold("get", "*/v1/customer/purchases");
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));

  expect(await screen.findByText("Actualizando el historial…")).toHaveRole("status");
  expect(screen.getByText(/Compra del/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Crear Venta" })).toBeEnabled();

  const purchase = { ...db.customers[0].last_purchase!, total_purchase: 47600 };
  history.respond(HttpResponse.json({ historical_purchases: 47600, purchases: [purchase] }));
  expect(await screen.findByText(/47\.600/)).toBeInTheDocument();
  expect(screen.queryByText("Actualizando el historial…")).not.toBeInTheDocument();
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

test("si no se pueden cargar los productos, dice el motivo y permite reintentar", async () => {
  server.use(http.get("*/v1/product/products", () => HttpResponse.error(), { once: true }));
  const { user } = renderApp("/nueva-compra");
  await openProducts(user);
  expect(await screen.findByText("No se pudo conectar con el servidor")).toBeInTheDocument();
  expect(screen.queryByText("No hay productos disponibles")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByRole("heading", { name: "Crema Demo" })).toBeInTheDocument();
  expect(screen.queryByText("No se pudo conectar con el servidor")).not.toBeInTheDocument();
});

test("volver a la pestaña Productos trae el stock actual", async () => {
  const { user } = renderApp("/nueva-compra");
  await openProducts(user);
  expect((await productRow("Crema Demo")).getByText("5")).toBeInTheDocument();

  db.products[0].stock.find((s) => s.id_branch === IDS.bogota)!.quantity = 2;
  await user.click(screen.getByRole("tab", { name: "Detalle" }));
  await user.click(screen.getByRole("tab", { name: "Productos" }));

  const crema = await productRow("Crema Demo");
  expect(await crema.findByText("2")).toBeInTheDocument();
});

test("el resumen conserva los precios aunque el carrito espere más de 5 minutos", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  // Solo se simulan los temporizadores mientras pasa el tiempo; user-event necesita los reales
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Detalle" }));
    await act(async () => {
      vi.advanceTimersByTime(6 * 60 * 1000);
    });
  } finally {
    vi.useRealTimers();
  }

  // La nueva consulta queda sin respuesta: los precios solo pueden salir de lo ya cargado
  const products = hold("get", "*/v1/product/products");
  await user.click(screen.getByRole("tab", { name: "Resumen" }));
  await waitFor(() => expect(products.requests).toHaveLength(1));
  const costs = within(screen.getByRole("heading", { name: "Resumen de Costos" }).parentElement!);
  expect(costs.getByText("Total:").parentElement).toHaveTextContent(/\$ 23\.800(,00)?$/);
});

test("actualizar los productos tras una venta no la retrasa ni borra los precios si falla", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  server.use(http.post("*/v1/purchase/create", () => HttpResponse.error()));
  const products = hold("get", "*/v1/product/products");
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(products.requests).toHaveLength(1));
  // La lista sigue sin respuesta y la venta ya terminó
  await expectToasts("No se pudo conectar con el servidor");
  expect(screen.getByRole("button", { name: "Crear Venta" })).toBeEnabled();

  products.respond(HttpResponse.json({}, { status: 500 }));
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  await expectToasts("No se pudo conectar con el servidor");
  const costs = within(screen.getByRole("heading", { name: "Resumen de Costos" }).parentElement!);
  expect(costs.getByText("Total:").parentElement).toHaveTextContent(/\$ 23\.800(,00)?$/);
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

test("carga el cliente a partir de la URL", async () => {
  renderApp("/nueva-compra/900000001", { history: [] });
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
});

test("elegir otro cliente actualiza la URL y conserva el formulario", async () => {
  const { user, router } = renderApp("/nueva-compra/900000002");
  await screen.findByText(/Nueva Venta Luis Ejemplo/);
  await fillDetails(user);
  await selectCustomer(user);
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/nueva-compra/900000001");
  expect(screen.getByLabelText("Duración de Compra (días)")).toHaveValue(30);
});

test.each([
  ["sin cliente", "/nueva-compra", []],
  ["con otro cliente", "/nueva-compra/900000002", ["900000002"]],
])("elegir un cliente en la búsqueda no hace otra consulta: %s", async (_, path, initial) => {
  const searches: (string | null)[] = [];
  server.use(
    http.get("*/v1/customer/customers", ({ request }) => {
      // Sin respuesta propia: atiende la API simulada
      searches.push(new URL(request.url).searchParams.get("search"));
    }),
  );
  const { user, router } = renderApp(path);
  if (initial.length) await screen.findByText(/Nueva Venta Luis Ejemplo/);
  await selectCustomer(user);
  await waitFor(() => expect(router.state.location.pathname).toBe("/nueva-compra/900000001"));
  expect(await screen.findByText(/Compra del/)).toBeInTheDocument();
  expect(searches).toEqual([...initial, "Ana"]);
});

test.each([
  ["900000003", "El cliente está inactivo y no se le puede registrar una venta"],
  ["999999999", "No se encontró un cliente con el documento 999999999"],
])("la URL con el cliente %s muestra un aviso", async (document, message) => {
  renderApp(`/nueva-compra/${document}`);
  await expectToasts(message);
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();
});

test("si no se puede consultar el cliente de la URL, muestra el motivo", async () => {
  server.use(http.get("*/v1/customer/customers", () => HttpResponse.error()));
  renderApp("/nueva-compra/900000001");
  await expectToasts("No se pudo conectar con el servidor");
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();
});

test("encuentra al cliente aunque otro documento lo contenga", async () => {
  db.customers.unshift({ ...db.customers[1], customer_document: "9000000010" });
  renderApp("/nueva-compra/900000001");
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
});

test("una URL sin resultado no deja la venta del cliente anterior", async () => {
  const { router } = renderApp("/nueva-compra/900000001");
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await act(() => router.navigate("/nueva-compra/999999999"));
  await expectToasts("No se encontró un cliente con el documento 999999999");
  expect(screen.queryByText(/Nueva Venta Ana Prueba/)).not.toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();
});

test.each(["/nueva-compra/900000002", "/clientes"])(
  "ignora al cliente de la URL si responde tras ir a %s",
  async (path) => {
    const ana = delay("*/v1/customer/customers", "search=900000001");
    const { router } = renderApp("/nueva-compra/900000001");
    await waitFor(() => expect(ana.requests).toHaveLength(1));
    await act(() => router.navigate(path));
    const shown = path === "/clientes" ? "900000002" : "Nueva Venta Luis Ejemplo";
    await screen.findByText(shown);

    await ana.release();
    expect(screen.getByText(shown)).toBeInTheDocument();
    expect(screen.queryByText(/Nueva Venta Ana/)).not.toBeInTheDocument();
    expectNoToasts();
  },
);

test("muestra los resultados de la última búsqueda", async () => {
  const ana = delay("*/v1/customer/customers", "search=Ana");
  const { user } = renderApp("/nueva-compra");
  await user.type(screen.getByLabelText("Cliente"), "Ana");
  await waitFor(() => expect(ana.requests).toHaveLength(1));
  await user.clear(screen.getByLabelText("Cliente"));
  await user.type(screen.getByLabelText("Cliente"), "Luis");
  expect(await screen.findByRole("option", { name: /Luis Ejemplo/ })).toBeInTheDocument();

  await ana.release();
  expect(screen.getByRole("option", { name: /Luis Ejemplo/ })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: /Ana Prueba/ })).not.toBeInTheDocument();
});

test("buscar en Nueva venta no hereda la página ni la sede de Clientes", async () => {
  for (let i = 1; i <= 5; i++) db.customers.push({ ...db.customers[1], customer_document: `91000000${i}` });
  const { user, router } = renderApp("/clientes");
  await customerRow("900000001");
  await user.click(screen.getAllByRole("combobox")[0]);
  await user.click(await screen.findByRole("option", { name: "Sede Valledupar" }));
  await waitFor(() => expect(screen.queryByText("900000001")).not.toBeInTheDocument());
  await customerRow("900000002");
  await user.click(screen.getByRole("button", { name: "Siguiente" }));
  await customerRow("910000005");

  await act(() => router.navigate("/nueva-compra"));
  const searches = recordUrls("*/v1/customer/customers");
  await selectCustomer(user);
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
  expect(searches).toHaveLength(1);
  expect(Object.fromEntries(new URL(searches[0]).searchParams)).toEqual({ search: "Ana", skip: "0", limit: "20" });

  // Tampoco deja su búsqueda en Clientes
  await act(() => router.navigate("/clientes"));
  expect(await screen.findByPlaceholderText("Buscar clientes...")).toHaveValue("");
});

const nextTick = () => new Promise((resolve) => setTimeout(resolve));

/**
 * Retiene las peticiones cuya URL contiene `match`. `release` las responde, con la API simulada
 * si no se indica otra cosa, y espera a que la app termine de procesarlas.
 */
const delay = (path: string, match: string) => {
  let respond: (response?: Response) => void = () => {};
  const held = new Promise<Response | undefined>((resolve) => (respond = resolve));
  const requests: Request[] = [];
  server.use(
    http.get(path, async ({ request }) => {
      if (!request.url.includes(match)) return;
      requests.push(request);
      return held;
    }),
  );
  // Una prueba puede retener varias peticiones: todas comparten el mismo espía
  const client = vi.isMockFunction(apiClient.request)
    ? vi.mocked(apiClient.request)
    : vi.spyOn(apiClient, "request");
  onTestFinished(() => client.mockRestore());

  const release = async (response?: Response) => {
    const answers = client.mock.calls.flatMap(([{ url, params }], call) =>
      `${url}?${new URLSearchParams(params)}`.includes(match) ? [client.mock.results[call].value] : [],
    );
    expect(answers).not.toHaveLength(0);
    respond(response);
    await act(async () => {
      await Promise.allSettled(answers);
      // TanStack Query avisa a la pantalla en un temporizador posterior a la respuesta
      await nextTick();
      await nextTick();
    });
  };
  return { release, requests };
};

/** Espera a que la tabla termine de cargar: mientras tanto se vuelve a dibujar. */
const customerRow = async (document: string) => {
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Nuevo cliente" })).toBeEnabled();
    expect(screen.getByText(document)).toBeInTheDocument();
  });
  return within(screen.getByText(document).closest("tr")!);
};

test.each(["antes", "después"])(
  "una hoja de historial pendiente no cambia el cliente de la venta: Ana carga %s",
  async (order) => {
    const history = delay("*/v1/customer/purchases", "900000002");
    const { user, router } = renderApp("/clientes");
    const luis = await customerRow("900000002");
    const ana = order === "después" ? delay("*/v1/customer/customers", "search=900000001") : null;

    await user.click(luis.getByRole("button", { name: "No registrado" }));
    await waitFor(() => expect(history.requests).toHaveLength(1));
    await act(() => router.navigate("/nueva-compra/900000001"));
    if (!ana) await screen.findByText(/Nueva Venta Ana Prueba/);

    await history.release();
    await ana?.release();
    expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
    expect(await screen.findByText(/Compra del/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await fillDetails(user);
    await goNext(user);
    const crema = await productRow("Crema Demo");
    await user.click(crema.getByRole("button", { name: "Aumentar" }));
    await goNext(user);
    await user.click(screen.getByRole("button", { name: "Crear Venta" }));
    await waitFor(() => expect(db.purchases).toHaveLength(1));
    expect(db.purchases[0].customer_document).toBe("900000001");
  },
);

test("un historial que llega tras salir de Clientes no abre la hoja al volver", async () => {
  const history = delay("*/v1/customer/purchases", "900000002");
  const { user, router } = renderApp("/clientes");
  await user.click((await customerRow("900000002")).getByRole("button", { name: "No registrado" }));
  await waitFor(() => expect(history.requests).toHaveLength(1));
  await act(() => router.navigate("/dashboard"));
  await history.release();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await act(() => router.navigate("/clientes"));
  await screen.findByText("900000002");
  expect(screen.queryByRole("dialog", { name: "Compras realizadas" })).not.toBeInTheDocument();
});

test("con otro cliente en la URL no se puede registrar la venta", async () => {
  const { user, router } = renderApp("/nueva-compra/900000001");
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await fillDetails(user);
  await addCrema(user);
  await goNext(user);
  const form = screen.getByRole("button", { name: "Crear Venta" }).closest("form")!;
  const sale = holdSale();
  const luis = delay("*/v1/customer/customers", "search=900000002");

  await act(() => router.navigate("/nueva-compra/900000002"));
  await waitFor(() => expect(luis.requests).toHaveLength(1));
  await act(async () => {
    fireEvent.submit(form);
  });
  expect(screen.queryByText(/Nueva Venta Ana/)).not.toBeInTheDocument();
  expect(screen.queryByDisplayValue("Ana")).not.toBeInTheDocument();
  expect(screen.queryByText(/Compra del/)).not.toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();
  expect(screen.getByRole("tab", { name: "Resumen" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled();
  expect(usePurchaseStore.getState()).toMatchObject(emptySale);

  await luis.release();
  expect(await screen.findByText(/Nueva Venta Luis Ejemplo/)).toBeInTheDocument();
  expect(usePurchaseStore.getState()).toMatchObject(emptySale);
  expect(sale.requests).toHaveLength(0);
});

test("un cliente que quedó inactivo desde la última visita tampoco puede comprar", async () => {
  const { router } = renderApp("/nueva-compra/900000001");
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await act(() => router.navigate("/clientes"));
  db.customers[0].customer_state = false;

  await act(() => router.navigate("/nueva-compra/900000001"));
  await expectToasts("El cliente está inactivo y no se le puede registrar una venta");
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();
  expect(screen.getByRole("tab", { name: "Resumen" })).toBeDisabled();
  expect(screen.queryByText(/Nueva Venta Ana/)).not.toBeInTheDocument();
});

const NO_BRANCH = "El cliente no tiene sede. Asígnale una en Clientes para registrar la venta";

const expectNoSale = () => {
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();
  expect(screen.getByRole("tab", { name: "Resumen" })).toBeDisabled();
  expect(screen.queryByText(/Nueva Venta Ana/)).not.toBeInTheDocument();
};

test("a un cliente sin sede abierto por URL no se le puede vender", async () => {
  db.customers[0].branch = null;
  const { user } = renderApp("/nueva-compra/900000001");
  await expectToasts(NO_BRANCH);
  expectNoSale();

  // Con los demás datos completos tampoco se puede avanzar ni enviar
  await fillDetails(user);
  expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled();
  const sale = holdSale();
  await act(async () => {
    fireEvent.submit(screen.getByLabelText("Cliente").closest("form")!);
  });
  expect(sale.requests).toHaveLength(0);
});

test("un cliente sin sede aparece en la búsqueda y, al elegirlo, se explica por qué no puede comprar", async () => {
  db.customers[0].branch = null;
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  await expectToasts(NO_BRANCH);
  expectNoSale();
});

test("si el cliente quedó sin sede desde la última visita, no conserva la venta", async () => {
  const { user, router } = renderApp("/nueva-compra/900000001");
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await addCrema(user);
  await act(() => router.navigate("/clientes"));
  db.customers[0].branch = null;

  await act(() => router.navigate("/nueva-compra/900000001"));
  await expectToasts(NO_BRANCH);
  expectNoSale();
  expect(usePurchaseStore.getState()).toMatchObject(emptySale);
});

const addCrema = async (user: UserEvent) => {
  await user.click(screen.getByRole("tab", { name: "Productos" }));
  await user.click((await productRow("Crema Demo")).getByRole("button", { name: "Aumentar" }));
};

const sellCrema = async (user: UserEvent) => {
  await fillDetails(user);
  await addCrema(user);
  await goNext(user);
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(db.purchases).toHaveLength(1));
};

test("volver a entrar usa la sede actual del cliente", async () => {
  const { user, router } = renderApp("/nueva-compra/900000001");
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await act(() => router.navigate("/clientes"));
  db.customers[0].branch = findBranch(IDS.valledupar);
  const ana = delay("*/v1/customer/customers", "search=900000001");

  await act(() => router.navigate("/nueva-compra/900000001"));
  await waitFor(() => expect(ana.requests).toHaveLength(1));
  // Mientras tanto no sirve lo cargado en la visita anterior
  expect(screen.queryByText(/Nueva Venta Ana/)).not.toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();

  await ana.release();
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await sellCrema(user);
  expect(db.purchases[0]).toMatchObject({ customer_document: "900000001", id_branch: IDS.valledupar });
});

test("volver por la URL a un cliente elegido en la búsqueda usa su sede actual", async () => {
  const { user, router } = renderApp("/nueva-compra");
  await selectCustomer(user);
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await act(() => router.navigate("/nueva-compra/900000002"));
  await screen.findByText(/Nueva Venta Luis Ejemplo/);
  db.customers[0].branch = findBranch(IDS.valledupar);

  await act(() => router.navigate("/nueva-compra/900000001"));
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await sellCrema(user);
  expect(db.purchases[0]).toMatchObject({ customer_document: "900000001", id_branch: IDS.valledupar });
});

test("elegir a otro y volver por la URL al primero usa su sede actual", async () => {
  const { user, router } = renderApp("/nueva-compra/900000002");
  await screen.findByText(/Nueva Venta Luis Ejemplo/);
  await selectCustomer(user);
  await screen.findByText(/Nueva Venta Ana Prueba/);
  // Luis es también la URL desde la que se eligió a Ana
  await act(() => router.navigate("/nueva-compra/900000002"));
  await screen.findByText(/Nueva Venta Luis Ejemplo/);
  db.customers[0].branch = findBranch(IDS.valledupar);

  await act(() => router.navigate("/nueva-compra/900000001"));
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await sellCrema(user);
  expect(db.purchases[0]).toMatchObject({ customer_document: "900000001", id_branch: IDS.valledupar });
});

test("mientras se consulta al cliente no se puede avanzar", async () => {
  const ana = delay("*/v1/customer/customers", "search=900000001");
  renderApp("/nueva-compra/900000001");
  await waitFor(() => expect(ana.requests).toHaveLength(1));
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();
  expect(screen.getByRole("tab", { name: "Resumen" })).toBeDisabled();
  expectNoToasts();

  await ana.release();
  await screen.findByText(/Nueva Venta Ana Prueba/);
  expect(screen.getByRole("tab", { name: "Productos" })).toBeEnabled();
});

test.each([
  ["Luis primero", ["luis", "ana"]],
  ["Ana primero", ["ana", "luis"]],
] as const)("con Ana, Luis y Ana, y respuestas en desorden, manda la URL: %s", async (_, order) => {
  const held = {
    ana: delay("*/v1/customer/customers", "search=900000001"),
    luis: delay("*/v1/customer/customers", "search=900000002"),
  };
  const { router } = renderApp("/nueva-compra/900000001");
  await waitFor(() => expect(held.ana.requests).toHaveLength(1));
  await act(() => router.navigate("/nueva-compra/900000002"));
  await waitFor(() => expect(held.luis.requests).toHaveLength(1));
  await act(() => router.navigate("/nueva-compra/900000001"));

  for (const name of order) {
    await held[name].release();
    expect(screen.queryByText(/Nueva Venta Luis/)).not.toBeInTheDocument();
  }
  expect(await screen.findByText("Nueva Venta Ana Prueba")).toBeInTheDocument();
  expect(await screen.findByText(/Compra del/)).toBeInTheDocument();
  expectNoToasts();
});

const BRANCH_CHANGED = "La sede del cliente cambió. Elige de nuevo los productos";

test("si cambia la sede durante la venta, vacía el carrito y avisa", async () => {
  const { user } = renderApp("/nueva-compra/900000001");
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await addCrema(user);
  expect(usePurchaseStore.getState().selectedProducts).toHaveLength(1);

  act(() => void seedCustomer({ ...db.customers[0], branch: findBranch(IDS.valledupar) }));

  await expectToasts(BRANCH_CHANGED);
  expect(usePurchaseStore.getState()).toMatchObject(emptySale);
});

test("una respuesta atrasada no reemplaza al cliente recién elegido", async () => {
  const outdated = structuredClone(db.customers[0]);
  const ana = delay("*/v1/customer/customers", "search=900000001");
  const { user } = renderApp("/nueva-compra/900000001");
  await waitFor(() => expect(ana.requests).toHaveLength(1));
  db.customers[0].branch = findBranch(IDS.valledupar);
  await selectCustomer(user);
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await fillDetails(user);
  await addCrema(user);

  await ana.release(HttpResponse.json([outdated]));
  expectNoToasts();
  expect(screen.getByText("Productos Disponibles en Sede Valledupar")).toBeInTheDocument();
  expect(usePurchaseStore.getState().selectedProducts).toHaveLength(1);

  await goNext(user);
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(db.purchases).toHaveLength(1));
  expect(db.purchases[0]).toMatchObject({ customer_document: "900000001", id_branch: IDS.valledupar });
});

test("si cambia la sede mientras se registra la venta, solo avisa que se creó", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  const sale = holdSale();
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(sale.requests).toHaveLength(1));

  act(() => void seedCustomer({ ...db.customers[0], branch: findBranch(IDS.valledupar) }));
  await waitFor(() => expect(usePurchaseStore.getState()).toMatchObject(emptySale));
  expectNoToasts();

  sale.respond(HttpResponse.json({}));
  await expectToasts("Venta creada correctamente");
  expect(sale.requests).toHaveLength(1);
  expect(await sale.requests[0].json()).toEqual(expectedSale);
});

test("si cambia la sede con el carrito vacío, no avisa", async () => {
  const { user } = renderApp("/nueva-compra/900000001");
  await screen.findByText(/Nueva Venta Ana Prueba/);

  act(() => void seedCustomer({ ...db.customers[0], branch: findBranch(IDS.valledupar) }));

  await user.click(screen.getByRole("tab", { name: "Productos" }));
  expect(await screen.findByText("Productos Disponibles en Sede Valledupar")).toBeInTheDocument();
  expectNoToasts();
});

test("si cambia otro dato del cliente, conserva el carrito", async () => {
  const { user } = renderApp("/nueva-compra/900000001");
  await screen.findByText(/Nueva Venta Ana Prueba/);
  await addCrema(user);
  const cart = usePurchaseStore.getState().selectedProducts;

  act(() => void seedCustomer({ ...db.customers[0], customer_first_name: "Anita" }));

  expect(await screen.findByText("Nueva Venta Anita Prueba")).toBeInTheDocument();
  expect(usePurchaseStore.getState().selectedProducts).toBe(cart);
  expect(cart).toHaveLength(1);
  expectNoToasts();
});

test("cambiar de pestaña no vuelve a consultar al cliente", async () => {
  const urls = recordUrls("*/v1/customer/customers");
  const { user } = renderApp("/nueva-compra/900000001");
  await screen.findByText(/Nueva Venta Ana Prueba/);
  for (const name of ["Productos", "Resumen", "Detalle"]) {
    await user.click(screen.getByRole("tab", { name }));
    expect(screen.getByText("Nueva Venta Ana Prueba")).toBeInTheDocument();
  }
  await waitForQueries();
  expect(urls.filter((url) => url.includes("search=900000001"))).toHaveLength(1);
});

test("elegir un cliente en la búsqueda no agrega una página al historial", async () => {
  const { user, router } = renderApp("/nueva-compra");
  await selectCustomer(user);
  await waitFor(() => expect(router.state.location.pathname).toBe("/nueva-compra/900000001"));
  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe("/dashboard");
});

const fillPersonalFields = async (user: UserEvent) => {
  await user.type(screen.getByLabelText("Saldo Restante"), "5000");
  await user.type(screen.getByLabelText("Comentario de Entrega"), "Dejar en portería");
};

test("cambiar de un cliente a otro borra el saldo y el comentario de entrega", async () => {
  const { user } = renderApp("/nueva-compra/900000002");
  await screen.findByText(/Nueva Venta Luis Ejemplo/);
  await user.type(screen.getByLabelText("Duración de Compra (días)"), "30");
  await fillPersonalFields(user);

  await selectCustomer(user);
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();

  await waitFor(() => expect(screen.getByLabelText("Saldo Restante")).toHaveValue(null));
  expect(screen.getByLabelText("Comentario de Entrega")).toHaveValue("");
  expect(screen.getByLabelText("Duración de Compra (días)")).toHaveValue(30);
});

test("también los borra si el cliente cambia por la URL", async () => {
  const { user, router } = renderApp("/nueva-compra/900000002");
  await screen.findByText(/Nueva Venta Luis Ejemplo/);
  await fillPersonalFields(user);

  await act(() => router.navigate("/nueva-compra/900000001"));
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();

  await waitFor(() => expect(screen.getByLabelText("Saldo Restante")).toHaveValue(null));
  expect(screen.getByLabelText("Comentario de Entrega")).toHaveValue("");
});

test("elegir el primer cliente conserva el saldo y el comentario ya escritos", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillPersonalFields(user);

  await selectCustomer(user);
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
  expect(await screen.findByText(/Compra del/)).toBeInTheDocument();

  expect(screen.getByLabelText("Saldo Restante")).toHaveValue(5000);
  expect(screen.getByLabelText("Comentario de Entrega")).toHaveValue("Dejar en portería");
});

test.each(["900000001", "AB/12"])("el seguimiento abre la venta de su cliente: %s", async (document) => {
  db.customers[0].customer_document = document;
  db.services[0].customer_document = document;
  const { user, router } = renderApp("/dashboard");
  const row = (await screen.findByRole("cell", { name: /Ana Prueba/ })).closest("tr")!;
  await user.click(within(row).getByRole("button", { name: "Open menu" }));
  await user.click(await screen.findByRole("menuitem", { name: "Ver" }));
  await user.click(await screen.findByRole("button", { name: "Agregar venta" }));
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
  expect(router.state.location.pathname).toBe(`/nueva-compra/${encodeURIComponent(document)}`);
});

test("Clientes abre la venta aunque el documento tenga caracteres especiales", async () => {
  db.customers[0].customer_document = "AB/12";
  const { user, router } = renderApp("/clientes");
  await user.click((await customerRow("AB/12")).getByRole("button", { name: "Abrir menú" }));
  await user.click(await screen.findByRole("menuitem", { name: "Agregar venta" }));
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/nueva-compra/AB%2F12");
});

test("al terminar tarde una venta, la lista muestra la compra", async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  // Sin respuesta propia: al soltarla la registra la API simulada
  server.use(
    http.post("*/v1/purchase/create", async () => {
      await held;
    }),
  );
  const { user, router } = renderApp("/nueva-compra/900000002");
  await screen.findByText("Nueva Venta Luis Ejemplo");
  await fillDetails(user);
  await addCrema(user);
  await goNext(user);
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await act(() => router.navigate("/clientes"));
  const luis = await customerRow("900000002");
  expect(luis.getByRole("button", { name: "No registrado" })).toBeInTheDocument();

  release();

  expect(await screen.findByRole("button", { name: formaterDate(new Date()) })).toBeInTheDocument();
  expect(luis.queryByRole("button", { name: "No registrado" })).not.toBeInTheDocument();
});
