import type { Customer, DiagnosisTypes } from "@/features/customer";
import type { CustomerService, PurchaseRequest } from "@/features/dashboard/types/purchaseTypes";
import type { SalesReport } from "@/features/dashboardDetail/types/incomesTypes";
import type { Product } from "@/features/products";
import { branchesStatic, supplierStatic } from "@/shared/static";

// Datos FICTICIOS. Nunca copies aquí datos reales de clientes.

export const CREDENTIALS = { email: "admin@demo.com", password: "demo1234" };

export const IDS = {
  bogota: "90a2fc99-1ada-4797-b6c0-b132c5430f90",
  valledupar: "885d040f-272c-43f4-b5e3-33cbc7692fd0",
  palmira: "fffe60df-52d8-4717-949e-58ed108f998e",
  crema: "11111111-1111-4111-8111-111111111111",
  jabon: "22222222-2222-4222-8222-222222222222",
  diagnostico: "33333333-3333-4333-8333-333333333333",
};

export interface MockUser {
  id: string;
  email: string;
  role: string;
}

export interface MockDb {
  customers: Customer[];
  products: Product[];
  diagnoses: DiagnosisTypes[];
  services: CustomerService[];
  incomes: SalesReport[];
  purchases: PurchaseRequest[];
  users: MockUser[];
}

export const findBranch = (id: string | null) => {
  const branch = branchesStatic.find((b) => b.id_branch === id);
  if (!branch) throw new Error(`Sede desconocida: ${id}`);
  return branch;
};

/** Fecha YYYY-MM-DD a `days` días de hoy. */
export const dateFromToday = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, "0")}`;
};

const createDb = (): MockDb => {
  const diagnosis: DiagnosisTypes = {
    id_diagnosis: IDS.diagnostico,
    diagnosis_name: "Diagnóstico Demo",
    diagnosis_description: "Descripción ficticia",
    id_customer_diagnosis: "44444444-4444-4444-8444-444444444444",
  };

  const customer = (
    document: string,
    firstName: string,
    lastName: string,
    branch: string,
    overrides: Partial<Customer> = {},
  ): Customer => ({
    customer_document: document,
    document_type: "CC",
    customer_first_name: firstName,
    customer_last_name: lastName,
    phone_number: `3${document}`,
    email: `${firstName.toLowerCase()}@demo.com`,
    home_address: "Calle Falsa 123",
    customer_diagnosis: [{ ...diagnosis }],
    customer_state: true,
    branch: findBranch(branch),
    last_purchase: null,
    ...overrides,
  });

  const product = (id: string, name: string, price: number, bogota: number): Product => ({
    id_product: id,
    id_supplier: supplierStatic[0].id,
    product_name: name,
    product_description: `${name} de ejemplo`,
    purchase_price: price / 2,
    product_discount: 0,
    sale_price: price,
    profit_margin: price / 2,
    vat: 19,
    product_state: true,
    stock: branchesStatic.map((b) => ({
      id_product: id,
      id_branch: b.id_branch,
      quantity: b.id_branch === IDS.bogota ? bogota : 3,
    })),
  });

  return {
    customers: [
      customer("900000001", "Ana", "Prueba", IDS.bogota, {
        last_purchase: {
          id_purchase: "compra-1",
          purchase_date: dateFromToday(-25),
          purchase_duration: 30,
          next_purchase_date: dateFromToday(5),
          total_purchase: 11900,
          products: [
            {
              id_product: IDS.crema,
              product_name: "Crema Demo",
              unit_quantity: 1,
              subtotal_without_vat: 10000,
              total_price_with_vat: 11900,
            },
          ],
        },
      }),
      customer("900000002", "Luis", "Ejemplo", IDS.valledupar),
      // Con datos pendientes, como los clientes antiguos
      customer("900000003", "Eva", "Inactiva", IDS.bogota, {
        customer_state: false,
        phone_number: null,
        email: null,
        home_address: null,
        customer_diagnosis: [],
      }),
    ],
    products: [
      product(IDS.crema, "Crema Demo", 10000, 5),
      product(IDS.jabon, "Jabón Demo", 8000, 0),
    ],
    diagnoses: [diagnosis],
    services: [
      {
        id_customer_service: "seguimiento-1",
        id_purchase: "compra-1",
        service_date: dateFromToday(5),
        customer_document: "900000001",
        customer_full_name: "Ana Prueba",
        phone_number: "3900000001",
        branch_name: findBranch(IDS.bogota).branch_name,
        days_remaining: 5,
        isComment: false,
        contact_comment: "",
        customer_service_status: true,
        id_branch: IDS.bogota,
      },
    ],
    incomes: Array.from({ length: 25 }, (_, i) => ({
      date: dateFromToday(-i),
      location: findBranch(i % 2 ? IDS.valledupar : IDS.bogota).branch_name,
      products_sold: 1,
      total_quantity: 1,
      total_net: 10000,
      total_profit: 5000,
      products: [{ name: "Crema Demo", units_sold: 1, profit: 5000, net: 10000 }],
    })),
    purchases: [],
    users: [{ id: "usuario-1", email: CREDENTIALS.email, role: "admin" }],
  };
};

export const db: MockDb = createDb();

export const resetDb = (): void => {
  Object.assign(db, createDb());
};
