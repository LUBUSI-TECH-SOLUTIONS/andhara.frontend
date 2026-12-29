import type { SortOption } from "@/lib/utils"
import type { Product, ProductTableFilters } from "../types/productTypes"
import { getSupplierName } from "./suppliers"

export const getTotalStock = (product: Product): number =>
  product.stock.reduce((sum, item) => sum + item.quantity, 0)

export const filterProducts = (products: Product[], filters: ProductTableFilters, search: string): Product[] => {
  const { id_supplier, minStock, product_state } = filters
  const term = search.toLowerCase()
  const matches = (text: string) => text.toLowerCase().includes(term)

  return products.filter(
    (p) =>
      (!id_supplier || p.id_supplier === id_supplier) &&
      (product_state === null || p.product_state === product_state) &&
      (minStock === null || getTotalStock(p) >= minStock) &&
      (!term ||
        matches(p.product_name) ||
        matches(p.product_description) ||
        matches(p.id_product ?? "") ||
        matches(getSupplierName(p.id_supplier))),
  )
}

const compare = (a: Product, b: Product, field: string): number => {
  if (field === "id_supplier") return getSupplierName(a.id_supplier).localeCompare(getSupplierName(b.id_supplier))
  if (field === "stock") return getTotalStock(a) - getTotalStock(b)

  const valueA = a[field as keyof Product]
  const valueB = b[field as keyof Product]

  if (typeof valueA === "number" && typeof valueB === "number") return valueA - valueB
  if (typeof valueA === "string" && typeof valueB === "string") return valueA.localeCompare(valueB)
  if (typeof valueA === "boolean" && typeof valueB === "boolean") return Number(valueA) - Number(valueB)
  return 0
}

export const sortProducts = (products: Product[], sort: SortOption | undefined): Product[] => {
  if (!sort) return products
  const multiplier = sort.direction === "asc" ? 1 : -1
  return [...products].sort((a, b) => compare(a, b, sort.field) * multiplier)
}

/** Si la página pedida ya no existe, devuelve la última. */
export const paginate = <T>(items: T[], pageIndex: number, pageSize: number) => {
  const total = items.length
  const pageCount = Math.ceil(total / pageSize)
  const page = Math.max(0, Math.min(pageIndex, pageCount - 1))
  const start = page * pageSize

  return { rows: items.slice(start, start + pageSize), pageIndex: page, pageCount, total }
}
