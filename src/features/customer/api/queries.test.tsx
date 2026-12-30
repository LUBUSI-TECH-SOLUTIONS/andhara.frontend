import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { describe, expect, test } from "vitest";
import { queryClient } from "@/app/queryClient";
import { db, findBranch, IDS } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
import { server } from "@/test/server";
import {
  customerKeys,
  refreshCustomers,
  seedCustomer,
  useCustomerByDocument,
  useCustomerHistory,
  useCustomerSearch,
} from "./queries";

const ANA = "900000001";
const LUIS = "900000002";
const CUSTOMERS = "*/v1/customer/customers";
const PURCHASES = "*/v1/customer/purchases";
const NO_CONNECTION = "No se pudo conectar con el servidor";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>
    {children}
    <Toaster />
  </QueryClientProvider>
);

/** Anota los parámetros de cada petición y deja que responda la API simulada. */
const recordRequests = (path: string) => {
  const requests: Record<string, string>[] = [];
  server.use(
    http.get(path, ({ request }) => {
      requests.push(Object.fromEntries(new URL(request.url).searchParams));
    }),
  );
  return requests;
};

/** Cada petición queda en espera hasta que la prueba la responde. */
const holdRequests = (path: string) => {
  const pending: ((response: Response) => void)[] = [];
  server.use(http.get(path, () => new Promise<Response>((resolve) => void pending.push(resolve))));
  return pending;
};

const failRequests = (path: string) => server.use(http.get(path, () => HttpResponse.error()));

const history = (total: number) => HttpResponse.json({ historical_purchases: total, purchases: [] });

/** Tiempo para que llegue una respuesta que debe ignorarse. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

describe("cliente por documento", () => {
  /** Guarda lo que se pintó en cada render, no solo lo último. */
  const visitAna = () => {
    const painted: unknown[] = [];
    const hook = renderHook(
      () => {
        const query = useCustomerByDocument(ANA);
        painted.push(query.data?.branch.id_branch);
        return query;
      },
      { wrapper },
    );
    return { ...hook, painted };
  };

  const loadAnaAndLeave = async () => {
    const { result, unmount } = visitAna();
    await waitFor(() => expect(result.current.data?.branch.id_branch).toBe(IDS.bogota));
    unmount();
  };

  test("no entrega datos de una visita anterior", async () => {
    await loadAnaAndLeave();
    db.customers[0].branch = findBranch(IDS.valledupar);

    const { result, painted } = visitAna();

    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data?.branch.id_branch).toBe(IDS.valledupar));
    expect(painted).not.toContain(IDS.bogota);
  });

  test("si falla al volver a entrar, no usa lo anterior", async () => {
    await loadAnaAndLeave();
    failRequests(CUSTOMERS);

    const { result, painted } = visitAna();

    await waitFor(() => expect(result.current.error?.message).toBe(NO_CONNECTION));
    expect(result.current.data).toBeUndefined();
    expect(painted).not.toContain(IDS.bogota);
  });

  test("cambiar de documento y volver pide otra vez", async () => {
    const requests = recordRequests(CUSTOMERS);
    const { result, rerender } = renderHook(({ document }) => useCustomerByDocument(document), {
      wrapper,
      initialProps: { document: ANA },
    });

    for (const document of [ANA, LUIS, ANA]) {
      rerender({ document });
      expect(result.current.data).toBeUndefined();
      await waitFor(() => expect(result.current.data?.customer_document).toBe(document));
    }

    expect(requests.map(({ search }) => search)).toEqual([ANA, LUIS, ANA]);
  });

  test("el cliente elegido se usa sin consultar", async () => {
    const requests = recordRequests(CUSTOMERS);
    const ana = db.customers[0];
    const visit = seedCustomer(ana);

    const { result } = renderHook(() => useCustomerByDocument(ANA, visit), { wrapper });

    expect(result.current.data).toEqual(ana);
    await settle();
    expect(requests).toHaveLength(0);
  });

  test("guardar al cliente elegido descarta la consulta en curso", async () => {
    const outdated = structuredClone(db.customers[0]);
    const pending = holdRequests(CUSTOMERS);
    const { result } = renderHook(() => useCustomerByDocument(ANA), { wrapper });
    await waitFor(() => expect(pending).toHaveLength(1));
    const chosen = { ...outdated, branch: findBranch(IDS.valledupar) };
    const expectChosen = async () => {
      expect(queryClient.getQueryState(customerKeys.byDocument(ANA))).toMatchObject({
        data: chosen,
        status: "success",
        fetchStatus: "idle",
        error: null,
      });
      // La pantalla se entera un instante después que la caché
      await waitFor(() => expect(result.current).toMatchObject({ data: chosen, error: null, isFetching: false }));
    };

    act(() => void seedCustomer(chosen));
    await expectChosen();

    pending[0](HttpResponse.json([outdated]));
    await settle();
    await expectChosen();
    expect(pending).toHaveLength(1);
  });

  test("encuentra el documento exacto", async () => {
    db.customers.unshift({ ...db.customers[1], customer_document: "9000000010" });
    const { result, rerender } = renderHook(({ document }) => useCustomerByDocument(document), {
      wrapper,
      initialProps: { document: ANA },
    });
    await waitFor(() => expect(result.current.data?.customer_first_name).toBe("Ana"));

    rerender({ document: "90000000" });

    await waitFor(() => expect(result.current.data).toBeNull());
  });

  test("sin documento no consulta", async () => {
    const requests = recordRequests(CUSTOMERS);
    const { result } = renderHook(() => useCustomerByDocument(undefined), { wrapper });

    await settle();

    expect(result.current).toMatchObject({ data: undefined, error: null, isFetching: false });
    expect(requests).toHaveLength(0);
  });
});

describe("historial", () => {
  const renderHistory = (document: string) =>
    renderHook((props) => useCustomerHistory(props.document), { wrapper, initialProps: { document } });

  test("si falla la recarga del historial, conserva lo cargado", async () => {
    const { result } = renderHistory(ANA);
    await waitFor(() => expect(result.current.history?.historical_purchases).toBe(11900));
    expect(result.current.isOutdated).toBe(false);
    failRequests(PURCHASES);

    act(() => refreshCustomers(ANA));

    await waitFor(() => expect(result.current.isOutdated).toBe(true));
    expect(result.current.history?.historical_purchases).toBe(11900);
  });

  test("el historial sigue marcado sin actualizar hasta que una recarga responde", async () => {
    const { result } = renderHistory(ANA);
    await waitFor(() => expect(result.current.history).toBeDefined());
    failRequests(PURCHASES);
    act(() => refreshCustomers(ANA));
    await waitFor(() => expect(result.current.isOutdated).toBe(true));

    const pending = holdRequests(PURCHASES);
    act(() => refreshCustomers(ANA));
    await waitFor(() => expect(pending).toHaveLength(1));
    await settle();
    expect(result.current.isOutdated).toBe(true);
    expect(result.current.history?.historical_purchases).toBe(11900);

    pending[0](history(2));
    await waitFor(() => expect(result.current.history?.historical_purchases).toBe(2));
    expect(result.current.isOutdated).toBe(false);
  });

  test("si falla la primera carga del historial, se puede reintentar", async () => {
    server.use(http.get(PURCHASES, () => HttpResponse.error(), { once: true }));
    const { result } = renderHistory(ANA);
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.error?.message).toBe(NO_CONNECTION));
    expect(result.current).toMatchObject({ history: undefined, isLoading: false, isOutdated: false });

    act(() => result.current.retry());

    await waitFor(() => expect(result.current.history?.historical_purchases).toBe(11900));
    expect(result.current.error).toBeNull();
  });

  test("una respuesta atrasada no reemplaza el historial de otro cliente", async () => {
    const pending = holdRequests(PURCHASES);
    const { result, rerender } = renderHistory(ANA);
    await waitFor(() => expect(pending).toHaveLength(1));
    rerender({ document: LUIS });
    await waitFor(() => expect(pending).toHaveLength(2));

    pending[1](history(2));
    await waitFor(() => expect(result.current.history?.historical_purchases).toBe(2));
    pending[0](history(1));
    await settle();

    expect(result.current.history?.historical_purchases).toBe(2);
  });

  test("refreshCustomers solo recarga el historial de ese cliente", async () => {
    const requests = recordRequests(PURCHASES);
    const ana = renderHistory(ANA);
    const luis = renderHistory(LUIS);
    await waitFor(() => expect(ana.result.current.history).toBeDefined());
    await waitFor(() => expect(luis.result.current.history).toBeDefined());

    act(() => refreshCustomers(ANA));

    await waitFor(() => expect(requests).toHaveLength(3));
    await settle();
    expect(requests.map(({ document }) => document)).toEqual([ANA, LUIS, ANA]);
  });

  test("refreshCustomers recarga las listas, no el cliente de la venta", async () => {
    const requests = recordRequests(CUSTOMERS);
    let listReads = 0;
    const { result } = renderHook(
      () => ({
        customer: useCustomerByDocument(ANA),
        list: useQuery({
          queryKey: customerKeys.list({ search: "", id_branch: null, pageIndex: 0, pageSize: 5 }),
          queryFn: () => ++listReads,
        }),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.customer.data).toBeDefined());
    await waitFor(() => expect(result.current.list.data).toBe(1));

    act(() => refreshCustomers(ANA));

    await waitFor(() => expect(result.current.list.data).toBe(2));
    await settle();
    expect(requests).toHaveLength(1);
  });

  test("refreshCustomers descarta una lectura en curso", async () => {
    const pending = holdRequests(PURCHASES);
    const { result } = renderHistory(ANA);
    await waitFor(() => expect(pending).toHaveLength(1));

    act(() => refreshCustomers(ANA));
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[0](history(1));
    await settle();
    expect(result.current.history).toBeUndefined();

    pending[1](history(2));
    await waitFor(() => expect(result.current.history?.historical_purchases).toBe(2));
  });
});

describe("búsqueda", () => {
  const renderSearch = (term: string) =>
    renderHook((props) => useCustomerSearch(props.term), { wrapper, initialProps: { term } });

  test("espera a que se termine de escribir y pide 20 clientes", async () => {
    const requests = recordRequests(CUSTOMERS);
    const { result, rerender } = renderSearch("");
    expect(result.current).toEqual({ customers: [], isLoading: false });

    rerender({ term: "Lu" });
    rerender({ term: " Luis " });

    expect(result.current).toEqual({ customers: [], isLoading: true });
    await waitFor(() => expect(result.current.customers.map((c) => c.customer_document)).toEqual([LUIS]));
    expect(result.current.isLoading).toBe(false);
    expect(requests).toEqual([{ search: "Luis", skip: "0", limit: "20" }]);

    // Con otro texto no se ofrecen los resultados anteriores
    rerender({ term: "Ana" });
    expect(result.current).toEqual({ customers: [], isLoading: true });
  });

  test("si falla, avisa una vez y termina de cargar", async () => {
    failRequests(CUSTOMERS);
    const { result } = renderSearch("Ana");

    await expectToasts(NO_CONNECTION);
    expect(result.current).toEqual({ customers: [], isLoading: false });
  });
});
