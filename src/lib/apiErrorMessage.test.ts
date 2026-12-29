import { expect, test } from "vitest";
import { getApiErrorMessage } from "./apiErrorMessage";

test.each([
  [400, "400: Product with id 1111 does not have enough stock", "No hay stock suficiente de uno de los productos"],
  [400, "400: Product is inactive 1111", "Uno de los productos está inactivo"],
  [400, "400: Customer inactive. Document 900000003", "El cliente está inactivo"],
  [401, "Loing failed - Invalid login credentials", "Correo o contraseña incorrectos"],
  [409, "El correo ya está registrado", "El servidor rechazó la operación: El correo ya está registrado"],
  [400, "400: Otro motivo", "El servidor rechazó la operación: Otro motivo"],
  [422, [{ loc: ["body", "email"], msg: "x" }], "Hay datos no válidos. Revisa el formulario"],
  [500, "Traceback", "El servidor tuvo un problema. Inténtalo de nuevo más tarde"],
])("%s %j", (status, detail, expected) =>
  expect(getApiErrorMessage(status, { detail })).toBe(expected));

test("sin respuesta del servidor", () =>
  expect(getApiErrorMessage(undefined, undefined)).toBe("No se pudo conectar con el servidor"));

test("usa message cuando no hay detail", () =>
  expect(getApiErrorMessage(400, { message: "Otro motivo" })).toBe("Otro motivo"));

test.each([undefined, "", "<html>", {}, { detail: null }])("respuesta sin motivo: %j", (data) =>
  expect(getApiErrorMessage(400, data)).toBe("El servidor rechazó la operación"));
