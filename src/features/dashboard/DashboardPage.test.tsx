import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { db } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
import { renderApp } from "@/test/renderApp";
import { server } from "@/test/server";

const SAVED = "Gestión de cliente actualizada correctamente";

/** Abre el seguimiento de Ana, escribe el comentario y guarda. */
const saveFollowUp = async (user: UserEvent) => {
  const row = (await screen.findByRole("cell", { name: /Ana Prueba/ })).closest("tr")!;
  await user.click(within(row).getByRole("button", { name: "Open menu" }));
  await user.click(await screen.findByRole("menuitem", { name: "Ver" }));
  await user.click(await screen.findByRole("button", { name: "Gestionar seguimiento" }));
  await user.type(await screen.findByLabelText("Comentario"), "Llamar la otra semana");
  await user.click(screen.getByRole("button", { name: "Guardar" }));
};

test("al guardar el seguimiento hay un solo aviso y se cierra el diálogo", async () => {
  const { user } = renderApp("/dashboard");

  await saveFollowUp(user);

  await expectToasts(SAVED);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(db.services[0].contact_comment).toBe("Llamar la otra semana");
});

test("si falla el seguimiento, solo se avisa el error y el diálogo conserva el comentario", async () => {
  server.use(
    http.patch("*/v1/customer-service/manage/:id", () =>
      HttpResponse.json({ detail: "400: Otro motivo" }, { status: 400 }),
    ),
  );
  const { user } = renderApp("/dashboard");

  await saveFollowUp(user);

  await expectToasts("El servidor rechazó la operación: Otro motivo");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByLabelText("Comentario")).toHaveValue("Llamar la otra semana");
  await waitFor(() => expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled());
});

test("si solo falla la recarga de la lista, el seguimiento se confirma y el diálogo se cierra", async () => {
  server.use(
    http.patch("*/v1/customer-service/manage/:id", () => {
      server.use(http.get("*/v1/customer-service/list-all", () => HttpResponse.error()));
      return HttpResponse.json({ id_customer_service: "seguimiento-1" });
    }),
  );
  const { user } = renderApp("/dashboard");

  await saveFollowUp(user);

  expect(await screen.findByText(SAVED)).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});
