import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { expect, onTestFinished, test, vi } from "vitest";
import { server } from "@/test/server";
import { useCustomerStore } from "./customerStore";

const store = () => useCustomerStore.getState();

/** El historial de cada documento responde cuando la prueba lo libera. */
const holdPurchases = () => {
  const release: Record<string, (response: Response) => void> = {};
  server.use(
    http.get("*/v1/customer/purchases", ({ request }) => {
      const document = new URL(request.url).searchParams.get("document")!;
      return new Promise<Response>((resolve) => (release[document] = resolve));
    }),
  );
  return release;
};

const history = (total: number) => HttpResponse.json({ historical_purchases: total, purchases: [] });

test("una respuesta atrasada no reemplaza el historial más reciente", async () => {
  const release = holdPurchases();
  const first = store().fetchCustomerPurchases("A");
  const second = store().fetchCustomerPurchases("B");
  await vi.waitFor(() => expect(Object.keys(release)).toHaveLength(2));

  release.B(history(2));
  await second;
  release.A(history(1));
  await first;

  expect(store().customerPurchase?.historical_purchases).toBe(2);
});

test("un fallo atrasado no avisa ni corta la carga en curso", async () => {
  const release = holdPurchases();
  const error = vi.spyOn(toast, "error");
  const first = store().fetchCustomerPurchases("A");
  const second = store().fetchCustomerPurchases("B");
  await vi.waitFor(() => expect(Object.keys(release)).toHaveLength(2));

  release.A(HttpResponse.error());
  await first;
  expect(error).not.toHaveBeenCalled();
  expect(store().isLoading).toBe(true);

  release.B(history(2));
  await second;
  expect(store().isLoading).toBe(false);
  error.mockRestore();
});

test("una recarga atrasada que falla no marca el historial más reciente", async () => {
  const release = holdPurchases();
  const reload = store().fetchCustomerPurchases("A", { keepHistory: true });
  const next = store().fetchCustomerPurchases("B");
  await vi.waitFor(() => expect(Object.keys(release)).toHaveLength(2));

  release.B(history(2));
  await next;
  release.A(HttpResponse.error());
  await reload;

  expect(store().isHistoryOutdated).toBe(false);
  expect(store().customerPurchase?.historical_purchases).toBe(2);
});

/** Cada consulta de la lista responde cuando la prueba la libera. */
const holdCustomers = () => {
  const release: ((response: Response) => void)[] = [];
  server.use(
    http.get("*/v1/customer/customers", () => new Promise<Response>((resolve) => release.push(resolve))),
  );
  return release;
};

test("una búsqueda atrasada no corta la carga de la más reciente", async () => {
  const release = holdCustomers();
  const first = store().fetchCustomers();
  await vi.waitFor(() => expect(release).toHaveLength(1));
  const second = store().fetchCustomers();
  await vi.waitFor(() => expect(release).toHaveLength(2));

  release[0](HttpResponse.json([]));
  await first;
  expect(store().isLoading).toBe(true);

  release[1](HttpResponse.json([]));
  await second;
  expect(store().isLoading).toBe(false);
});

test("un fallo atrasado de la lista se ignora", async () => {
  const release = holdCustomers();
  const error = vi.spyOn(toast, "error");
  onTestFinished(() => error.mockRestore());
  const first = store().fetchCustomers();
  await vi.waitFor(() => expect(release).toHaveLength(1));
  const second = store().fetchCustomers();
  await vi.waitFor(() => expect(release).toHaveLength(2));

  release[1](HttpResponse.json([]));
  await second;
  release[0](HttpResponse.error());
  await first;

  expect(error).not.toHaveBeenCalled();
  expect(store().error).toBeNull();
});

test("tras una búsqueda fallida, volver a la anterior sin respuesta deja la página 1", async () => {
  const rows = Array.from({ length: 6 }, () => ({}));
  server.use(http.get("*/v1/customer/customers", () => HttpResponse.json(rows)));
  await store().goToPage(1);
  server.use(http.get("*/v1/customer/customers", () => HttpResponse.error()));

  store().setSearch("Luis");
  await store().goToPage(0);
  store().setSearch("");
  await store().goToPage(0);

  expect(store().pageIndex).toBe(0);
  expect(store().displayedCustomers).toEqual([]);
});
