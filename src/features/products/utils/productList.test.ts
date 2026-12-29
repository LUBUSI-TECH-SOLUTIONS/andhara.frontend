import { describe, expect, test } from "vitest";
import { db, IDS } from "@/test/db";
import { supplierStatic } from "@/shared/static";
import type { Product, ProductTableFilters } from "../types/productTypes";
import { filterProducts, getTotalStock, paginate, sortProducts } from "./productList";
import { getSupplierName, supplierOptions } from "./suppliers";

const noFilters: ProductTableFilters = { id_supplier: null, minStock: null, product_state: null };
const supplierId = (name: string) => supplierStatic.find((s) => s.supplier_name === name)!.id;
const names = (products: Product[]) => products.map((p) => p.product_name);

test("el nombre del proveedor es el id si no existe", () => {
  expect(getSupplierName(supplierId("IPCA"))).toBe("IPCA");
  expect(getSupplierName("desconocido")).toBe("desconocido");
  expect(supplierOptions).toEqual(supplierStatic);
});

test("el stock total suma todas las sedes", () => {
  expect(getTotalStock(db.products[0])).toBe(11);
  expect(getTotalStock(db.products[1])).toBe(6);
});

describe("filterProducts", () => {
  const filter = (change: Partial<ProductTableFilters>, search = "", products = db.products) =>
    names(filterProducts(products, { ...noFilters, ...change }, search));

  test("sin filtros ni búsqueda devuelve todos", () => {
    expect(filter({})).toEqual(["Crema Demo", "Jabón Demo"]);
  });

  test("filtra por proveedor", () => {
    const products = [db.products[0], { ...db.products[1], id_supplier: supplierId("IPCA") }];
    expect(filter({ id_supplier: supplierId("IPCA") }, "", products)).toEqual(["Jabón Demo"]);
  });

  test("filtra por estado inactivo", () => {
    const products = [db.products[0], { ...db.products[1], product_state: false }];
    expect(filter({ product_state: false }, "", products)).toEqual(["Jabón Demo"]);
  });

  test("filtra por stock mínimo total", () => {
    expect(filter({ minStock: 7 })).toEqual(["Crema Demo"]);
  });

  test("busca sin distinguir mayúsculas por nombre, descripción, id y proveedor", () => {
    const products = [db.products[0], { ...db.products[1], product_description: "Barra suave" }];
    expect(filter({}, "CREMA", products)).toEqual(["Crema Demo"]);
    expect(filter({}, "SUAVE", products)).toEqual(["Jabón Demo"]);
    expect(filter({}, IDS.jabon.slice(0, 8), products)).toEqual(["Jabón Demo"]);
    expect(filter({}, "bioralfa", products)).toEqual(["Crema Demo", "Jabón Demo"]);
  });
});

describe("sortProducts", () => {
  // Por id, Pharmalab va antes que Forever; por nombre, al revés
  const products = (): Product[] => [
    { ...db.products[0], id_supplier: supplierId("Pharmalab") },
    { ...db.products[1], id_supplier: supplierId("Forever"), product_state: false },
  ];

  test.each([
    ["stock", ["Jabón Demo", "Crema Demo"]],
    ["id_supplier", ["Jabón Demo", "Crema Demo"]],
    ["sale_price", ["Jabón Demo", "Crema Demo"]],
    ["product_name", ["Crema Demo", "Jabón Demo"]],
    ["product_state", ["Jabón Demo", "Crema Demo"]],
  ])("ordena por %s en ambas direcciones", (field, ascending) => {
    expect(names(sortProducts(products(), { field, direction: "asc" }))).toEqual(ascending);
    expect(names(sortProducts(products(), { field, direction: "desc" }))).toEqual([...ascending].reverse());
  });

  test("sin orden conserva el recibido", () => {
    expect(names(sortProducts(products(), undefined))).toEqual(["Crema Demo", "Jabón Demo"]);
  });

  test("no modifica el array recibido", () => {
    const received = products();
    sortProducts(received, { field: "sale_price", direction: "asc" });
    expect(names(received)).toEqual(["Crema Demo", "Jabón Demo"]);
  });
});

describe("paginate", () => {
  test("devuelve las filas de la página pedida", () => {
    expect(paginate([1, 2, 3, 4, 5, 6], 1, 5)).toEqual({ rows: [6], pageIndex: 1, pageCount: 2, total: 6 });
  });

  test("si la página pedida ya no existe, muestra la última", () => {
    expect(paginate([1, 2, 3, 4, 5], 1, 5)).toEqual({ rows: [1, 2, 3, 4, 5], pageIndex: 0, pageCount: 1, total: 5 });
    expect(paginate([], 3, 5)).toEqual({ rows: [], pageIndex: 0, pageCount: 0, total: 0 });
  });
});
