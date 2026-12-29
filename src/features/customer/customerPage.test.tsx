import { act, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { expect, onTestFinished, test, vi } from "vitest";
import { useAuthStore } from "@/app/stores/authStore";
import { useCustomerStore } from "@/app/stores/customers/customerStore";
import { usePurchaseStore } from "@/app/stores/purchaseStore";
import { CustomerService } from "@/features/customer/services/customerService";
import { formaterDate } from "@/lib/utils";
import { CREDENTIALS, db, IDS } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
import { renderApp } from "@/test/renderApp";
import { server } from "@/test/server";

const pick = async (user: UserEvent, label: string, option: string) => {
  await user.click(screen.getByLabelText(label));
  await user.click(await screen.findByRole("option", { name: option }));
};

const waitForCustomers = () => screen.findByText("900000001");

test("lista los clientes", async () => {
  renderApp("/clientes");
  await waitForCustomers();
  expect(screen.getByText("900000002")).toBeInTheDocument();
});

test("la carga de diagnósticos no da por terminada la de clientes", async () => {
  server.use(http.get("*/v1/customer/customers", () => new Promise<Response>(() => {})));
  renderApp("/clientes");

  await waitFor(() => expect(useCustomerStore.getState().allDiagnoses).not.toHaveLength(0));

  expect(screen.getByRole("button", { name: "Nuevo cliente" })).toBeDisabled();
});

// La tabla se vacía mientras carga: hay que comprobar ambas filas en el mismo momento
const waitForOnlyLuis = () =>
  waitFor(() => {
    expect(screen.getByText("900000002")).toBeInTheDocument();
    expect(screen.queryByText("900000001")).not.toBeInTheDocument();
  });

test("busca en la API por nombre", async () => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await user.type(screen.getByPlaceholderText("Buscar clientes..."), "Luis");
  await waitForOnlyLuis();
});

test("filtra por sede", async () => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await user.click(screen.getAllByRole("combobox")[0]);
  await user.click(await screen.findByRole("option", { name: "Sede Valledupar" }));
  await waitForOnlyLuis();
});

test("muestra el historial de compras", async () => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  const row = screen.getByText("900000001").closest("tr")!;
  const lastPurchase = formaterDate(db.customers[0].last_purchase!.purchase_date);
  await user.click(within(row).getByRole("button", { name: lastPurchase }));

  const sheet = await screen.findByRole("dialog", { name: "Compras realizadas" });
  expect(await within(sheet).findByText("Crema Demo")).toBeInTheDocument();
});

const fillNewCustomer = async (user: UserEvent) => {
  await pick(user, "Tipo de documento", "Cédula de Ciudadanía");
  await user.type(screen.getByLabelText("Documento"), "900000009");
  await user.type(screen.getByLabelText("Nombre"), "Nora");
  await user.type(screen.getByLabelText("Apellido"), "Nueva");
  await user.click(screen.getByRole("button", { name: /diagn[oó]stico/i }));
  await pick(user, "Diagnostico 1", "Diagnóstico Demo");
  await user.type(screen.getByLabelText("Teléfono"), "3000000009");
  await user.type(screen.getByLabelText("Correo electrónico"), "nora@demo.com");
  await user.type(screen.getByLabelText("Dirección"), "Calle Falsa 123");
  await pick(user, "Sucursal", "Sede Bogota");
};

test("crea un cliente", async () => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await user.click(screen.getByRole("button", { name: "Nuevo cliente" }));
  await screen.findByRole("dialog");

  await fillNewCustomer(user);
  await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  const created = db.customers.find((c) => c.customer_document === "900000009");
  expect(created).toMatchObject({
    document_type: "CC",
    customer_first_name: "Nora",
    customer_last_name: "Nueva",
    phone_number: "3000000009",
    email: "nora@demo.com",
    home_address: "Calle Falsa 123",
    branch: { id_branch: IDS.bogota },
  });
  expect(created?.customer_diagnosis?.map((d) => d.id_diagnosis)).toEqual([IDS.diagnostico]);
});

test("no permite vender a un cliente inactivo", async () => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  const saleItem = async (document: string) => {
    const row = screen.getByText(document).closest("tr")!;
    await user.click(within(row).getByRole("button", { name: "Abrir menú" }));
    return screen.findByRole("menuitem", { name: "Agregar venta" });
  };

  expect(await saleItem("900000003")).toHaveAttribute("aria-disabled", "true");
  await user.keyboard("{Escape}");
  expect(await saleItem("900000001")).not.toHaveAttribute("aria-disabled");
});

/** Copias de Luis, con documentos 910000001 en adelante. */
const addCustomers = (count: number) => {
  const luis = db.customers[1];
  for (let i = 1; i <= count; i++) db.customers.push({ ...luis, customer_document: `91000000${i}` });
};

const nextButton = () => screen.getByRole("button", { name: "Siguiente" });

/** Pasa de la página 1 a la 2 y espera la primera fila que se indique. */
const goToSecondPage = async (user: UserEvent, document: string) => {
  await user.click(nextButton());
  expect(await screen.findByText(document)).toBeInTheDocument();
  expect(screen.getByText("Página 2")).toBeInTheDocument();
};

const search = (user: UserEvent, text: string) =>
  user.type(screen.getByPlaceholderText("Buscar clientes..."), text);

const chooseBranch = async (user: UserEvent, branch: string) => {
  await user.click(screen.getAllByRole("combobox")[0]);
  await user.click(await screen.findByRole("option", { name: branch }));
};

const chooseRows = async (user: UserEvent, rows: string) => {
  const field = screen.getByText("Filas por página").parentElement!;
  await user.click(within(field).getByRole("combobox"));
  await user.click(await screen.findByRole("option", { name: rows }));
};

test("recorre las páginas", async () => {
  addCustomers(9);
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  expect(screen.getByText("Página 1")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
  await user.click(nextButton());
  expect(await screen.findByText("910000003")).toBeInTheDocument();
  expect(screen.queryByText("900000001")).not.toBeInTheDocument();
  await user.click(nextButton());
  expect(await screen.findByText("910000009")).toBeInTheDocument();
  expect(screen.getByText("Página 3")).toBeInTheDocument();
  expect(nextButton()).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Anterior" }));
  expect(await screen.findByText("910000003")).toBeInTheDocument();
  expect(screen.getByText("Página 2")).toBeInTheDocument();
});

test("con una página exacta no ofrece otra", async () => {
  addCustomers(2);
  renderApp("/clientes");
  await waitForCustomers();
  expect(screen.getByText("910000002")).toBeInTheDocument();
  expect(nextButton()).toBeDisabled();
});

test("si la página siguiente llega vacía, vuelve a la anterior", async () => {
  addCustomers(3);
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  // Otra persona quitó el único cliente de la página 2
  db.customers.pop();
  await user.click(nextButton());
  await waitFor(() => expect(nextButton()).toBeDisabled());
  expect(await screen.findByText("900000001")).toBeInTheDocument();
  expect(screen.getByText("Página 1")).toBeInTheDocument();
});

test.each([
  ["buscar", (user: UserEvent) => search(user, "Luis"), "900000002"],
  ["filtrar por sede", (user: UserEvent) => chooseBranch(user, "Sede Valledupar"), "900000002"],
  ["cambiar las filas", (user: UserEvent) => chooseRows(user, "10"), "900000001"],
])("%s vuelve a la página 1", async (_, action, firstDocument) => {
  addCustomers(9);
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await goToSecondPage(user, "910000003");

  await action(user);

  expect(await screen.findByText(firstDocument)).toBeInTheDocument();
  expect(screen.getByText("Página 1")).toBeInTheDocument();
});

test("quitar la sede vuelve a la página 1", async () => {
  addCustomers(9);
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await chooseBranch(user, "Sede Valledupar");
  await waitForOnlyLuis();
  await goToSecondPage(user, "910000005");

  await user.click(screen.getByRole("button", { name: "×" }));

  expect(await screen.findByText("900000001")).toBeInTheDocument();
  expect(screen.getByText("Página 1")).toBeInTheDocument();
});

test("limpiar filtros vuelve a consultar", async () => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await search(user, "Luis");
  await waitForOnlyLuis();

  await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));

  expect(await screen.findByText("900000001")).toBeInTheDocument();
  expect(screen.getByText("Página 1")).toBeInTheDocument();
});

test("los encabezados no ofrecen ordenar", async () => {
  renderApp("/clientes");
  await waitForCustomers();
  const headers = screen.getAllByRole("columnheader");
  expect(headers).not.toHaveLength(0);
  for (const header of headers) expect(within(header).queryByRole("button")).not.toBeInTheDocument();
});

test("conserva el orden de la API", async () => {
  db.customers[2].last_purchase = db.customers[0].last_purchase;
  db.customers[0].last_purchase = null;
  renderApp("/clientes");
  await waitForCustomers();
  const [, firstRow] = screen.getAllByRole("row");
  expect(within(firstRow).getByText("900000001")).toBeInTheDocument();
});

test("muestra los resultados de la última búsqueda", async () => {
  let respond = () => {};
  const held = new Promise<void>((resolve) => (respond = resolve));
  server.use(
    http.get("*/v1/customer/customers", async ({ request }) => {
      if (new URL(request.url).searchParams.get("search") === "Ana") await held;
    }),
  );
  const requests = vi.spyOn(CustomerService, "getCustomers");
  onTestFinished(() => requests.mockRestore());
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await search(user, "Ana");
  await waitFor(() => expect(requests).toHaveBeenCalledWith(expect.objectContaining({ search: "Ana" })));
  await user.clear(screen.getByPlaceholderText("Buscar clientes..."));
  await search(user, "Luis");
  await waitForOnlyLuis();

  respond();
  await act(async () => {
    await Promise.all(requests.mock.results.map((result) => result.value));
  });
  expect(screen.getByText("900000002")).toBeInTheDocument();
  expect(screen.queryByText("900000001")).not.toBeInTheDocument();
});

const listFails = (options?: { once: boolean }) =>
  server.use(http.get("*/v1/customer/customers", () => HttpResponse.error(), options));

const spyErrorToast = () => {
  const toastError = vi.spyOn(toast, "error");
  onTestFinished(() => toastError.mockRestore());
  return toastError;
};

/** Espera a que la consulta que falla termine y avise. */
const waitForFailure = (toastError: ReturnType<typeof spyErrorToast>) =>
  waitFor(() => {
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(useCustomerStore.getState().isLoading).toBe(false);
  });

test("si falla el cambio de página, se conserva la actual y se puede reintentar", async () => {
  addCustomers(9);
  const toastError = spyErrorToast();
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  listFails({ once: true });

  await user.click(nextButton());
  await waitForFailure(toastError);

  expect(screen.getByText("Página 1")).toBeInTheDocument();
  expect(screen.getByText("900000001")).toBeInTheDocument();
  expect(nextButton()).toBeEnabled();
  await goToSecondPage(user, "910000003");
});

test.each([
  ["la búsqueda", (user: UserEvent) => search(user, "Luis")],
  ["el filtro de sede", (user: UserEvent) => chooseBranch(user, "Sede Valledupar")],
  ["el cambio de filas", (user: UserEvent) => chooseRows(user, "10")],
])("si falla %s, no quedan las filas anteriores", async (_, action) => {
  addCustomers(9);
  const toastError = spyErrorToast();
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await goToSecondPage(user, "910000003");
  listFails();

  await action(user);
  await waitForFailure(toastError);

  expect(screen.getByText("Página 1")).toBeInTheDocument();
  expect(screen.getByText("No se encontrarón resultados.")).toBeInTheDocument();
  expect(screen.queryByText("910000003")).not.toBeInTheDocument();
  expect(nextButton()).toBeDisabled();
});

test("si falla la recarga de la página, se conservan las filas", async () => {
  addCustomers(9);
  const toastError = spyErrorToast();
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await goToSecondPage(user, "910000003");
  listFails();

  await act(() => useCustomerStore.getState().fetchCustomers());
  await waitForFailure(toastError);

  expect(screen.getByText("Página 2")).toBeInTheDocument();
  expect(screen.getByText("910000003")).toBeInTheDocument();
  expect(nextButton()).toBeEnabled();
});

test("no deja cambiar de página mientras carga", async () => {
  addCustomers(9);
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await goToSecondPage(user, "910000003");
  server.use(http.get("*/v1/customer/customers", () => new Promise<Response>(() => {})));

  await user.click(nextButton());

  expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
  expect(nextButton()).toBeDisabled();
});

const reject = () => HttpResponse.json({ detail: "400: Otro motivo" }, { status: 400 });
const REJECTED = "El servidor rechazó la operación: Otro motivo";

const rowOf = (document: string) => within(screen.getByText(document).closest("tr")!);

const chooseAction = async (user: UserEvent, document: string, action: string) => {
  await user.click(rowOf(document).getByRole("button", { name: "Abrir menú" }));
  await user.click(await screen.findByRole("menuitem", { name: action }));
};

const spyListRequests = () => {
  const requests = vi.spyOn(CustomerService, "getCustomers");
  onTestFinished(() => requests.mockRestore());
  return requests;
};

test.each([
  ["desactivar", "900000001", "Desactivar", "Cliente desactivado correctamente", "Inactivo"],
  ["activar", "900000003", "Activar", "Cliente activado correctamente", "Activo"],
])("al %s un cliente hay un solo aviso", async (_, document, action, message, state) => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();

  await chooseAction(user, document, action);

  await expectToasts(message);
  await waitFor(() => expect(rowOf(document).getByText(state)).toBeInTheDocument());
});

test("si falla desactivar un cliente, solo se avisa el error y no se vuelve a consultar", async () => {
  server.use(http.patch("*/v1/customer/toggle-customer/:document", reject));
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  const requests = spyListRequests();

  await chooseAction(user, "900000001", "Desactivar");

  await expectToasts(REJECTED);
  expect(rowOf("900000001").getByText("Activo")).toBeInTheDocument();
  expect(requests).not.toHaveBeenCalled();
});

const openNewCustomer = async (user: UserEvent) => {
  await user.click(screen.getByRole("button", { name: "Nuevo cliente" }));
  await screen.findByRole("dialog");
  await fillNewCustomer(user);
};

const openEditAna = async (user: UserEvent) => {
  await chooseAction(user, "900000001", "Editar");
  await screen.findByRole("dialog");
  await user.clear(screen.getByLabelText("Nombre"));
  await user.type(screen.getByLabelText("Nombre"), "Anita");
};

const save = (user: UserEvent) => user.click(screen.getByRole("button", { name: "Guardar cambios" }));

test.each([
  ["crear", openNewCustomer, "Cliente creado correctamente"],
  ["editar", openEditAna, "Cliente actualizado correctamente"],
])("al %s un cliente hay un solo aviso y se cierra el diálogo", async (_, open, message) => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await open(user);

  await save(user);

  await expectToasts(message);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

test.each([
  ["crear", openNewCustomer, http.post("*/v1/customer/create-customer", reject), "Nora"],
  ["editar", openEditAna, http.patch("*/v1/customer/update-customer/:document", reject), "Anita"],
])("si falla %s un cliente, el diálogo conserva los datos y no se vuelve a consultar", async (_, open, failure, name) => {
  server.use(failure);
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await open(user);
  const requests = spyListRequests();

  await save(user);

  await expectToasts(REJECTED);
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByLabelText("Nombre")).toHaveValue(name);
  expect(requests).not.toHaveBeenCalled();
});

test("una edición que termina tarde no toca la venta en curso", async () => {
  let respond = () => {};
  const held = new Promise<void>((resolve) => (respond = resolve));
  // Sin respuesta propia: al soltarla contesta la API simulada
  server.use(
    http.patch("*/v1/customer/update-customer/:document", async () => {
      await held;
    }),
  );
  const { user, router } = renderApp("/clientes");
  await waitForCustomers();
  await openEditAna(user);
  await save(user);
  await user.keyboard("{Escape}");
  await act(() => router.navigate("/nueva-compra/900000001"));
  expect(await screen.findByText("Nueva Venta Ana Prueba")).toBeInTheDocument();
  await user.click(screen.getByRole("tab", { name: "Productos" }));
  const product = (await screen.findByRole("heading", { name: "Crema Demo" })).closest("tr")!;
  await user.click(within(product).getByRole("button", { name: "Aumentar" }));
  const sale = useCustomerStore.getState().selectedCustomer;

  respond();
  await expectToasts("Cliente actualizado correctamente");

  expect(useCustomerStore.getState().selectedCustomer).toBe(sale);
  expect(usePurchaseStore.getState().selectedProducts).toHaveLength(1);
});

test.each([
  ["Escape", (user: UserEvent) => user.keyboard("{Escape}")],
  ["la X", (user: UserEvent) => user.click(screen.getByRole("button", { name: "Close" }))],
  ["guardar", save],
])("al cerrar con %s la edición abierta desde la fila, la página sigue activa", async (_, close) => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await chooseAction(user, "900000001", "Editar");
  await screen.findByRole("dialog");

  await close(user);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  expect(document.body.style.pointerEvents).not.toBe("none");
  await user.click(screen.getByRole("button", { name: "Nuevo cliente" }));
  expect(await screen.findByRole("dialog", { name: "Crear Cliente" })).toBeInTheDocument();
});

test("con teclado, la edición recibe el foco y la página sigue activa al cerrarla", async () => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  rowOf("900000001").getByRole("button", { name: "Abrir menú" }).focus();
  await user.keyboard("{Enter}");
  await waitFor(() => expect(screen.getByRole("menuitem", { name: "Editar" })).toHaveFocus());
  await user.keyboard("{Enter}");

  const dialog = await screen.findByRole("dialog", { name: "Editar Cliente" });
  expect(dialog).toContainElement(document.activeElement as HTMLElement);
  await user.keyboard("{Escape}");

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(document.body.style.pointerEvents).not.toBe("none");
});

test("quitar un diagnóstico no guarda el cliente", async () => {
  const second = { ...db.diagnoses[0], id_diagnosis: "segundo", diagnosis_name: "Segundo Demo" };
  db.diagnoses.push(second);
  db.customers[0].customer_diagnosis!.push(second);
  const requests = vi.spyOn(CustomerService, "updateCustomer");
  onTestFinished(() => requests.mockRestore());
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await chooseAction(user, "900000001", "Editar");
  await screen.findByRole("dialog");

  await user.click(screen.getAllByRole("button", { name: "Quitar diagnóstico" })[0]);
  await user.clear(screen.getByLabelText("Nombre"));
  await user.type(screen.getByLabelText("Nombre"), "Anita");

  expect(requests).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByLabelText("Diagnostico 1")).toHaveTextContent("Segundo Demo");
  expect(screen.queryByLabelText("Diagnostico 2")).not.toBeInTheDocument();

  await save(user);
  await expectToasts("Cliente actualizado correctamente");
  expect(requests).toHaveBeenCalledTimes(1);
  expect(db.customers[0].customer_diagnosis?.map((d) => d.id_diagnosis)).toEqual(["segundo"]);
});

test.each([
  ["nuevo", (user: UserEvent) => user.click(screen.getByRole("button", { name: "Nuevo cliente" }))],
  ["en edición", (user: UserEvent) => chooseAction(user, "900000001", "Editar")],
])("si la sesión termina con un cliente %s, el diálogo no reaparece al volver a entrar", async (_, open) => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await open(user);
  await screen.findByRole("dialog");

  await act(async () => useAuthStore.getState().logout());
  await user.type(await screen.findByPlaceholderText("Correo"), CREDENTIALS.email);
  await user.type(screen.getByPlaceholderText("Contraseña"), CREDENTIALS.password);
  await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

  expect(await screen.findByText("Aquí puedes gestionar tus ventas y clientes.")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("volver a la venta con una edición abierta la cierra y carga el cliente de la venta", async () => {
  const { user, router } = renderApp("/clientes", { history: ["/dashboard", "/nueva-compra/900000002"] });
  await waitForCustomers();
  await chooseAction(user, "900000001", "Editar");
  await screen.findByRole("dialog", { name: "Editar Cliente" });

  await act(() => router.navigate(-1));

  expect(await screen.findByText("Nueva Venta Luis Ejemplo")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(useCustomerStore.getState().selectedCustomer?.customer_document).toBe("900000002");
});

test("agregar venta desde la fila llega a la venta de ese cliente sin diálogos", async () => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();

  await chooseAction(user, "900000001", "Agregar venta");

  expect(await screen.findByText("Nueva Venta Ana Prueba")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(useCustomerStore.getState().selectedCustomer?.customer_document).toBe("900000001");
});
