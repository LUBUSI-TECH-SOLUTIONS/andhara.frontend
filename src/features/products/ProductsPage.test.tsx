import { act, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { queryClient } from "@/app/queryClient";
import { db, IDS } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
import { renderApp } from "@/test/renderApp";
import { server } from "@/test/server";

const PALMIRA = "fffe60df-52d8-4717-949e-58ed108f998e";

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
  expect(stockOf(2)).toEqual({ [IDS.bogota]: 7, [IDS.valledupar]: 0, [PALMIRA]: 0 });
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
  expect(stockOf(0)).toEqual({ [IDS.bogota]: 1, [IDS.valledupar]: 1, [PALMIRA]: 1 });
});

test("editar una sede solo cambia esa sede", async () => {
  const { user } = renderApp("/productos");
  await openMenu(user, "Crema Demo", "Editar");
  sellInEveryBranch();
  await fill(user, "Sede Bogota", "9");
  await save(user);
  await waitFor(() => expect(stockOf(0)[IDS.bogota]).toBe(9));
  expect(stockOf(0)).toEqual({ [IDS.bogota]: 9, [IDS.valledupar]: 1, [PALMIRA]: 1 });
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
  expect(await screen.findByText("El IVA es requerido")).toBeInTheDocument();
  expect(db.products[0].vat).toBe(19);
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
  expect(stockOf(0)).toEqual({ [IDS.bogota]: 1, [IDS.valledupar]: 1, [PALMIRA]: 1 });
});

test("un guardado lento no cierra otro diálogo", async () => {
  let respond: (response: Response) => void = () => {};
  const response = new Promise<Response>((resolve) => (respond = resolve));
  let requests = 0;
  server.use(
    http.post("*/v1/product/create-product", () => {
      requests += 1;
      return response;
    }),
  );
  const { user } = renderApp("/productos");
  await openNew(user);
  await fillGel(user);
  await save(user);
  await waitFor(() => expect(requests).toBe(1));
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
