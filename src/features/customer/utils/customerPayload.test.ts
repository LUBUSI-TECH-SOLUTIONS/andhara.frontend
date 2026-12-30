import { describe, expect, test } from "vitest";
import { db, IDS } from "@/test/db";
import type { CustomerFormValue } from "../schema/customerSchema";
import type { Customer } from "../types/customerTypes";
import { toCreatePayload, toUpdatePayload } from "./customerPayload";

/** El formulario tal como se abre para editar `customer`. */
const formOf = (customer: Customer): CustomerFormValue => ({
  customer_document: customer.customer_document,
  document_type: customer.document_type,
  customer_first_name: customer.customer_first_name,
  customer_last_name: customer.customer_last_name,
  phone_number: customer.phone_number ?? "",
  email: customer.email ?? "",
  home_address: customer.home_address ?? "",
  customer_diagnosis: customer.customer_diagnosis?.map((d) => d.id_diagnosis) ?? [],
  customer_state: customer.customer_state,
  id_branch: customer.branch?.id_branch ?? "",
});

const conDiagnosticos = (...ids: string[]): Customer => ({
  ...db.customers[0],
  customer_diagnosis: ids.map((id) => ({
    id_diagnosis: id,
    diagnosis_name: id,
    diagnosis_description: "",
    id_customer_diagnosis: `relacion-${id}`,
  })),
});

describe("toUpdatePayload", () => {
  const ana = () => db.customers[0];

  test("sin cambios no envía nada", () => {
    expect(toUpdatePayload(formOf(ana()), ana())).toStrictEqual({});
  });

  test.each<[string, Partial<CustomerFormValue>, object]>([
    ["nombre, recortado", { customer_first_name: " Anita " }, { customer_first_name: "Anita" }],
    ["apellido", { customer_last_name: "Demo" }, { customer_last_name: "Demo" }],
    ["teléfono", { phone_number: "3000000000" }, { phone_number: "3000000000" }],
    ["correo", { email: "otra@demo.com" }, { email: "otra@demo.com" }],
    ["dirección", { home_address: "Calle Falsa 456" }, { home_address: "Calle Falsa 456" }],
    ["sede", { id_branch: IDS.valledupar }, { id_branch: IDS.valledupar }],
    ["estado", { customer_state: false }, { customer_state: false }],
  ])("envía solo el campo cambiado: %s", (_campo, changes, expected) => {
    expect(toUpdatePayload({ ...formOf(ana()), ...changes }, ana())).toStrictEqual(expected);
  });

  test("los espacios sobrantes no son un cambio", () => {
    const original = { ...ana(), customer_last_name: " Prueba " };

    expect(toUpdatePayload({ ...formOf(original), customer_last_name: "Prueba" }, original)).toStrictEqual({});
    expect(toUpdatePayload({ ...formOf(ana()), customer_last_name: "Prueba  " }, ana())).toStrictEqual({});
  });

  test("a un cliente sin sede se le puede asignar una", () => {
    const original = { ...ana(), branch: null as unknown as Customer["branch"] };

    expect(toUpdatePayload({ ...formOf(original), id_branch: IDS.bogota }, original)).toStrictEqual({
      id_branch: IDS.bogota,
    });
  });

  test("un formulario sin estado no reactiva al cliente", () => {
    const eva = db.customers[2];

    expect(toUpdatePayload({ ...formOf(eva), customer_state: undefined }, eva)).toStrictEqual({});
  });

  test.each([
    ["otro orden no es un cambio", ["b", "a"], {}],
    ["si cambia, va la lista completa", ["a", "c"], { customer_diagnosis: ["a", "c"] }],
    ["uno repetido en lugar de otro es un cambio", ["a", "a"], { customer_diagnosis: ["a", "a"] }],
  ])("diagnósticos: %s", (_caso, customer_diagnosis, expected) => {
    const original = conDiagnosticos("a", "b");

    expect(toUpdatePayload({ ...formOf(original), customer_diagnosis }, original)).toStrictEqual(expected);
  });

  test("sin diagnósticos previos, el primero se envía", () => {
    const original = { ...ana(), customer_diagnosis: null };

    expect(toUpdatePayload(formOf(original), original)).toStrictEqual({});
    expect(toUpdatePayload({ ...formOf(original), customer_diagnosis: ["a"] }, original)).toStrictEqual({
      customer_diagnosis: ["a"],
    });
  });

  test.each(["phone_number", "email", "home_address"] as const)("%s vacío no se envía", (field) => {
    const pending = { ...ana(), [field]: null };

    expect(toUpdatePayload({ ...formOf(ana()), [field]: "" }, pending)).toStrictEqual({});
    expect(toUpdatePayload({ ...formOf(ana()), [field]: " " }, ana())).toStrictEqual({});
    // Completar un dato pendiente sí es un cambio
    expect(toUpdatePayload(formOf(ana()), pending)).toStrictEqual({ [field]: ana()[field] });
  });
});

test("toCreatePayload recorta los textos y envía todos los campos", () => {
  const payload = toCreatePayload({
    customer_document: " 900000009 ",
    document_type: "CC",
    customer_first_name: " Sara ",
    customer_last_name: " Demo ",
    phone_number: " 3000000009 ",
    email: " sara@demo.com ",
    home_address: " Calle Falsa 9 ",
    customer_diagnosis: ["a"],
    id_branch: IDS.bogota,
  });

  expect(payload).toStrictEqual({
    customer_document: "900000009",
    document_type: "CC",
    customer_first_name: "Sara",
    customer_last_name: "Demo",
    phone_number: "3000000009",
    email: "sara@demo.com",
    home_address: "Calle Falsa 9",
    customer_diagnosis: ["a"],
    customer_state: true,
    id_branch: IDS.bogota,
  });
});
