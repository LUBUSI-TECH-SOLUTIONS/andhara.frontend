import { act, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { queryClient } from "@/app/queryClient";
import { usePurchaseStore } from "@/app/stores/purchaseStore";
import { db, IDS } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
import { renderApp } from "@/test/renderApp";
import { server } from "@/test/server";
import type { Product } from "./types/productTypes";

const row = (name: string) => screen.findByRole("row", { name: new RegExp(name) });

const openMenu = async (user: UserEvent, name: string, item: string) => {
  await user.click(within(await row(name)).getByRole("button", { name: "Abrir menú" }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
};

const fill = async (user: UserEvent, label: string, value: string) => {
  await user.clear(screen.getByLabelText(label));
  if (value) await user.type(screen.getByLabelText(label), value);
};

const save = (user: UserEvent) => user.click(screen.getByRole("button", { name: "Guardar cambios" }));

/** "Producto 01", "Producto 02"... */
const seedProducts = (count: number) => {
  db.products = Array.from({ length: count }, (_, i) => ({
    ...db.products[0],
    id_product: `p-${i}`,
    product_name: `Producto ${String(i + 1).padStart(2, "0")}`,
  }));
};

const stockOf = (index: number) =>
  Object.fromEntries(db.products[index].stock.map((s) => [s.id_branch, s.quantity]));

/** Ventas hechas por otra persona: deja 1 unidad en cada sede. */
const sellInEveryBranch = () => db.products[0].stock.forEach((s) => (s.quantity = 1));

const openNew = async (user: UserEvent) => {
  await row("Crema Demo");
  await user.click(screen.getByRole("button", { name: "Nuevo Producto" }));
};

const fillGel = async (user: UserEvent) => {
  await fill(user, "Nombre", "Gel Demo");
  await fill(user, "Descripción", "Gel de ejemplo");
  await fill(user, "Precio Compra", "4000");
  await fill(user, "Precio Venta", "9000");
};

/** Desde aquí, la lista no vuelve a responder: la pantalla solo sabe lo que confirmó cada operación. */
const stopReloads = () =>
  server.use(
    http.get("*/v1/product/products", async () => {
      await delay("infinite");
      return HttpResponse.json([]);
    }),
  );

/** Deja la petición sin respuesta hasta llamar a `respond`. */
const hold = (method: "get" | "put" | "patch" | "post", path: string) => {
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

const dialogClosed = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

test("ordena por precio de venta", async () => {
  const { user } = renderApp("/productos");
  await row("Jabón Demo");
  await user.click(screen.getByRole("button", { name: "Precio Venta" }));
  await waitFor(() => expect(screen.getAllByRole("row")[1]).toHaveTextContent("Jabón Demo"));
});

test("busca por nombre", async () => {
  const { user } = renderApp("/productos");
  await row("Jabón Demo");
  await user.type(screen.getByPlaceholderText("Buscar productos..."), "crema");
  await waitFor(() => expect(screen.queryByRole("row", { name: /Jabón Demo/ })).not.toBeInTheDocument());
  expect(await row("Crema Demo")).toBeInTheDocument();
});

test("pagina de 5 en 5", async () => {
  seedProducts(6);
  const { user } = renderApp("/productos");
  expect(await screen.findByText("Mostrando 1 a 5 de 6 producto(s)")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Página siguiente" }));
  expect(await row("Producto 06")).toBeInTheDocument();
});

test("crea un producto", async () => {
  const { user } = renderApp("/productos");
  await openNew(user);
  await fillGel(user);
  await fill(user, "Sede Bogota", "7");
  await save(user);
  await waitFor(() =>
    expect(db.products[2]).toMatchObject({
      product_name: "Gel Demo",
      sale_price: 9000,
      vat: 19,
      product_state: true,
    }),
  );
  expect(stockOf(2)).toEqual({ [IDS.bogota]: 7, [IDS.valledupar]: 0, [IDS.palmira]: 0 });
  await dialogClosed();
  expect(await row("Gel Demo")).toBeInTheDocument();
});

test("edita un producto", async () => {
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Editar");
  await fill(user, "Nombre", "Crema Nueva");
  await save(user);
  await waitFor(() => expect(db.products[0].product_name).toBe("Crema Nueva"));
  await dialogClosed();
  expect(await row("Crema Nueva")).toBeInTheDocument();
});

test("desactiva un producto", async () => {
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Desactivar");
  await waitFor(() => expect(db.products[0].product_state).toBe(false));
  await waitFor(async () => expect(await row("Crema Demo")).toHaveTextContent("Inactivo"));
});

test("editar el nombre no toca el stock", async () => {
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Editar");
  sellInEveryBranch();
  await fill(user, "Nombre", "Crema Nueva");
  await save(user);
  await waitFor(() => expect(db.products[0].product_name).toBe("Crema Nueva"));
  expect(stockOf(0)).toEqual({ [IDS.bogota]: 1, [IDS.valledupar]: 1, [IDS.palmira]: 1 });
});

test("editar una sede solo cambia esa sede", async () => {
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Editar");
  sellInEveryBranch();
  await fill(user, "Sede Bogota", "9");
  await save(user);
  await waitFor(() => expect(stockOf(0)[IDS.bogota]).toBe(9));
  expect(stockOf(0)).toEqual({ [IDS.bogota]: 9, [IDS.valledupar]: 1, [IDS.palmira]: 1 });
});

test("un stock vacío no se guarda", async () => {
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Editar");
  await fill(user, "Sede Bogota", "");
  await save(user);
  expect(await screen.findByText("La cantidad es requerida")).toBeInTheDocument();
  expect(stockOf(0)[IDS.bogota]).toBe(5);
});

test("un IVA vacío no se guarda", async () => {
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Editar");
  await fill(user, "IVA (%)", "");
  await save(user);
  expect(await screen.findByText("El IVA es requerido. Escribe 0 si el producto no tiene IVA")).toBeInTheDocument();
  expect(db.products[0].vat).toBe(19);
});

test("un producto nuevo propone 19 de IVA y se puede crear con 0", async () => {
  const { user } = renderApp("/productos");
  await openNew(user);
  expect(screen.getByLabelText("IVA (%)")).toHaveValue(19);
  await fillGel(user);
  await fill(user, "IVA (%)", "0");
  await save(user);
  await dialogClosed();
  expect(db.products[2].vat).toBe(0);
});

test.each([
  ["0", 0],
  ["sin valor", undefined],
])("editar el nombre de un producto con IVA %s guarda 0", async (_, vat) => {
  db.products[0].vat = vat;
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Editar");
  expect(screen.getByLabelText("IVA (%)")).toHaveValue(0);
  await fill(user, "Nombre", "Crema Nueva");
  await save(user);
  await dialogClosed();
  expect(db.products[0]).toMatchObject({ product_name: "Crema Nueva", vat: 0 });
});

test("crear confirma con un solo aviso", async () => {
  const { user } = renderApp("/productos");
  await openNew(user);
  await fillGel(user);
  await save(user);
  await expectToasts("Producto creado correctamente");
});

test("si falla crear, conserva los datos y dice el motivo", async () => {
  server.use(
    http.post("*/v1/product/create-product", () => HttpResponse.json({ detail: "Otro motivo" }, { status: 400 })),
  );
  const { user } = renderApp("/productos");
  await openNew(user);
  await fillGel(user);
  await save(user);
  await expectToasts("El servidor rechazó la operación: Otro motivo");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByLabelText("Nombre")).toHaveValue("Gel Demo");
});

test("si falla crear, se puede volver a guardar", async () => {
  server.use(
    http.post("*/v1/product/create-product", () => HttpResponse.json({}, { status: 500 }), { once: true }),
  );
  const { user } = renderApp("/productos");
  await openNew(user);
  await fillGel(user);
  await save(user);
  await expectToasts("El servidor tuvo un problema. Inténtalo de nuevo más tarde");
  await save(user);
  await dialogClosed();
  expect(db.products).toHaveLength(3);
});

test("si falla desactivar, dice el motivo", async () => {
  server.use(http.patch("*/v1/product/toggle-product/:id", () => HttpResponse.json({}, { status: 500 })));
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Desactivar");
  await expectToasts("El servidor tuvo un problema. Inténtalo de nuevo más tarde");
  expect(await row("Crema Demo")).toHaveTextContent("Activo");
});

test("limpiar filtros vacía el buscador", async () => {
  const { user } = renderApp("/productos");
  await row("Crema Demo");
  const search = screen.getByPlaceholderText("Buscar productos...");
  await user.type(search, "cre");
  const clear = await screen.findByRole("button", { name: "Limpiar filtros" });
  await user.type(search, "ma");
  await user.click(clear);
  // Más que cualquier espera del buscador
  await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
  expect(search).toHaveValue("");
  expect(await row("Crema Demo")).toBeInTheDocument();
  expect(await row("Jabón Demo")).toBeInTheDocument();
});

test("desactivar el último de la página no deja la tabla vacía", async () => {
  seedProducts(6);
  const { user } = renderApp("/productos");
  await row("Producto 01");
  await user.click(screen.getByText("Todos los estados").closest("button")!);
  await user.click(await screen.findByRole("option", { name: "Activos" }));
  await user.click(await screen.findByRole("button", { name: "Página siguiente" }));
  await openMenu(user, "Producto 06", "Desactivar");
  expect(await row("Producto 01")).toBeInTheDocument();
  expect(screen.getByText("Página 1 de 1")).toBeInTheDocument();
});

test("se puede mostrar la columna IVA", async () => {
  const { user } = renderApp("/productos");
  await row("Crema Demo");
  expect(screen.queryByRole("columnheader", { name: "IVA" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Configurar columnas visibles" }));
  await user.click(await screen.findByRole("menuitemcheckbox", { name: "IVA" }));
  expect(await screen.findByRole("columnheader", { name: "IVA" })).toBeInTheDocument();
  expect(await row("Crema Demo")).toHaveTextContent("19.00%");
});

test("una recarga no borra lo que se está escribiendo", async () => {
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Editar");
  await fill(user, "Nombre", "Crema Nueva");
  // Con datos distintos, la recarga entrega un producto nuevo a la pantalla
  sellInEveryBranch();
  await act(() => queryClient.invalidateQueries());
  expect(screen.getByLabelText("Nombre")).toHaveValue("Crema Nueva");
  await save(user);
  await waitFor(() => expect(db.products[0].product_name).toBe("Crema Nueva"));
  expect(stockOf(0)).toEqual({ [IDS.bogota]: 1, [IDS.valledupar]: 1, [IDS.palmira]: 1 });
});

test("un guardado lento no cierra otro diálogo", async () => {
  const { respond, requests } = hold("post", "*/v1/product/create-product");
  const { user } = renderApp("/productos");
  await openNew(user);
  await fillGel(user);
  await save(user);
  await waitFor(() => expect(requests).toHaveLength(1));
  await user.keyboard("{Escape}");
  await dialogClosed();
  await openNew(user);
  await fill(user, "Nombre", "Otro");
  respond(HttpResponse.json(db.products[0]));
  await expectToasts("Producto creado correctamente");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByLabelText("Nombre")).toHaveValue("Otro");
});

test("un doble clic crea un solo producto", async () => {
  const { user } = renderApp("/productos");
  await openNew(user);
  await fillGel(user);
  await user.dblClick(screen.getByRole("button", { name: "Guardar cambios" }));
  await dialogClosed();
  await expectToasts("Producto creado correctamente");
  expect(db.products).toHaveLength(3);
});

test("dos envíos antes de que el botón se deshabilite crean un solo producto", async () => {
  const { user } = renderApp("/productos");
  await openNew(user);
  await fillGel(user);
  const button = screen.getByRole("button", { name: "Guardar cambios" });
  act(() => {
    button.click();
    button.click();
  });
  await dialogClosed();
  await expectToasts("Producto creado correctamente");
  expect(db.products).toHaveLength(3);
});

test("la página responde después de cerrar el diálogo de edición", async () => {
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Editar");
  await screen.findByRole("dialog");
  await user.keyboard("{Escape}");
  await dialogClosed();
  expect(document.body.style.pointerEvents).not.toBe("none");
});

describe("sin esperar la recarga, la pantalla usa lo que confirmó la API", () => {
  const edit = async (user: UserEvent, label: string, value: string) => {
    await openMenu(user, "Crema Demo", "Editar");
    await fill(user, label, value);
    await save(user);
    await dialogClosed();
  };

  test("volver a editar conserva el precio recién guardado", async () => {
    const { user } = renderApp("/productos");
    await row("Crema Demo");
    stopReloads();
    await edit(user, "Precio Venta", "12345");
    await edit(user, "Descripción", "Otra descripción");
    expect(db.products[0]).toMatchObject({ product_description: "Otra descripción", sale_price: 12345 });
  });

  test("editar después de desactivar no lo vuelve a activar", async () => {
    const { user } = renderApp("/productos");
    await row("Crema Demo");
    stopReloads();
    await openMenu(user, "Crema Demo", "Desactivar");
    await expectToasts("Producto desactivado correctamente");
    await edit(user, "Descripción", "Otra descripción");
    expect(db.products[0]).toMatchObject({ product_description: "Otra descripción", product_state: false });
  });

  test("devolver el stock a su valor anterior sí se guarda", async () => {
    const { user } = renderApp("/productos");
    await row("Crema Demo");
    stopReloads();
    await edit(user, "Sede Bogota", "9");
    expect(stockOf(0)[IDS.bogota]).toBe(9);
    await edit(user, "Sede Bogota", "5");
    expect(stockOf(0)[IDS.bogota]).toBe(5);
  });

  test("si la recarga falla, la fila muestra el valor guardado", async () => {
    const { user } = renderApp("/productos");
    await row("Crema Demo");
    server.use(http.get("*/v1/product/products", () => HttpResponse.json({}, { status: 500 })));
    await edit(user, "Precio Venta", "12345");
    expect(await screen.findByRole("alert")).toHaveTextContent("El servidor tuvo un problema");
    expect(await row("Crema Demo")).toHaveTextContent("12.345");
  });
});

describe("mientras se guarda un producto, no se puede editar ni activar otro", () => {
  const actions = () => ["Editar", "Desactivar"].map((name) => screen.getByRole("menuitem", { name }));

  const expectBlockedUntil = async (user: UserEvent, respond: () => void) => {
    await user.click(within(await row("Crema Demo")).getByRole("button", { name: "Abrir menú" }));
    await screen.findByRole("menuitem", { name: "Editar" });
    actions().forEach((item) => expect(item).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("button", { name: "Nuevo Producto" })).toBeEnabled();
    respond();
    await waitFor(() => actions().forEach((item) => expect(item).not.toHaveAttribute("aria-disabled")));
  };

  const responses: [string, () => Response][] = [
    ["éxito", () => HttpResponse.json(db.products[0])],
    ["fallo", () => HttpResponse.json({}, { status: 500 })],
  ];

  test.each(responses)("al editar, hasta el %s", async (_, response) => {
    const { respond, requests } = hold("put", "*/v1/product/update-product/:id");
    const { user } = renderApp("/productos");
    await openMenu(user, "Crema Demo", "Editar");
    await save(user);
    await waitFor(() => expect(requests).toHaveLength(1));
    await user.keyboard("{Escape}");
    await dialogClosed();
    await expectBlockedUntil(user, () => respond(response()));
  });

  test.each(responses)("al desactivar, hasta el %s", async (_, response) => {
    const { respond, requests } = hold("patch", "*/v1/product/toggle-product/:id");
    const { user } = renderApp("/productos");
    // El que cambia es otro producto: el menú de Crema Demo conserva "Desactivar"
    await openMenu(user, "Jabón Demo", "Desactivar");
    await waitFor(() => expect(requests).toHaveLength(1));
    await expectBlockedUntil(user, () => respond(response()));
  });
});

test("un producto sin IVA muestra un guion", async () => {
  delete db.products[0].vat;
  localStorage.setItem("product-table-column-visibility", JSON.stringify({ vat: true }));
  renderApp("/productos");
  expect(within(await row("Crema Demo")).getByRole("cell", { name: "-" })).toBeInTheDocument();
});

describe("al volver a la pantalla, espera la lista actual", () => {
  const loading = () => screen.findByText("Cargando productos...");

  /** Visita Productos, sale y vuelve cuando el stock y el precio ya cambiaron. La lista queda sin respuesta. */
  const comeBack = async () => {
    const { user, router } = renderApp("/productos");
    await row("Crema Demo");
    await act(() => router.navigate("/dashboard"));
    db.products[0].stock.find((s) => s.id_branch === IDS.bogota)!.quantity = 2;
    db.products[0].sale_price = 12345;
    const list = hold("get", "*/v1/product/products");
    await act(() => router.navigate("/productos"));
    await waitFor(() => expect(list.requests).toHaveLength(1));
    return { user, respond: list.respond };
  };

  test("no deja editar una fila vieja", async () => {
    const { user, respond } = await comeBack();
    expect(await loading()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir menú" })).not.toBeInTheDocument();

    respond(HttpResponse.json(db.products));
    await openMenu(user, "Crema Demo", "Editar");
    expect(screen.getByLabelText("Sede Bogota")).toHaveValue(2);
    expect(screen.getByLabelText("Precio Venta")).toHaveValue(12345);
  });

  test("si esa carga falla, muestra el motivo y las filas anteriores", async () => {
    const { respond } = await comeBack();
    expect(await loading()).toBeInTheDocument();

    respond(HttpResponse.json({}, { status: 500 }));
    expect(await screen.findByRole("alert")).toHaveTextContent("El servidor tuvo un problema");
    expect(await row("Crema Demo")).toHaveTextContent("10.000");
  });
});

test.each(["confirmada", "registrada, pero sin respuesta"])(
  "tras una venta %s, no usa una lista pedida antes de vender",
  async (result) => {
    const lists: ((products: Product[]) => void)[] = [];
    server.use(
      http.get(
        "*/v1/product/products",
        () => new Promise<Response>((resolve) => void lists.push((products) => resolve(HttpResponse.json(products)))),
      ),
    );
    if (result !== "confirmada") {
      server.use(
        http.post("*/v1/purchase/create", () => {
          db.products[0].stock.find((s) => s.id_branch === IDS.bogota)!.quantity = 3;
          return HttpResponse.error();
        }),
      );
    }
    const beforeSale = structuredClone(db.products);
    const { user, router } = renderApp("/productos");
    await waitFor(() => expect(lists).toHaveLength(1));
    await act(() => router.navigate("/dashboard"));

    const sale = usePurchaseStore.getState().createPurchase({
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
    await act(() => sale.catch(() => {}));
    expect(stockOf(0)[IDS.bogota]).toBe(3);

    await act(() => router.navigate("/productos"));
    await waitFor(() => expect(lists).toHaveLength(2));
    lists[1](db.products);
    await row("Crema Demo");
    lists[0](beforeSale);
    // Margen para que la respuesta vieja llegue
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    await openMenu(user, "Crema Demo", "Editar");
    expect(screen.getByLabelText("Sede Bogota")).toHaveValue(3);
  },
);
