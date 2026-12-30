import { onlineManager, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { afterEach, describe, expect, test, vi } from "vitest";
import { queryClient } from "@/app/queryClient";
import { db, findBranch, IDS } from "@/test/db";
import { expectToasts } from "@/test/expectToasts";
import { server } from "@/test/server";
import type { Customer, CustomerRequest } from "../types/customerTypes";
import { customerApi } from "./customerApi";
import {
  customerKeys,
  refreshCustomers,
  seedCustomer,
  useCreateCustomer,
  useCustomerByDocument,
  useCustomerHistory,
  useCustomerSearch,
  useDiagnoses,
  useIsSavingCustomers,
  useSetCustomerActive,
  useUpdateCustomer,
  type CustomerListPage,
  type ListParams,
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
        painted.push(query.data?.branch?.id_branch);
        return query;
      },
      { wrapper },
    );
    return { ...hook, painted };
  };

  const loadAnaAndLeave = async () => {
    const { result, unmount } = visitAna();
    await waitFor(() => expect(result.current.data?.branch?.id_branch).toBe(IDS.bogota));
    unmount();
  };

  test("no entrega datos de una visita anterior", async () => {
    await loadAnaAndLeave();
    db.customers[0].branch = findBranch(IDS.valledupar);

    const { result, painted } = visitAna();

    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data?.branch?.id_branch).toBe(IDS.valledupar));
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

  test("un fallo atrasado no corta ni marca el historial de otro cliente", async () => {
    const { result, rerender } = renderHistory(ANA);
    await waitFor(() => expect(result.current.history).toBeDefined());
    const pending = holdRequests(PURCHASES);
    act(() => refreshCustomers(ANA));
    await waitFor(() => expect(pending).toHaveLength(1));
    rerender({ document: LUIS });
    await waitFor(() => expect(pending).toHaveLength(2));

    pending[0](HttpResponse.error());
    await settle();
    expect(result.current).toMatchObject({ history: undefined, isLoading: true, error: null, isOutdated: false });

    pending[1](history(2));
    await waitFor(() => expect(result.current.history?.historical_purchases).toBe(2));
    expect(result.current.isOutdated).toBe(false);
    expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(0);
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

describe("escrituras", () => {
  const CREATE = "*/v1/customer/create-customer";
  const UPDATE = "*/v1/customer/update-customer/:document";
  const TOGGLE = "*/v1/customer/toggle-customer/:document";
  const FIRST_PAGE: ListParams = { search: "", id_branch: null, pageIndex: 0, pageSize: 5 };
  const BOGOTA_PAGE: ListParams = { ...FIRST_PAGE, id_branch: IDS.bogota };

  afterEach(() => onlineManager.setOnline(true));

  const useWrites = () => ({
    create: useCreateCustomer(),
    update: useUpdateCustomer(),
    setActive: useSetCustomerActive(),
    isSaving: useIsSavingCustomers(),
  });
  const renderWrites = () => renderHook(useWrites, { wrapper }).result;

  /** Una lista en pantalla, con la forma que guarda la caché. */
  const useList = (params: ListParams) =>
    useQuery<CustomerListPage>({
      queryKey: customerKeys.list(params),
      queryFn: async () => ({
        customers: await customerApi.list({ search: params.search, skip: 0, limit: 6, id_branch: params.id_branch }),
        hasNextPage: false,
      }),
    });

  const namesIn = (page: CustomerListPage | undefined) => page?.customers.map((c) => c.customer_first_name);

  const newCustomer = (): CustomerRequest => ({
    customer_document: "900000009",
    document_type: "CC",
    customer_first_name: "Sara",
    customer_last_name: "Demo",
    phone_number: "3000000009",
    email: "sara@demo.com",
    home_address: "Calle Falsa 9",
    customer_diagnosis: [IDS.diagnostico],
    customer_state: true,
    id_branch: IDS.bogota,
  });

  const rename = (document = ANA) => ({ document, changes: { customer_first_name: "Anita" } });

  test("editar reemplaza al cliente en todas las listas guardadas", async () => {
    const { result } = renderHook(
      () => ({ first: useList(FIRST_PAGE), bogota: useList(BOGOTA_PAGE), search: useCustomerSearch("Ana"), ...useWrites() }),
      { wrapper },
    );
    await waitFor(() => expect(namesIn(result.current.first.data)).toEqual(["Ana", "Luis", "Eva"]));
    await waitFor(() => expect(namesIn(result.current.bogota.data)).toEqual(["Ana", "Eva"]));
    await waitFor(() => expect(result.current.search.customers).toHaveLength(1));
    const reloads = holdRequests(CUSTOMERS);

    await act(() => result.current.update.mutateAsync(rename()));

    await expectToasts("Cliente actualizado correctamente");
    await waitFor(() => expect(reloads).toHaveLength(3));
    expect(namesIn(result.current.first.data)).toEqual(["Anita", "Luis", "Eva"]);
    expect(namesIn(result.current.bogota.data)).toEqual(["Anita", "Eva"]);
    expect(result.current.search.customers.map((c) => c.customer_first_name)).toEqual(["Anita"]);
  });

  test("editar actualiza al cliente de una venta abierta", async () => {
    const { result } = renderHook(() => ({ customer: useCustomerByDocument(ANA), ...useWrites() }), { wrapper });
    await waitFor(() => expect(result.current.customer.data?.branch?.id_branch).toBe(IDS.bogota));
    const reloads = holdRequests(CUSTOMERS);

    await act(() => result.current.update.mutateAsync({ document: ANA, changes: { id_branch: IDS.valledupar } }));

    await waitFor(() => expect(reloads).toHaveLength(1));
    expect(result.current.customer.data?.branch?.id_branch).toBe(IDS.valledupar);
  });

  test.each([
    [true, "Cliente activado correctamente"],
    [false, "Cliente desactivado correctamente"],
  ])("cambiar el estado a %s avisa una vez y actualiza lo guardado", async (active, text) => {
    db.customers[0].customer_state = !active;
    const { result } = renderHook(
      () => ({ customer: useCustomerByDocument(ANA), list: useList(FIRST_PAGE), ...useWrites() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.customer.data?.customer_state).toBe(!active));
    await waitFor(() => expect(result.current.list.data).toBeDefined());
    const reloads = holdRequests(CUSTOMERS);

    await act(() => result.current.setActive.mutateAsync({ document: ANA, active }));

    await expectToasts(text);
    await waitFor(() => expect(reloads).toHaveLength(2));
    expect(result.current.customer.data?.customer_state).toBe(active);
    expect(result.current.list.data?.customers[0].customer_state).toBe(active);
  });

  test("editar completa la consulta de un documento que no existía, sin crear otras", async () => {
    queryClient.setQueryData<Customer | null>(customerKeys.byDocument(ANA), null);
    const result = renderWrites();

    await act(() => result.current.update.mutateAsync(rename()));
    await act(() => result.current.update.mutateAsync(rename(LUIS)));

    expect(queryClient.getQueryData(customerKeys.byDocument(ANA))).toEqual(db.customers[0]);
    expect(queryClient.getQueryState(customerKeys.byDocument(LUIS))).toBeUndefined();
  });

  test("una lectura anterior a la edición no la deshace", async () => {
    const old = structuredClone(db.customers);
    const { result } = renderHook(
      () => ({ customer: useCustomerByDocument(ANA), list: useList(FIRST_PAGE), ...useWrites() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.customer.data).toBeDefined());
    await waitFor(() => expect(result.current.list.data).toBeDefined());
    const pending = holdRequests(CUSTOMERS);
    act(() => void queryClient.invalidateQueries({ queryKey: customerKeys.all }));
    await waitFor(() => expect(pending).toHaveLength(2));

    await act(() => result.current.update.mutateAsync(rename()));
    await waitFor(() => expect(pending).toHaveLength(4));
    pending.slice(0, 2).forEach((answer) => answer(HttpResponse.json(old)));
    await settle();

    expect(result.current.customer.data?.customer_first_name).toBe("Anita");
    expect(namesIn(result.current.list.data)).toEqual(["Anita", "Luis", "Eva"]);
  });

  test("lo confirmado se escribe con las lecturas en curso ya canceladas", async () => {
    seedCustomer(db.customers[0]);
    holdRequests(CUSTOMERS);
    const { result } = renderHook(() => ({ list: useList(FIRST_PAGE), ...useWrites() }), { wrapper });
    await waitFor(() => expect(result.current.list.isFetching).toBe(true));
    const inFlight: number[] = [];
    const write = queryClient.setQueryData.bind(queryClient);
    const spy = vi.spyOn(queryClient, "setQueryData").mockImplementation((...args) => {
      inFlight.push(queryClient.isFetching({ queryKey: customerKeys.all }));
      return write(...args);
    });

    await act(() => result.current.update.mutateAsync(rename()));
    spy.mockRestore();

    expect(inFlight.length).toBeGreaterThan(0);
    expect(inFlight.every((count) => count === 0)).toBe(true);
  });

  // Si falla, no se sabe si quedó guardado: lo pedido antes tampoco sirve
  test.each(["con éxito", "con un fallo"])("una primera lectura en curso se pide otra vez tras editar %s", async (outcome) => {
    if (outcome === "con un fallo") server.use(http.patch(UPDATE, () => HttpResponse.error()));
    const old = structuredClone(db.customers);
    const pending = holdRequests(CUSTOMERS);
    const { result } = renderHook(
      () => ({ customer: useCustomerByDocument(ANA), list: useList(FIRST_PAGE), ...useWrites() }),
      { wrapper },
    );
    await waitFor(() => expect(pending).toHaveLength(2));

    await act(() => result.current.update.mutateAsync(rename()).catch(() => {}));
    await waitFor(() => expect(pending).toHaveLength(4));
    pending.slice(0, 2).forEach((answer) => answer(HttpResponse.json(old)));
    await settle();
    expect(result.current.customer.data).toBeUndefined();
    expect(result.current.list.data).toBeUndefined();

    db.customers[0].customer_first_name = "Actual";
    pending.slice(2).forEach((answer) => answer(HttpResponse.json(db.customers)));
    await waitFor(() => expect(result.current.customer.data?.customer_first_name).toBe("Actual"));
    await waitFor(() => expect(namesIn(result.current.list.data)).toEqual(["Actual", "Luis", "Eva"]));
  });

  test("editar a un cliente no presenta como actuales los datos anteriores de otro", async () => {
    const early = Date.now() - 60_000;
    const old = structuredClone(db.customers);
    queryClient.setQueryData(customerKeys.byDocument(LUIS), old[1], { updatedAt: early });
    queryClient.setQueryData(customerKeys.list(FIRST_PAGE), { customers: old, hasNextPage: false }, { updatedAt: early });
    const pending = holdRequests(CUSTOMERS);
    const { result } = renderHook(() => ({ luis: useCustomerByDocument(LUIS), ...useWrites() }), { wrapper });
    await waitFor(() => expect(pending).toHaveLength(1));

    await act(() => result.current.update.mutateAsync(rename()));
    await waitFor(() => expect(pending).toHaveLength(2));

    expect(result.current.luis.data).toBeUndefined();
    // La lista recibe el cambio, pero sus otras filas siguen siendo de entonces
    const list = queryClient.getQueryState<CustomerListPage>(customerKeys.list(FIRST_PAGE));
    expect(namesIn(list?.data)).toEqual(["Anita", "Luis", "Eva"]);
    expect(list?.dataUpdatedAt).toBe(early);
  });

  test("crear no agrega la fila, recarga la lista", async () => {
    const { result } = renderHook(() => ({ list: useList(FIRST_PAGE), ...useWrites() }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toBeDefined());
    const reloads = holdRequests(CUSTOMERS);

    await act(() => result.current.create.mutateAsync(newCustomer()));

    await expectToasts("Cliente creado correctamente");
    await waitFor(() => expect(reloads).toHaveLength(1));
    expect(namesIn(result.current.list.data)).toEqual(["Ana", "Luis", "Eva"]);

    reloads[0](HttpResponse.json(db.customers));
    await waitFor(() => expect(namesIn(result.current.list.data)).toEqual(["Ana", "Luis", "Eva", "Sara"]));
  });

  type Writes = ReturnType<typeof useWrites>;
  test.each<[string, (writes: Writes) => Promise<unknown>]>([
    ["crear", ({ create }) => create.mutateAsync(newCustomer())],
    ["editar", ({ update }) => update.mutateAsync(rename())],
    ["activar", ({ setActive }) => setActive.mutateAsync({ document: ANA, active: false })],
  ])("si falla %s, avisa una vez, propaga el error y recarga", async (_operacion, write) => {
    const rejected = () => HttpResponse.json({ detail: "Operación rechazada" }, { status: 409 });
    server.use(http.post(CREATE, rejected), http.patch(UPDATE, rejected), http.patch(TOGGLE, rejected));
    const requests = recordRequests(CUSTOMERS);
    const { result } = renderHook(() => ({ list: useList(FIRST_PAGE), ...useWrites() }), { wrapper });
    await waitFor(() => expect(result.current.list.data).toBeDefined());
    const before = result.current.list.data;

    let error: unknown;
    await act(() => write(result.current).catch((reason) => (error = reason)));

    expect(error).toBeInstanceOf(Error);
    await expectToasts((error as Error).message);
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(result.current.list.data).toEqual(before);
  });

  test("guardar un documento con caracteres especiales", async () => {
    db.customers.push({ ...structuredClone(db.customers[0]), customer_document: "AB#12" });
    const others = structuredClone(db.customers.slice(0, 3));
    const result = renderWrites();

    await act(() => result.current.update.mutateAsync(rename("AB#12")));
    await act(() => result.current.setActive.mutateAsync({ document: "AB#12", active: false }));

    expect(db.customers[3]).toMatchObject({ customer_first_name: "Anita", customer_state: false });
    expect(db.customers.slice(0, 3)).toEqual(others);
  });

  test("sin conexión, falla y no se envía al volver la red", async () => {
    let attempts = 0;
    server.use(
      http.patch(UPDATE, () => {
        attempts += 1;
        return HttpResponse.error();
      }),
    );
    const result = renderWrites();
    onlineManager.setOnline(false);

    act(() => result.current.update.mutate(rename()));
    await expectToasts(NO_CONNECTION);
    act(() => onlineManager.setOnline(true));
    await settle();

    expect(result.current.update).toMatchObject({ isError: true, isPaused: false });
    expect(attempts).toBe(1);
  });

  test("indica que se está guardando hasta que la operación termina", async () => {
    let finish = () => {};
    server.use(http.patch(UPDATE, () => new Promise<undefined>((resolve) => (finish = () => resolve(undefined)))));
    const result = renderWrites();
    expect(result.current.isSaving).toBe(false);

    act(() => result.current.update.mutate(rename()));
    await waitFor(() => expect(result.current.isSaving).toBe(true));
    await settle();
    finish();

    await waitFor(() => expect(result.current.isSaving).toBe(false));
  });
});

describe("diagnósticos", () => {
  const DIAGNOSES = "*/v2/diagnoses/list-all";
  const renderDiagnoses = (enabled: boolean) =>
    renderHook((props) => useDiagnoses(props.enabled), { wrapper, initialProps: { enabled } });

  test("se piden al habilitarse y una sola vez, también tras guardar un cliente", async () => {
    const requests = recordRequests(DIAGNOSES);
    const first = renderDiagnoses(false);
    await settle();
    expect(requests).toHaveLength(0);

    first.rerender({ enabled: true });
    await waitFor(() => expect(first.result.current.data).toEqual(db.diagnoses));
    first.unmount();
    const { result } = renderHook(() => useSetCustomerActive(), { wrapper });
    await act(() => result.current.mutateAsync({ document: ANA, active: false }));

    expect(renderDiagnoses(true).result.current.data).toEqual(db.diagnoses);
    await settle();
    expect(requests).toHaveLength(1);
  });

  test("si fallan, se piden otra vez al volver a abrir", async () => {
    server.use(http.get(DIAGNOSES, () => HttpResponse.error(), { once: true }));
    const { result, rerender } = renderDiagnoses(true);
    await waitFor(() => expect(result.current.error?.message).toBe(NO_CONNECTION));

    rerender({ enabled: false });
    rerender({ enabled: true });

    await waitFor(() => expect(result.current.data).toEqual(db.diagnoses));
  });
});
