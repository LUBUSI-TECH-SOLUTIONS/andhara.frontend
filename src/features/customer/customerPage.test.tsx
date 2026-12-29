import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect, test } from "vitest";
import { useCustomerStore } from "@/app/stores/customers/customerStore";
import { formaterDate } from "@/lib/utils";
import { db, IDS } from "@/test/db";
import { renderApp } from "@/test/renderApp";

const pick = async (user: UserEvent, label: string, option: string) => {
  await user.click(screen.getByLabelText(label));
  await user.click(await screen.findByRole("option", { name: option }));
};

// Clientes y diagnósticos comparten isLoading: la tabla se vuelve a dibujar hasta que
// terminan las dos cargas, y una fila obtenida antes deja de existir
const waitForCustomers = () =>
  waitFor(() => {
    expect(useCustomerStore.getState().isLoading).toBe(false);
    expect(useCustomerStore.getState().allDiagnoses).not.toHaveLength(0);
    expect(screen.getByText("900000001")).toBeInTheDocument();
  });

test("lista los clientes", async () => {
  renderApp("/clientes");
  await waitForCustomers();
  expect(screen.getByText("900000002")).toBeInTheDocument();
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

test("crea un cliente", async () => {
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  await user.click(screen.getByRole("button", { name: "Nuevo cliente" }));
  await screen.findByRole("dialog");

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
