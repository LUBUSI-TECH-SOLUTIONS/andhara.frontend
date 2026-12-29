import { screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { roles } from "@/features/auth/types/userTypes";
import { db } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
import { renderApp } from "@/test/renderApp";
import { server } from "@/test/server";

const registerUser = async (user: UserEvent) => {
  await user.click(screen.getByRole("tab", { name: "Registrar" }));
  await user.type(screen.getByLabelText("Correo"), "nuevo@demo.com");
  await user.type(screen.getByLabelText("Contraseña"), "clave1234");
  await user.type(screen.getByLabelText("Confirmar contraseña"), "clave1234");
  await user.click(screen.getByRole("button", { name: "Registrar" }));
};

test("al registrar un usuario hay un solo aviso y se limpia el formulario", async () => {
  const { user } = renderApp("/usuarios");

  await registerUser(user);

  await expectToasts("El usuario nuevo@demo.com se registro correctamente");
  await waitFor(() => expect(screen.getByLabelText("Correo")).toHaveValue(""));
  expect(db.users.map((u) => u.email)).toContain("nuevo@demo.com");
});

test("si falla el registro, solo se avisa el error y se conserva lo escrito", async () => {
  server.use(
    http.post("*/v1/auth/create-user", () =>
      HttpResponse.json({ detail: "400: Otro motivo" }, { status: 400 }),
    ),
  );
  const { user } = renderApp("/usuarios");

  await registerUser(user);

  await expectToasts("El servidor rechazó la operación: Otro motivo");
  expect(screen.getByLabelText("Correo")).toHaveValue("nuevo@demo.com");
  expect(screen.getByRole("button", { name: "Registrar" })).toBeEnabled();
});

test("un segundo registro usa el rol que se ve, aunque no se toque", async () => {
  const { user } = renderApp("/usuarios");
  await user.click(screen.getByRole("tab", { name: "Registrar" }));
  await user.click(screen.getByRole("combobox", { name: "Rol" }));
  await user.click(await screen.findByRole("option", { name: "Operador Cali" }));
  const fill = async (email: string) => {
    await user.type(screen.getByLabelText("Correo"), email);
    await user.type(screen.getByLabelText("Contraseña"), "clave1234");
    await user.type(screen.getByLabelText("Confirmar contraseña"), "clave1234");
  };
  await fill("primero@demo.com");
  await user.click(screen.getByRole("button", { name: "Registrar" }));
  await waitFor(() => expect(screen.getByLabelText("Correo")).toHaveValue(""));
  await waitFor(() => expect(screen.getByRole("button", { name: "Registrar" })).toBeEnabled());

  await fill("segundo@demo.com");
  const visible = screen.getByRole("combobox", { name: "Rol" }).textContent;
  await user.click(screen.getByRole("button", { name: "Registrar" }));
  await waitFor(() => expect(db.users.map((u) => u.email)).toContain("segundo@demo.com"));

  const sent = db.users.find((u) => u.email === "segundo@demo.com")!.role;
  expect(roles.find((r) => r.role === sent)?.label).toBe(visible);
});
