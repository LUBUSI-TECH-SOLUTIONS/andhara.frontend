import { http, HttpResponse, type HttpHandler } from "msw";
import type { Customer, CustomerRequest, CustomerUpdate } from "@/features/customer";
import type { PurchaseRequest } from "@/features/dashboard/types/purchaseTypes";
import type { Product } from "@/features/products";
import { CREDENTIALS, dateFromToday, db, findBranch } from "./db";

// API simulada: copia las formas de la API real.
// La usan las pruebas y `npm run dev:mock`.

const encode = (value: object) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** JWT sin firma válida: solo sirve para la API simulada. */
export const createToken = (expiresInSeconds: number, role = "admin"): string => {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return `${encode({ alg: "none", typ: "JWT" })}.${encode({ exp, role })}.firma`;
};

const fail = (status: number, detail: string) => HttpResponse.json({ detail }, { status });

/** 422 de validación: `detail` es una lista, no un texto. */
const invalid = (loc: (string | number)[], message: string) =>
  HttpResponse.json(
    { detail: [{ type: "value_error", loc: ["body", ...loc], msg: `Value error, ${message}` }] },
    { status: 422 },
  );

const numberParam = (params: URLSearchParams, name: string, fallback: number) =>
  params.has(name) ? Number(params.get(name)) : fallback;

const findDiagnoses = (ids: CustomerRequest["customer_diagnosis"]) =>
  db.diagnoses.filter((d) => (ids ?? []).some((item) => item === d.id_diagnosis));

/** Los textos vacíos no se revisan aquí. */
const customerError = ({ phone_number, customer_first_name, customer_last_name }: CustomerUpdate) => {
  if (phone_number && phone_number.length !== 10) return invalid(["phone_number"], "Must have 10 characters");
  if (customer_first_name && customer_first_name.length > 100) {
    return invalid(["customer_first_name"], "Must have at most 100 characters");
  }
  if (customer_last_name && customer_last_name.length > 100) {
    return invalid(["customer_last_name"], "Must have at most 100 characters");
  }
};

const toCustomer = (data: CustomerRequest): Customer => ({
  customer_document: data.customer_document,
  document_type: data.document_type as Customer["document_type"],
  customer_first_name: data.customer_first_name,
  customer_last_name: data.customer_last_name,
  phone_number: data.phone_number,
  email: data.email,
  home_address: data.home_address,
  customer_diagnosis: findDiagnoses(data.customer_diagnosis),
  customer_state: data.customer_state,
  branch: findBranch(data.id_branch),
  last_purchase: null,
});

const purchasesOf = (customer: Customer) => {
  const purchases = customer.last_purchase ? [customer.last_purchase] : [];
  return {
    historical_purchases: purchases.reduce((sum, p) => sum + p.total_purchase, 0),
    purchases,
  };
};

const authHandlers = [
  http.post("*/v1/auth/login", async ({ request }) => {
    const { email, password } = (await request.json()) as typeof CREDENTIALS;
    if (email !== CREDENTIALS.email || password !== CREDENTIALS.password) {
      return fail(401, "Loing failed - Invalid login credentials");
    }
    return HttpResponse.json({
      token: createToken(8 * 60 * 60),
      user: { email, role: "admin", user_id: "usuario-1" },
    });
  }),
  http.post("*/v1/auth/logout", () => new HttpResponse(null, { status: 204 })),
  http.get("*/v1/auth/users/", () => HttpResponse.json(db.users)),
  http.post("*/v1/auth/create-user", async ({ request }) => {
    const { email, role } = (await request.json()) as { email: string; role: string };
    if (!["admin", "usuario-bogota", "usuario-cali"].includes(role)) {
      return fail(422, "Rol no permitido");
    }
    if (db.users.some((u) => u.email === email)) return fail(409, "El correo ya está registrado");
    const user = { id: crypto.randomUUID(), email, role };
    db.users.push(user);
    return HttpResponse.json(
      { message: "User created successfully", user: { id: user.id, email } },
      { status: 201 },
    );
  }),
];

const customerHandlers = [
  http.get("*/v1/customer/customers", ({ request }) => {
    const params = new URL(request.url).searchParams;
    const search = (params.get("search") ?? "").trim().toLowerCase();
    const branch = params.get("id_branch");
    const skip = numberParam(params, "skip", 0);
    const limit = numberParam(params, "limit", 100);

    const found = db.customers.filter((c) => {
      if (branch && c.branch?.id_branch !== branch) return false;
      const fields = [c.customer_document, c.customer_first_name, c.customer_last_name];
      // Basta con que coincida una de las palabras
      return search.split(/\s+/).some((word) => fields.some((f) => f.toLowerCase().includes(word)));
    });
    return HttpResponse.json(found.slice(skip, skip + limit));
  }),
  http.get("*/v1/customer/purchases", ({ request }) => {
    const document = new URL(request.url).searchParams.get("document");
    const customer = db.customers.find((c) => c.customer_document === document);
    return customer ? HttpResponse.json(purchasesOf(customer)) : fail(404, "Customer not found");
  }),
  http.post("*/v1/customer/create-customer", async ({ request }) => {
    const data = (await request.json()) as CustomerRequest;
    const error = data.phone_number ? customerError(data) : invalid(["phone_number"], "Must have 10 characters");
    if (error) return error;
    if (db.customers.some((c) => c.customer_document === data.customer_document)) {
      return fail(400, "Error creating customer, please try again");
    }
    const customer = toCustomer(data);
    db.customers.push(customer);
    return HttpResponse.json(customer);
  }),
  http.patch("*/v1/customer/update-customer/:document", async ({ params, request }) => {
    const index = db.customers.findIndex((c) => c.customer_document === params.document);
    if (index < 0) return fail(404, "Customer not found");
    const changes = (await request.json()) as CustomerUpdate;
    const error = customerError(changes);
    if (error) return error;
    const { id_branch, customer_diagnosis, ...fields } = changes;
    const data = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== ""));
    const previous = db.customers[index];
    // Lo que no llega o es un texto vacío se conserva; los diagnósticos que llegan reemplazan la lista
    db.customers[index] = {
      ...previous,
      ...data,
      ...(id_branch && { branch: findBranch(id_branch) }),
      ...(customer_diagnosis && { customer_diagnosis: findDiagnoses(customer_diagnosis) }),
    };
    return HttpResponse.json(db.customers[index]);
  }),
  http.patch("*/v1/customer/toggle-customer/:document", ({ params, request }) => {
    const customer = db.customers.find((c) => c.customer_document === params.document);
    if (!customer) return fail(400, "Error changing the customer status");
    customer.customer_state = new URL(request.url).searchParams.get("activate") === "true";
    return HttpResponse.json(customer);
  }),
  http.get("*/v2/diagnoses/list-all", () => HttpResponse.json(db.diagnoses)),
];

const productHandlers = [
  http.get("*/v1/product/products", () => HttpResponse.json(db.products)),
  http.get("*/v1/product/by-id/:id", ({ params }) => {
    const product = db.products.find((p) => p.id_product === params.id);
    return product ? HttpResponse.json(product) : fail(404, "Producto no encontrado");
  }),
  http.post("*/v1/product/create-product", async ({ request }) => {
    const data = (await request.json()) as Product;
    const product: Product = {
      ...data,
      id_product: crypto.randomUUID(),
      profit_margin: data.sale_price - data.purchase_price,
    };
    db.products.push(product);
    return HttpResponse.json(product);
  }),
  http.put("*/v1/product/update-product/:id", async ({ params, request }) => {
    const index = db.products.findIndex((p) => p.id_product === params.id);
    if (index < 0) return fail(404, "Producto no encontrado");
    const { stock: changes, ...data } = (await request.json()) as Partial<Product>;
    if (changes?.length === 0) return fail(400, "La lista de stock no puede estar vacía.");
    const previous = db.products[index];
    // El stock se combina por sede: las que no llegan conservan su cantidad
    const byBranch = new Map([...previous.stock, ...(changes ?? [])].map((s) => [s.id_branch, s]));
    db.products[index] = { ...previous, ...data, stock: [...byBranch.values()] };
    return HttpResponse.json(db.products[index]);
  }),
  http.patch("*/v1/product/toggle-product/:id", ({ params, request }) => {
    const product = db.products.find((p) => p.id_product === params.id);
    if (!product) return fail(404, "Producto no encontrado");
    product.product_state = new URL(request.url).searchParams.get("activate") === "true";
    return HttpResponse.json(product);
  }),
];

const purchaseHandlers = [
  http.post("*/v1/purchase/create", async ({ request }) => {
    const data = (await request.json()) as PurchaseRequest;
    const badLine = data.products.findIndex((p) => p.unit_quantity <= 0);
    if (badLine >= 0) {
      return invalid(["products", badLine, "unit_quantity"], "The quantity must be greater than 0");
    }
    if (data.purchase_duration < 0) {
      return invalid(["purchase_duration"], "The duration must be a non-negative number");
    }

    // Los rechazos llegan como un 400, con el código original en el texto
    const reject = (code: number, message: string) => fail(400, `${code}: ${message}`);
    const document = data.customer_document;
    const customer = db.customers.find((c) => c.customer_document === document);
    if (!customer) return reject(404, `Customer data is invalid for customer with document ${document}`);
    if (!customer.customer_state) return reject(400, `Customer inactive. Document ${document}`);

    if (data.remaining_balance < 0) return reject(400, "Remaining balance cannot be negative");

    // Primero se valida todo; el stock solo se descuenta si los productos son válidos
    const lines = [];
    for (const { id_product, unit_quantity } of data.products) {
      const product = db.products.find((p) => p.id_product === id_product);
      const stock = product?.stock.find((s) => s.id_branch === data.id_branch);
      if (!product || !stock || stock.quantity < unit_quantity) {
        return reject(400, `Product with id ${id_product} does not have enough stock`);
      }
      if (!product.product_state) return reject(400, `Product is inactive ${id_product}`);
      lines.push({ product, stock, unit_quantity });
    }

    const products = lines.map(({ product, stock, unit_quantity }) => {
      stock.quantity -= unit_quantity;
      const subtotal = product.sale_price * unit_quantity;
      return {
        id_product: product.id_product ?? "",
        product_name: product.product_name,
        unit_quantity,
        subtotal_without_vat: subtotal,
        total_price_with_vat: subtotal * (1 + (product.vat ?? 0) / 100),
      };
    });
    customer.last_purchase = {
      id_purchase: crypto.randomUUID(),
      purchase_date: dateFromToday(0),
      purchase_duration: data.purchase_duration,
      next_purchase_date: dateFromToday(data.purchase_duration),
      total_purchase: products.reduce((sum, p) => sum + p.total_price_with_vat, 0),
      products,
    };
    db.purchases.push(data);
    return HttpResponse.json(customer.last_purchase);
  }),
];

const serviceHandlers = [
  http.get("*/v1/customer-service/list-all", () =>
    HttpResponse.json(db.services.filter((s) => s.customer_service_status)),
  ),
  http.get("*/v1/customer-service/get-by-id/:id", ({ params }) => {
    const service = db.services.find((s) => s.id_customer_service === params.id);
    const customer = db.customers.find((c) => c.customer_document === service?.customer_document);
    if (!service || !customer) return fail(404, "Seguimiento no encontrado");
    const history = purchasesOf(customer);
    return HttpResponse.json({
      id_customer_service: service.id_customer_service,
      customer: {
        ...customer,
        branch_name: customer.branch?.branch_name,
        customer_full_name: service.customer_full_name,
      },
      purchase: {
        id_purchase: service.id_purchase,
        purchase_date: customer.last_purchase?.purchase_date ?? dateFromToday(0),
        payment_type: "Efectivo",
        payment_status: "Pago Completado",
        subtotal_without_vat: 10000,
        total: 11900,
        days_remaining: service.days_remaining,
      },
      last_purchases: history,
    });
  }),
  http.patch("*/v1/customer-service/manage/:id", async ({ params, request }) => {
    const service = db.services.find((s) => s.id_customer_service === params.id);
    if (!service) return fail(404, "Seguimiento no encontrado");
    Object.assign(service, await request.json(), { isComment: true });
    return HttpResponse.json(service);
  }),
];

const incomeHandlers = [
  http.get("*/v2/incomes/incomes-table", ({ request }) => {
    const params = new URL(request.url).searchParams;
    const skip = numberParam(params, "skip", 0);
    const limit = numberParam(params, "limit", 100);
    const year = params.get("year");
    const start = params.get("start_date")?.slice(0, 10);
    const end = params.get("end_date")?.slice(0, 10);
    const month = params.get("month");
    const branch = params.get("id_branch");

    // Devuelve limit + 1 filas
    const page = db.incomes
      .filter((i) => (!year || i.date.startsWith(year)) && (!start || !end || (i.date >= start && i.date <= end)))
      .slice(skip, skip + limit + 1);
    return HttpResponse.json(
      page.filter(
        (i) =>
          (!branch || i.location === findBranch(branch).branch_name) &&
          (!month || Number(i.date.slice(5, 7)) === Number(month)),
      ),
    );
  }),
  http.get("*/v2/incomes/download-report", () =>
    new HttpResponse("reporte simulado", {
      headers: { "Content-Disposition": "attachment; filename=reporte.xlsx" },
    }),
  ),
  http.get("*/v2/report/global-summaries", () => {
    const revenue = db.incomes.reduce((sum, i) => sum + i.total_net, 0);
    const profit = db.incomes.reduce((sum, i) => sum + i.total_profit, 0);
    return HttpResponse.json({
      global_resume: {
        total_purchases: { total_purchases: db.incomes.length, products_involved: 1 },
        customers: {
          customers_involved: 1,
          branches_involved: 2,
          total_customers: db.customers.length,
          total_branches: 3,
        },
        global_financial: { total_revenue: revenue, total_profit: profit, profit_margin: 50 },
      },
      products_summary: [
        {
          rank_position: 1,
          product_name: "Crema Demo",
          units_sold: db.incomes.length,
          total_revenue: revenue,
          total_profit: profit,
          profit_margin: 50,
        },
      ],
    });
  }),
];

// Siempre al final: ninguna ruta de la API sin simular debe llegar a un servidor real
const blockHandlers = ["*/v1/*", "*/v2/*"].map((path) =>
  http.all(path, () => fail(501, "Ruta no simulada")),
);

export const handlers: HttpHandler[] = [
  ...authHandlers,
  ...customerHandlers,
  ...productHandlers,
  ...purchaseHandlers,
  ...serviceHandlers,
  ...incomeHandlers,
  ...blockHandlers,
];
