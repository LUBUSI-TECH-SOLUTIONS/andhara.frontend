import { useCallback, useMemo, useState } from "react"
import type { SortOption } from "@/lib/utils"
import type { Product, ProductTableFilters } from "../types/productTypes"
import { filterProducts, paginate, sortProducts } from "../utils/productList"

const initialFilters: ProductTableFilters = {
  id_supplier: null,
  minStock: null,
  product_state: null,
}

/** Estado local de la lista de productos: filtros, búsqueda, orden y paginación. */
export const useProductList = (products: Product[]) => {
  const [filters, setFiltersState] = useState(initialFilters)
  const [search, setSearchState] = useState("")
  const [sort, setSort] = useState<SortOption>()
  const [requestedPage, setPageIndex] = useState(0)
  const [pageSize, setPageSizeState] = useState(5)

  const sorted = useMemo(
    () => sortProducts(filterProducts(products, filters, search), sort),
    [products, filters, search, sort],
  )
  const page = useMemo(() => paginate(sorted, requestedPage, pageSize), [sorted, requestedPage, pageSize])

  const setFilters = useCallback((change: Partial<ProductTableFilters>) => {
    setFiltersState((current) => ({ ...current, ...change }))
    setPageIndex(0)
  }, [])

  const setSearch = useCallback((value: string) => {
    setSearchState(value)
    setPageIndex(0)
  }, [])

  const clearFilters = useCallback(() => {
    setFiltersState(initialFilters)
    setSearchState("")
    setSort(undefined)
    setPageIndex(0)
  }, [])

  // asc, desc y sin orden
  const toggleSort = useCallback((field: string) => {
    setSort((current) => {
      if (current?.field !== field) return { field, direction: "asc" }
      return current.direction === "asc" ? { field, direction: "desc" } : undefined
    })
    setPageIndex(0)
  }, [])

  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size)
    setPageIndex(0)
  }, [])

  return {
    ...page,
    pageSize,
    filters,
    search,
    sort,
    setFilters,
    setSearch,
    clearFilters,
    toggleSort,
    setPageIndex,
    setPageSize,
  }
}
