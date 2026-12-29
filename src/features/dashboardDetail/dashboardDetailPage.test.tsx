import { act, screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import { incomesStore } from "@/app/stores/dashboard_detail/dashboardDetailStore";
import { dashboardDetailService } from "@/features/dashboardDetail/service/dashboardDetailService";
import { reportsService } from "@/features/dashboardDetail/service/reportsService";
import { formatCurrency } from "@/lib/format";
import { db, IDS } from "@/test/db";
import { renderApp } from "@/test/renderApp";
import { server } from "@/test/server";

/** Respuesta retenida: la petición no contesta hasta llamar a `release`. */
const hold = () => {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  return { released, release };
};

interface Reply {
  until?: Promise<void>;
  body?: unknown;
  status?: number;
}

/** Guarda los parámetros de cada consulta; `reply` decide la respuesta de cada una. */
const spyIncomes = (reply: (params: URLSearchParams, index: number) => Reply | void = () => {}) => {
  const requests: URLSearchParams[] = [];
  server.use(
    http.get("*/v2/incomes/incomes-table", async ({ request }) => {
      const params = new URL(request.url).searchParams;
      const custom = reply(params, requests.push(params) - 1);
      if (!custom) return; // responde la API simulada
      await custom.until;
      return HttpResponse.json((custom.body ?? []) as object, { status: custom.status ?? 200 });
    }),
  );
  return requests;
};

/** Libera una respuesta y espera a que la aplicación la haya procesado. */
const settle = async (held: { release: () => void }, result: unknown) => {
  await act(async () => {
    held.release();
    await (result as Promise<unknown>).catch(() => {});
  });
};

const spyService = <T extends object>(service: T, method: keyof T & string) => {
  const spy = vi.spyOn(service, method as never);
  onTestFinished(() => spy.mockRestore());
  return spy;
};

const count = (rows: number) => screen.findByText(`${rows} registros agrupados por fecha y sede`);

const table = () => within(screen.getByRole("table"));

const pick = async (user: UserEvent, filter: number, option: string) => {
  await user.click(screen.getAllByRole("combobox")[filter]);
  await user.click(await screen.findByRole("option", { name: option }));
};

const [BRANCH, YEAR] = [0, 1];

const clearFilters = (user: UserEvent) =>
  user.click(screen.getByRole("button", { name: "Limpiar filtros" }));

/** Botón que muestra el rango elegido; es el que abre el calendario. */
const rangeButton = () =>
  screen.getByText("Fecha", { selector: "label" }).parentElement!.querySelector("button")!;

const pickDay = async (user: UserEvent, day: string) => {
  await user.click(rangeButton());
  const firstMonth = (await screen.findAllByRole("grid"))[0];
  await user.click(within(firstMonth).getByText(day));
};

const clearRange = async (user: UserEvent) => {
  await user.click(rangeButton());
  await user.click(await screen.findByRole("button", { name: "Limpiar" }));
};

const rows = (amount: number, location = "Sede Bogota") =>
  db.incomes.slice(0, amount).map((income) => ({ ...income, location }));

test("los años van del actual a 2022", async () => {
  const { user } = renderApp("/dashboard-detail");
  await user.click(screen.getAllByRole("combobox")[YEAR]);
  const options = await screen.findAllByRole("option");

  const current = new Date().getFullYear();
  const years = Array.from({ length: current - 2021 }, (_, i) => String(current - i));
  expect(options.map((o) => o.textContent)).toEqual(["Todos los años", ...years]);
});

test("limpiar el rango quita el filtro y consulta", async () => {
  const requests = spyIncomes();
  const { user } = renderApp("/dashboard-detail");
  await count(21);

  await pickDay(user, "10");
  await pickDay(user, "15");
  // La API recibe la fecha en UTC: el día elegido se comprueba en hora local
  const day = (name: string) => new Date(requests.at(-1)!.get(name)!).getDate();
  await vi.waitFor(() => expect(day("end_date")).toBe(15));
  expect(day("start_date")).toBe(10);
  expect(rangeButton()).not.toHaveTextContent("Seleccionar rango");

  const before = requests.length;
  await clearRange(user);

  await vi.waitFor(() => expect(requests).toHaveLength(before + 1));
  expect(requests.at(-1)!.has("start_date")).toBe(false);
  expect(requests.at(-1)!.has("end_date")).toBe(false);
  expect(rangeButton()).toHaveTextContent("Seleccionar rango");
  await count(21);
});

test("limpiar sin un rango elegido no consulta", async () => {
  const requests = spyIncomes();
  const { user } = renderApp("/dashboard-detail");
  await count(21);

  const before = requests.length;
  await clearRange(user);

  expect(requests).toHaveLength(before);
  expect(screen.getByText("21 registros agrupados por fecha y sede")).toBeInTheDocument();
});

test("cambiar un filtro mientras carga aplica el último", async () => {
  const first = hold();
  const requests = spyIncomes((_, index) =>
    index === 0 ? { until: first.released, body: rows(3) } : undefined,
  );
  const incomes = spyService(dashboardDetailService, "getIncomes");
  const { user } = renderApp("/dashboard-detail");
  await vi.waitFor(() => expect(requests).toHaveLength(1));

  await pick(user, BRANCH, "Sede Valledupar");
  await vi.waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].get("id_branch")).toBe(IDS.valledupar);
  await table().findAllByText("Valledupar");

  await settle(first, incomes.mock.results[0].value);

  expect(table().queryByText("Bogota")).not.toBeInTheDocument();
  expect(table().getAllByText("Valledupar").length).toBeGreaterThan(0);
});

test("una respuesta descartada con error no cambia la carga en curso", async () => {
  const [first, second] = [hold(), hold()];
  const requests = spyIncomes((_, index) =>
    index === 0
      ? { until: first.released, status: 500, body: { detail: "Error simulado" } }
      : { until: second.released, body: rows(2) },
  );
  const incomes = spyService(dashboardDetailService, "getIncomes");
  const { user } = renderApp("/dashboard-detail");
  await vi.waitFor(() => expect(requests).toHaveLength(1));
  await pick(user, BRANCH, "Sede Bogota");
  await vi.waitFor(() => expect(requests).toHaveLength(2));

  await settle(first, incomes.mock.results[0].value);

  expect(screen.getByText("Cargando más datos...")).toBeInTheDocument();
  expect(incomesStore.getState().hasMore).toBe(true);

  await settle(second, incomes.mock.results[1].value);
  await count(2);
  expect(screen.queryByText("Cargando más datos...")).not.toBeInTheDocument();
});

test("si la última consulta falla, termina la carga", async () => {
  const requests = spyIncomes((_, index) =>
    index === 0 ? undefined : { status: 500, body: { detail: "Error simulado" } },
  );
  const { user } = renderApp("/dashboard-detail");
  await count(21);

  await pick(user, BRANCH, "Sede Bogota");
  await vi.waitFor(() => expect(requests).toHaveLength(2));

  await vi.waitFor(() => expect(incomesStore.getState().isLoading).toBe(false));
  expect(screen.queryByText("Cargando más datos...")).not.toBeInTheDocument();
});

test("limpiar dos veces deja solo las filas de la última consulta", async () => {
  const [older, newer] = [hold(), hold()];
  const requests = spyIncomes((_, index) => {
    if (index === 1) return { until: older.released, body: rows(1) };
    if (index === 2) return { until: newer.released, body: rows(2) };
  });
  const incomes = spyService(dashboardDetailService, "getIncomes");
  const { user } = renderApp("/dashboard-detail");
  await count(21);

  await clearFilters(user);
  await clearFilters(user);
  await vi.waitFor(() => expect(requests).toHaveLength(3));

  await settle(newer, incomes.mock.results[2].value);
  await count(2);
  await settle(older, incomes.mock.results[1].value);

  expect(screen.getByText("2 registros agrupados por fecha y sede")).toBeInTheDocument();
});

test("cambiar de filtro mientras carga más reinicia la paginación", async () => {
  const more = hold();
  const requests = spyIncomes((params) => {
    if (params.get("id_branch")) return { body: rows(21, "Sede Valledupar") };
    if (params.get("skip") !== "0") return { until: more.released, body: rows(5) };
  });
  const incomes = spyService(dashboardDetailService, "getIncomes");
  const { user } = renderApp("/dashboard-detail");
  await count(21);

  act(() => void incomesStore.getState().fetchNext());
  await vi.waitFor(() => expect(requests).toHaveLength(2));
  const loadingMore = incomes.mock.results.at(-1)!.value;

  await pick(user, BRANCH, "Sede Valledupar");
  await count(21);
  expect(requests.at(-1)!.get("skip")).toBe("0");

  await settle(more, loadingMore);
  expect(screen.getByText("21 registros agrupados por fecha y sede")).toBeInTheDocument();
  expect(table().queryByText("Bogota")).not.toBeInTheDocument();

  await act(() => incomesStore.getState().fetchNext());
  expect(requests.at(-1)!.get("skip")).toBe("21");
});

const summary = (revenue: number) => ({
  global_resume: {
    total_purchases: { total_purchases: 1, products_involved: 1 },
    customers: { customers_involved: 1, branches_involved: 1, total_customers: 1, total_branches: 1 },
    global_financial: { total_revenue: revenue, total_profit: 0, profit_margin: 0 },
  },
  products_summary: [],
});

// Los espacios del formato de moneda no son los que normaliza la consulta
const money = (value: number) => formatCurrency(value).replace(/\s/g, " ");

test("un resumen de filtros anteriores no reemplaza al actual", async () => {
  const first = hold();
  let calls = 0;
  server.use(
    http.get("*/v2/report/global-summaries", async () => {
      if (calls++ > 0) return HttpResponse.json(summary(222));
      await first.released;
      return HttpResponse.json(summary(111));
    }),
  );
  const reports = spyService(reportsService, "getGlobalReport");
  const { user } = renderApp("/dashboard-detail");
  await vi.waitFor(() => expect(calls).toBe(1));

  await pick(user, BRANCH, "Sede Valledupar");
  expect(await screen.findByText(money(222))).toBeInTheDocument();

  await settle(first, reports.mock.results[0].value);

  expect(screen.getByText(money(222))).toBeInTheDocument();
  expect(screen.queryByText(money(111))).not.toBeInTheDocument();
});

test("un fallo de un resumen anterior se descarta", async () => {
  const first = hold();
  let calls = 0;
  server.use(
    http.get("*/v2/report/global-summaries", async () => {
      if (calls++ > 0) return HttpResponse.json(summary(222));
      await first.released;
      return HttpResponse.json({ detail: "Error simulado" }, { status: 500 });
    }),
  );
  const reports = spyService(reportsService, "getGlobalReport");
  const errors = vi.spyOn(console, "error");
  onTestFinished(() => errors.mockRestore());
  const { user } = renderApp("/dashboard-detail");
  await vi.waitFor(() => expect(calls).toBe(1));

  await pick(user, BRANCH, "Sede Valledupar");
  expect(await screen.findByText(money(222))).toBeInTheDocument();

  await settle(first, reports.mock.results[0].value);

  expect(screen.getByText(money(222))).toBeInTheDocument();
  expect(errors).not.toHaveBeenCalledWith("Error fetching reports:", expect.anything());
});

test("una consulta superada no vuelve a pedir el resumen", async () => {
  const older = hold();
  const requests = spyIncomes((_, index) =>
    index === 1 ? { until: older.released, body: rows(1) } : undefined,
  );
  const incomes = spyService(dashboardDetailService, "getIncomes");
  const reports = spyService(reportsService, "getGlobalReport");
  const { user } = renderApp("/dashboard-detail");
  await count(21);

  await clearFilters(user);
  await pick(user, BRANCH, "Sede Valledupar");
  await vi.waitFor(() => expect(requests).toHaveLength(3));
  await vi.waitFor(() => expect(reports).toHaveBeenCalledTimes(2));
  await vi.waitFor(() => expect(incomesStore.getState().isLoading).toBe(false));

  await settle(older, incomes.mock.results[1].value);

  expect(reports).toHaveBeenCalledTimes(2);
});
