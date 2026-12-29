import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { db } from "@/test/db";
import type { Product } from "../types/productTypes";
import { useProductList } from "./useProductList";

const makeProducts = (count: number): Product[] =>
  Array.from({ length: count }, (_, i) => ({
    ...db.products[0],
    id_product: `producto-${i + 1}`,
    product_name: `Producto ${i + 1}`,
  }));

const renderList = (count: number) =>
  renderHook(({ products }) => useProductList(products), { initialProps: { products: makeProducts(count) } });

test("toggleSort recorre asc, desc y sin orden", () => {
  const { result } = renderList(2);

  act(() => result.current.toggleSort("product_name"));
  expect(result.current.sort).toEqual({ field: "product_name", direction: "asc" });

  act(() => result.current.toggleSort("product_name"));
  expect(result.current.sort).toEqual({ field: "product_name", direction: "desc" });
  expect(result.current.rows[0].product_name).toBe("Producto 2");

  act(() => result.current.toggleSort("product_name"));
  expect(result.current.sort).toBeUndefined();
  expect(result.current.rows[0].product_name).toBe("Producto 1");
});

test("toggleSort en otra columna empieza en asc", () => {
  const { result } = renderList(2);

  act(() => result.current.toggleSort("product_name"));
  act(() => result.current.toggleSort("stock"));

  expect(result.current.sort).toEqual({ field: "stock", direction: "asc" });
});

test("clearFilters quita filtros, búsqueda y orden", () => {
  const { result } = renderList(2);

  act(() => {
    result.current.setFilters({ minStock: 100 });
    result.current.setSearch("nada");
    result.current.toggleSort("stock");
  });
  expect(result.current.total).toBe(0);

  act(() => result.current.clearFilters());

  expect(result.current.filters).toEqual({ id_supplier: null, minStock: null, product_state: null });
  expect(result.current.search).toBe("");
  expect(result.current.sort).toBeUndefined();
  expect(result.current.total).toBe(2);
});

test("si la lista se reduce, muestra la última página con datos", () => {
  const { result, rerender } = renderList(11);

  act(() => result.current.setPageIndex(2));
  expect(result.current.rows).toHaveLength(1);

  rerender({ products: makeProducts(7) });
  expect(result.current).toMatchObject({ pageIndex: 1, pageCount: 2, total: 7 });
  expect(result.current.rows).toHaveLength(2);

  act(() => result.current.setPageIndex(result.current.pageIndex - 1));
  expect(result.current.pageIndex).toBe(0);
});

test.each([
  ["los filtros", (list: ReturnType<typeof useProductList>) => list.setFilters({ minStock: 1 })],
  ["la búsqueda", (list: ReturnType<typeof useProductList>) => list.setSearch("producto")],
  ["el orden", (list: ReturnType<typeof useProductList>) => list.toggleSort("stock")],
  ["el tamaño de página", (list: ReturnType<typeof useProductList>) => list.setPageSize(10)],
  ["limpiar los filtros", (list: ReturnType<typeof useProductList>) => list.clearFilters()],
])("cambiar %s vuelve a la página 0", (_, change) => {
  const { result } = renderList(11);
  act(() => result.current.setPageIndex(1));

  act(() => change(result.current));

  expect(result.current.pageIndex).toBe(0);
});

test("las funciones no cambian entre renders", () => {
  const { result, rerender } = renderList(11);
  const setters = () => {
    const { setFilters, setSearch, clearFilters, toggleSort, setPageIndex, setPageSize } = result.current;
    return [setFilters, setSearch, clearFilters, toggleSort, setPageIndex, setPageSize];
  };
  const initial = setters();

  act(() => {
    result.current.toggleSort("stock");
    result.current.setSearch("producto");
  });
  rerender({ products: makeProducts(3) });

  setters().forEach((setter, i) => expect(setter).toBe(initial[i]));
});
