import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { beforeEach, expect, test, vi } from "vitest";
import { queryClient } from "@/app/queryClient";
import { db, findBranch, IDS } from "@/test/db";
import { server } from "@/test/server";
import { customerKeys } from "../api/queries";
import { resetCustomerView, useCustomerView } from "../store";
import { useCustomerList } from "./useCustomerList";

const CUSTOMERS = "*/v1/customer/customers";
const NO_CONNECTION = "No se pudo conectar con el servidor";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const showError = vi.spyOn(toast, "error");
beforeEach(() => {
  showError.mockClear();
  // Doce clientes: páginas de 5, 5 y 2
  const [ana] = db.customers;
  db.customers = Array.from({ length: 12 }, (_, i) => ({
    ...ana,
    customer_document: `doc-${i + 1}`,
    customer_first_name: `Persona${i + 1}`,
  }));
});

/** Documentos de las posiciones `from` a `to`, contando desde 1. */
const docs = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `doc-${from + i}`);

/** Monta la lista y guarda lo que se pintó en cada render, no solo lo último. */
const openList = () => {
  const painted: { pageIndex: number; isLoading: boolean; shown: string[] }[] = [];
  const hook = renderHook(
    () => {
      const list = useCustomerList();
      painted.push({
        pageIndex: list.pageIndex,
        isLoading: list.isLoading,
        shown: list.customers.map((c) => c.customer_document),
      });
      return list;
    },
    { wrapper },
  );
  const shown = () => hook.result.current.customers.map((c) => c.customer_document);
  const loaded = () => waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return { ...hook, painted, shown, loaded };
};

/** Anota los parámetros de cada petición; con `respond` se reemplaza la respuesta. */
const recordRequests = (respond?: () => Response) => {
  const requests: Record<string, string>[] = [];
  server.use(
    http.get(CUSTOMERS, ({ request }) => {
      requests.push(Object.fromEntries(new URL(request.url).searchParams));
      return respond?.();
    }),
  );
  return requests;
};

const disconnect = () => recordRequests(() => HttpResponse.error());

/** Tiempo para que llegue una respuesta o petición que no debe ocurrir. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

test("pide un registro de más", async () => {
  const requests = recordRequests();
  const { result, shown, loaded } = openList();
  await loaded();
  expect(shown()).toEqual(docs(1, 5));
  expect(result.current.hasNextPage).toBe(true);

  act(() => result.current.setPageIndex(2));
  await loaded();

  expect(shown()).toEqual(docs(11, 12));
  expect(result.current.hasNextPage).toBe(false);
  expect(requests).toEqual([
    { search: "", skip: "0", limit: "6" },
    { search: "", skip: "10", limit: "6" },
  ]);
});

test("cambiar búsqueda, sede o tamaño vuelve a la primera página", async () => {
  const requests = recordRequests();
  const { result, loaded } = openList();
  await loaded();

  for (const change of [
    () => result.current.setSearch("Persona"),
    () => result.current.setBranch(findBranch(IDS.bogota)),
    () => result.current.setPageSize(10),
    () => result.current.clearFilters(),
  ]) {
    act(() => result.current.setPageIndex(1));
    await loaded();
    act(change);
    expect(result.current).toMatchObject({ pageIndex: 0, isLoading: true, customers: [] });
    await loaded();
  }

  expect(requests.filter(({ skip }) => skip === "0")).toEqual([
    { search: "", skip: "0", limit: "6" },
    { search: "Persona", skip: "0", limit: "6" },
    { search: "Persona", skip: "0", limit: "6", id_branch: IDS.bogota },
    { search: "Persona", skip: "0", limit: "11", id_branch: IDS.bogota },
    { search: "", skip: "0", limit: "11" },
  ]);
});

test("cambiar de página no muestra filas hasta la respuesta", async () => {
  const requests = recordRequests();
  const { result, shown, loaded } = openList();
  await loaded();

  for (const [pageIndex, expected] of [[1, docs(6, 10)], [0, docs(1, 5)]] as const) {
    act(() => result.current.setPageIndex(pageIndex));
    expect(result.current).toMatchObject({ isLoading: true, customers: [], hasNextPage: false });
    await loaded();
    expect(shown()).toEqual(expected);
  }
  expect(requests).toHaveLength(3);
});

test("sin red, avanzar varias veces conserva la página y sus filas", async () => {
  const { result, painted, shown, loaded } = openList();
  await loaded();
  const requests = disconnect();

  for (const attempt of [1, 2]) {
    act(() => result.current.setPageIndex(1));
    expect(result.current.isLoading).toBe(true);
    await loaded();
    expect(result.current.pageIndex).toBe(0);
    expect(shown()).toEqual(docs(1, 5));
    expect(result.current.hasNextPage).toBe(true);
    expect(showError).toHaveBeenCalledTimes(attempt);
  }

  await settle();
  expect(showError).toHaveBeenLastCalledWith(NO_CONNECTION);
  expect(requests.map(({ skip }) => skip)).toEqual(["5", "5"]);
  // Nunca se pinta la página fallida como si no tuviera resultados
  expect(painted).not.toContainEqual({ pageIndex: 1, isLoading: false, shown: [] });
});

test("sin red, volver a una página ya vista conserva la actual", async () => {
  const { result, shown, loaded } = openList();
  await loaded();
  act(() => result.current.setPageIndex(1));
  await loaded();
  const requests = disconnect();

  act(() => result.current.setPageIndex(0));
  await loaded();

  expect(result.current.pageIndex).toBe(1);
  expect(shown()).toEqual(docs(6, 10));
  await settle();
  expect(requests).toHaveLength(1);
  expect(showError).toHaveBeenCalledTimes(1);
});

test("si falla una búsqueda, no quedan filas y volver a la anterior sin red deja la página 1", async () => {
  const { result, loaded } = openList();
  await loaded();
  act(() => result.current.setPageIndex(1));
  await loaded();
  disconnect();

  for (const [attempt, search] of ["Luis", ""].entries()) {
    act(() => result.current.setSearch(search));
    await loaded();
    await settle();
    expect(result.current).toMatchObject({ search, pageIndex: 0, customers: [], hasNextPage: false });
    expect(showError).toHaveBeenCalledTimes(attempt + 1);
  }
});

test("si falla la primera carga en otra página, se queda en ella sin filas", async () => {
  useCustomerView.getState().setPageIndex(1);
  const requests = disconnect();
  const { result, loaded } = openList();
  await loaded();
  await settle();

  expect(result.current).toMatchObject({ pageIndex: 1, customers: [], reloadError: null });
  expect(requests).toHaveLength(1);
  expect(showError).toHaveBeenCalledTimes(1);
});

test("una página vacía vuelve a la anterior", async () => {
  const { result, painted, shown, loaded } = openList();
  await loaded();
  act(() => result.current.setPageIndex(1));
  await loaded();
  db.customers.length = 10; // ya no hay tercera página
  const requests = recordRequests();

  act(() => result.current.setPageIndex(2));
  await loaded();

  expect(result.current.pageIndex).toBe(1);
  expect(shown()).toEqual(docs(6, 10));
  // La anterior se pide otra vez: lo guardado aún diría que hay una página siguiente
  expect(result.current.hasNextPage).toBe(false);
  expect(requests.map(({ skip }) => skip)).toEqual(["10", "5"]);
  expect(painted.filter((p) => !p.isLoading && p.shown.length === 0)).toEqual([]);
});

test("si falla la recarga tras guardar, conserva las filas", async () => {
  const { result, shown, loaded } = openList();
  await loaded();
  disconnect();

  await act(() => queryClient.invalidateQueries({ queryKey: customerKeys.all }));

  await waitFor(() => expect(result.current.reloadError?.message).toBe(NO_CONNECTION));
  expect(shown()).toEqual(docs(1, 5));
  expect(result.current.isLoading).toBe(false);
  expect(showError).not.toHaveBeenCalled();

  server.resetHandlers();
  await act(() => queryClient.invalidateQueries({ queryKey: customerKeys.all }));
  await waitFor(() => expect(result.current.reloadError).toBeNull());
});

test("una búsqueda atrasada no corta la carga de la más reciente", async () => {
  const release: Record<string, (response: Response) => void> = {};
  server.use(
    http.get(CUSTOMERS, ({ request }) => {
      const search = new URL(request.url).searchParams.get("search")!;
      return new Promise<Response>((resolve) => (release[search] = resolve));
    }),
  );
  const { result, shown, loaded } = openList();
  for (const search of ["vieja", "otra", "nueva"]) {
    act(() => result.current.setSearch(search));
    await waitFor(() => expect(release[search]).toBeDefined());
  }

  release.vieja(HttpResponse.json(db.customers.slice(0, 1)));
  release.otra(HttpResponse.error());
  await settle();
  expect(result.current).toMatchObject({ isLoading: true, customers: [] });
  expect(showError).not.toHaveBeenCalled();

  release.nueva(HttpResponse.json(db.customers.slice(1, 2)));
  await loaded();
  expect(shown()).toEqual(["doc-2"]);
});

test("cerrar sesión borra la búsqueda y la página", () => {
  const view = useCustomerView.getState();
  view.setPageSize(20);
  view.setBranch(findBranch(IDS.bogota));
  view.setSearch("Ana");
  view.setPageIndex(3);
  expect(useCustomerView.getState()).toMatchObject({ search: "Ana", pageIndex: 3, pageSize: 20 });

  resetCustomerView();

  expect(useCustomerView.getState()).toMatchObject({ search: "", branch: null, pageIndex: 0, pageSize: 5 });
});
