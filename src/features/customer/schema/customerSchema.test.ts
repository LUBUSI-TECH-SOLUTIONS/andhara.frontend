import { describe, expect, test } from "vitest";
import { customerSchema, type CustomerFormValue } from "@/features/customer/schema/customerSchema";
import type { Customer } from "@/features/customer/types/customerTypes";
import { toCreatePayload, toUpdatePayload } from "@/features/customer/utils/customerPayload";
import { db, IDS } from "@/test/db";

const NEW: CustomerFormValue = {
  customer_document: "900000009",
  document_type: "CC",
  customer_first_name: "Nora",
  customer_last_name: "Nueva",
  phone_number: "3000000009",
  email: "nora@demo.com",
  home_address: "Calle Falsa 123",
  customer_diagnosis: [IDS.diagnostico],
  customer_state: true,
  id_branch: IDS.bogota,
};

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

/** El primer mensaje de cada campo, que es el que muestra el formulario. `{}` si es válido. */
const errorsOf = (original: Customer | null, values: CustomerFormValue) => {
  const errors: Record<string, string> = {};
  for (const { path, message } of customerSchema(original).safeParse(values).error?.issues ?? []) {
    errors[path.join(".")] ??= message;
  }
  return errors;
};

const createErrors = (changes: Partial<CustomerFormValue>) => errorsOf(null, { ...NEW, ...changes });
const editErrors = (original: Customer, changes: Partial<CustomerFormValue> = {}) =>
  errorsOf(original, { ...formOf(original), ...changes });

const ana = () => db.customers[0];
const eva = () => db.customers[2];

const REQUIRED = [
  ["customer_first_name", "El nombre es requerido"],
  ["customer_last_name", "El apellido es requerido"],
  ["phone_number", "El teléfono es requerido"],
  ["email", "El correo es requerido"],
  ["home_address", "La dirección es requerida"],
] as const;

describe("correo de cliente", () => {
  test.each(["ana@demo.co", "ana@demo.com.co", "ana@demo.com"])("acepta %s", (email) => {
    expect(createErrors({ email })).toEqual({});
  });

  test.each(["ana@demo", "ana"])("rechaza %s", (email) => {
    expect(createErrors({ email })).toEqual({ email: "El correo debe tener un formato válido" });
  });
});

describe("al crear", () => {
  test.each(["300000000", "30000000001", "300000000a"])("rechaza el teléfono %s", (phone_number) => {
    expect(createErrors({ phone_number })).toEqual({ phone_number: "El teléfono debe tener 10 dígitos" });
  });

  test("recorta los textos antes de validar", () => {
    const values = { ...NEW, customer_document: " 900000009 ", phone_number: " 3000000009 ", email: " nora@demo.com " };

    const parsed = customerSchema(null).parse(values);

    expect(parsed).toEqual(NEW);
    expect(toCreatePayload(parsed)).toEqual(NEW);
  });

  test.each(REQUIRED)("%s vacío o solo con espacios es un dato faltante", (field, message) => {
    expect(createErrors({ [field]: "" })).toEqual({ [field]: message });
    expect(createErrors({ [field]: " ".repeat(10) })).toEqual({ [field]: message });
  });

  test("un documento solo con espacios es un dato faltante", () => {
    expect(createErrors({ customer_document: " ".repeat(10) })).toEqual({
      customer_document: "El documento es requerido",
    });
  });

  test.each([
    ["customer_first_name", "El nombre no puede tener más de 100 caracteres"],
    ["customer_last_name", "El apellido no puede tener más de 100 caracteres"],
  ])("%s admite hasta 100 caracteres", (field, message) => {
    expect(createErrors({ [field]: "a".repeat(100) })).toEqual({});
    expect(createErrors({ [field]: "a".repeat(101) })).toEqual({ [field]: message });
  });

  test("exige un diagnóstico", () => {
    expect(createErrors({ customer_diagnosis: [] })).toEqual({
      customer_diagnosis: "Al menos un diagnóstico es requerido",
    });
  });
});

describe("al editar", () => {
  test("acepta los datos que ya estaban vacíos", () => {
    expect(editErrors(eva())).toEqual({});
    expect(editErrors({ ...eva(), customer_diagnosis: null })).toEqual({});
    expect(editErrors(eva(), { phone_number: "  ", email: "  ", home_address: "  " })).toEqual({});
  });

  test.each(REQUIRED)("no deja vaciar %s", (field, message) => {
    expect(editErrors(ana(), { [field]: "" })).toEqual({ [field]: message });
    expect(editErrors(ana(), { [field]: " ".repeat(10) })).toEqual({ [field]: message });
  });

  test("no deja quitar todos los diagnósticos", () => {
    expect(editErrors(ana(), { customer_diagnosis: [] })).toEqual({
      customer_diagnosis: "Al menos un diagnóstico es requerido",
    });
  });

  test("una dirección antigua solo se valida si cambia", () => {
    const original = { ...ana(), home_address: "Cl 1" };

    expect(editErrors(original)).toEqual({});
    expect(editErrors(original, { home_address: " Cl 1 " })).toEqual({});
    expect(editErrors(original, { home_address: "Cl 2" })).toEqual({
      home_address: "La dirección debe tener al menos 6 caracteres",
    });
  });

  test("un dato pendiente se valida al completarlo", () => {
    expect(editErrors(eva(), { phone_number: "300" })).toEqual({ phone_number: "El teléfono debe tener 10 dígitos" });
    expect(editErrors(eva(), { phone_number: "3000000009" })).toEqual({});
  });

  test("no valida el documento ni su tipo", () => {
    const original = { ...ana(), customer_document: "12345", document_type: "XX" as Customer["document_type"] };

    expect(editErrors(original)).toEqual({});
  });

  test.each([
    ["con diagnósticos", ana],
    ["sin diagnósticos", eva],
  ])("un cliente %s no admite una fila sin elegir", (_, original) => {
    const own = formOf(original()).customer_diagnosis;

    expect(editErrors(original(), { customer_diagnosis: [...own, ""] })).toEqual({
      [`customer_diagnosis.${own.length}`]: "Debe seleccionar un diagnóstico",
    });
  });
});

// Un cambio aceptado que no se envía cerraría el diálogo, o avisaría un éxito, sin guardarlo
test.each([
  ["Ana", ana],
  ["Eva, con datos pendientes", eva],
])("lo que se acepta como cambio se envía: %s", (_, getOriginal) => {
  const original = getOriginal();
  const texts = ["", "   ", "a", "Nuevo valor", "3000000009", "otra@demo.com"];

  for (const [field] of REQUIRED) {
    for (const text of [...texts, original[field] ?? ""]) {
      const parsed = customerSchema(original).safeParse({ ...formOf(original), [field]: text });
      if (!parsed.success) continue;
      const changed = text.trim() !== (original[field] ?? "");
      expect(toUpdatePayload(parsed.data, original)).toEqual(changed ? { [field]: text.trim() } : {});
    }
  }
});

describe("sede al editar", () => {
  const retired = () => ({ ...ana(), branch: { ...ana().branch!, id_branch: "sede-retirada" } });

  test("se acepta la que ya tenía, aunque no esté en la lista", () => {
    expect(editErrors(retired())).toEqual({});
  });

  test("no se acepta otra que no esté en la lista", () => {
    expect(editErrors(retired(), { id_branch: "otra" })).toEqual({ id_branch: "La sucursal es requerida" });
    expect(editErrors(ana(), { id_branch: "sede-retirada" })).toEqual({ id_branch: "La sucursal es requerida" });
  });

  test("es obligatoria si no tenía", () => {
    expect(editErrors({ ...ana(), branch: null })).toEqual({ id_branch: "La sucursal es requerida" });
  });
});
