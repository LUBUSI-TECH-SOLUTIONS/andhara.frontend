import { screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect, test } from "vitest";
import { useAuthStore } from "@/app/stores/authStore";
import { CREDENTIALS } from "@/test/db";
import { createToken } from "@/test/handlers";
import { renderApp } from "@/test/renderApp";

const submitLogin = async (user: UserEvent, password: string) => {
  await user.type(screen.getByPlaceholderText("Correo"), CREDENTIALS.email);
  await user.type(screen.getByPlaceholderText("Contraseña"), password);
  await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
};

test("con credenciales correctas entra al dashboard y guarda el token", async () => {
  const { user } = renderApp("/login", { token: null });
  await submitLogin(user, CREDENTIALS.password);
  expect(await screen.findByText("Aquí puedes gestionar tus ventas y clientes.")).toBeInTheDocument();
  expect(localStorage.getItem("authToken")).toBeTruthy();
});

test("con contraseña incorrecta sigue en login y no guarda token", async () => {
  const { user } = renderApp("/login", { token: null });
  await submitLogin(user, "incorrecta");
  await waitFor(() => expect(useAuthStore.getState().error).toBeTruthy());
  expect(await screen.findByText("Correo o contraseña incorrectos")).toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "Iniciar sesión" })).toBeEnabled();
  expect(localStorage.getItem("authToken")).toBeNull();
});

test("tras un intento fallido, el siguiente correcto entra al dashboard", async () => {
  const { user } = renderApp("/login", { token: null });
  await submitLogin(user, "incorrecta");
  await screen.findByText("Correo o contraseña incorrectos");
  await user.clear(screen.getByPlaceholderText("Contraseña"));
  await user.type(screen.getByPlaceholderText("Contraseña"), CREDENTIALS.password);
  await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
  expect(await screen.findByText("Aquí puedes gestionar tus ventas y clientes.")).toBeInTheDocument();
});

test.each([
  ["sin token", null],
  ["con token vencido", createToken(-60)],
  ["con token dañado", "no-es-un-jwt"],
])("%s, una ruta protegida lleva a login", async (_caso, token) => {
  renderApp("/clientes", { token });
  expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
  expect(localStorage.getItem("authToken")).toBeNull();
});
