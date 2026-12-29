import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect, test } from "vitest";
import { db } from "@/test/db";
import { renderApp } from "@/test/renderApp";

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
  await row("Crema Demo");
  await user.click(screen.getByRole("button", { name: "Nuevo Producto" }));
  await fill(user, "Nombre", "Gel Demo");
  await fill(user, "Descripción", "Gel de ejemplo");
  await fill(user, "Precio Compra", "4000");
  await fill(user, "Precio Venta", "9000");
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
