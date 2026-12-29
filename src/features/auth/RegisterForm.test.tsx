import { screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { roles } from "@/features/auth/types/userTypes";
import { db } from "@/test/db";
import { renderApp } from "@/test/renderApp";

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
