import { act, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { useAuthStore } from "@/app/stores/authStore";
import { CREDENTIALS, db } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
import { renderApp } from "@/test/renderApp";
import { server } from "@/test/server";

const SAVED = "Gestión de cliente actualizada correctamente";

const openDetail = async (user: UserEvent, name: string) => {
  const row = (await screen.findByRole("cell", { name: new RegExp(name) })).closest("tr")!;
  await user.click(within(row).getByRole("button", { name: "Open menu" }));
  await user.click(await screen.findByRole("menuitem", { name: "Ver" }));
  // Espera los datos de ese cliente, no los de uno abierto antes
  await screen.findByRole("heading", { name });
};

const openFollowUp = async (user: UserEvent, name: string) => {
  await openDetail(user, name);
  await user.click(screen.getByRole("button", { name: "Gestionar seguimiento" }));
};

const typeAndSave = async (user: UserEvent) => {
  await user.type(await screen.findByLabelText("Comentario"), "Llamar la otra semana");
  await user.click(screen.getByRole("button", { name: "Guardar" }));
};

/** Abre el seguimiento de Ana, escribe el comentario y guarda. */
const saveFollowUp = async (user: UserEvent) => {
  await openFollowUp(user, "Ana Prueba");
  await typeAndSave(user);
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

test("el diálogo se cierra sin esperar la recarga de la lista", async () => {
  server.use(
    http.patch("*/v1/customer-service/manage/:id", () => {
      server.use(http.get("*/v1/customer-service/list-all", () => new Promise<Response>(() => {})));
      return HttpResponse.json({ id_customer_service: "seguimiento-1" });
    }),
  );
  const { user } = renderApp("/dashboard");

  await saveFollowUp(user);

  await expectToasts(SAVED);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

test.each([
  // Sin respuesta propia: al soltarla contesta la API simulada
  ["se confirma", () => undefined, SAVED],
  [
    "falla",
    () => HttpResponse.json({ detail: "400: Otro motivo" }, { status: 400 }),
    "El servidor rechazó la operación: Otro motivo",
  ],
])("si un guardado anterior %s tarde, no toca el seguimiento abierto", async (_, answer, message) => {
  db.services.push({
    ...db.services[0],
    id_customer_service: "seguimiento-2",
    customer_document: "900000002",
    customer_full_name: "Luis Ejemplo",
  });
  let respond = () => {};
  const held = new Promise<void>((resolve) => (respond = resolve));
  server.use(
    http.patch("*/v1/customer-service/manage/seguimiento-1", async () => {
      await held;
      return answer();
    }),
  );
  const { user } = renderApp("/dashboard");
  await saveFollowUp(user);
  await user.keyboard("{Escape}");
  await openFollowUp(user, "Luis Ejemplo");
  const comment = await screen.findByLabelText("Comentario");
  expect(comment).toHaveValue("");
  await user.type(comment, "Confirmar la entrega");

  respond();
  await expectToasts(message);

  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByLabelText("Comentario")).toHaveValue("Confirmar la entrega");
});

test("los diagnósticos se piden al abrir el diálogo, una sola vez", async () => {
  let requests = 0;
  // Sin respuesta propia: contesta la API simulada
  server.use(
    http.get("*/v2/diagnoses/list-all", () => {
      requests++;
    }),
  );
  const { user, router } = renderApp("/dashboard");
  expect(await screen.findByRole("cell", { name: /Ana Prueba/ })).toBeInTheDocument();
  expect(requests).toBe(0);

  const openAndClose = async () => {
    await user.click(screen.getByRole("button", { name: "Nuevo cliente" }));
    await user.click(await screen.findByRole("button", { name: "Agregar Diagnóstico" }));
    await user.click(screen.getByLabelText("Diagnostico 1"));
    await user.click(await screen.findByRole("option", { name: "Diagnóstico Demo" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  };
  await openAndClose();
  await openAndClose();
  expect(requests).toBe(1);

  // Tampoco se piden otra vez desde Clientes
  await act(() => router.navigate("/clientes"));
  expect(await screen.findByText("900000001")).toBeInTheDocument();
  await openAndClose();
  expect(requests).toBe(1);
});

test("Nuevo cliente abre un solo diálogo", async () => {
  const { user } = renderApp("/dashboard");

  await user.click(await screen.findByRole("button", { name: "Nuevo cliente" }));

  await screen.findAllByRole("dialog", { hidden: true });
  expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
});

test("si fallan los diagnósticos, el diálogo dice el motivo y permite reintentar", async () => {
  server.use(
    http.get("*/v2/diagnoses/list-all", () => HttpResponse.json({ detail: "400: Sin lista" }, { status: 400 }), {
      once: true,
    }),
  );
  const { user } = renderApp("/dashboard");
  await user.click(await screen.findByRole("button", { name: "Nuevo cliente" }));
  const dialog = await screen.findByRole("dialog");
  await user.type(within(dialog).getByLabelText("Nombre"), "Nora");
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "El servidor rechazó la operación: Sin lista",
  );
  expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(0);

  await user.click(within(dialog).getByRole("button", { name: "Reintentar" }));
  await waitFor(() => expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument());
  // Reintentar no envía el formulario ni borra lo escrito
  expect(within(dialog).getByLabelText("Nombre")).toHaveValue("Nora");
  expect(screen.queryByText("El documento es requerido")).not.toBeInTheDocument();
  await user.click(within(dialog).getByRole("button", { name: "Agregar Diagnóstico" }));
  await user.click(screen.getByLabelText("Diagnostico 1"));

  await user.click(await screen.findByRole("option", { name: "Diagnóstico Demo" }));
  expect(screen.getByLabelText("Diagnostico 1")).toHaveTextContent("Diagnóstico Demo");
});

test("si fallaron los diagnósticos, volver a abrir el diálogo los pide de nuevo", async () => {
  server.use(http.get("*/v2/diagnoses/list-all", () => HttpResponse.error(), { once: true }));
  const { user } = renderApp("/dashboard");
  await user.click(await screen.findByRole("button", { name: "Nuevo cliente" }));
  await within(await screen.findByRole("dialog")).findByRole("alert");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  await user.click(screen.getByRole("button", { name: "Nuevo cliente" }));
  await user.click(await screen.findByRole("button", { name: "Agregar Diagnóstico" }));
  await user.click(screen.getByLabelText("Diagnostico 1"));

  await user.click(await screen.findByRole("option", { name: "Diagnóstico Demo" }));
  expect(screen.getByLabelText("Diagnostico 1")).toHaveTextContent("Diagnóstico Demo");
  expect(screen.queryByText("No se pudo conectar con el servidor")).not.toBeInTheDocument();
});

test("reabrir el diálogo mientras cargan los diagnósticos no los pide otra vez", async () => {
  let requests = 0;
  server.use(
    http.get("*/v2/diagnoses/list-all", () => {
      requests++;
      return new Promise<Response>(() => {});
    }),
  );
  const { user } = renderApp("/dashboard");

  await user.click(await screen.findByRole("button", { name: "Nuevo cliente" }));
  await screen.findByRole("dialog");
  await waitFor(() => expect(requests).toBe(1));
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: "Nuevo cliente" }));
  await user.click(await screen.findByRole("button", { name: "Agregar Diagnóstico" }));

  expect(requests).toBe(1);
});

test.each([
  ["con el seguimiento abierto", openFollowUp],
  ["con el detalle de un cliente", openDetail],
])("si la sesión termina %s, nada de eso reaparece al volver a entrar", async (_, open) => {
  const { user } = renderApp("/dashboard");
  await open(user, "Ana Prueba");

  await act(async () => useAuthStore.getState().logout());
  await user.type(await screen.findByPlaceholderText("Correo"), CREDENTIALS.email);
  await user.type(screen.getByPlaceholderText("Contraseña"), CREDENTIALS.password);
  await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

  expect(await screen.findByText("Aquí puedes gestionar tus ventas y clientes.")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(await screen.findByRole("cell", { name: /Ana Prueba/ })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Ana Prueba" })).not.toBeInTheDocument();
});

test("si la sesión termina con un cliente nuevo abierto, el diálogo no reaparece al volver a entrar", async () => {
  const { user } = renderApp("/dashboard");
  await user.click(await screen.findByRole("button", { name: "Nuevo cliente" }));
  await screen.findByRole("dialog");

  await act(async () => useAuthStore.getState().logout());
  await user.type(await screen.findByPlaceholderText("Correo"), CREDENTIALS.email);
  await user.type(screen.getByPlaceholderText("Contraseña"), CREDENTIALS.password);
  await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));

  expect(await screen.findByRole("cell", { name: /Ana Prueba/ })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
