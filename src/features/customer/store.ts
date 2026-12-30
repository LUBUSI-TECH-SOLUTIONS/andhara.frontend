import { create } from "zustand"
import type { Branch } from "@/features/customer/types/customerTypes"

export interface CustomerView {
  search: string
  branch: Branch | null
  pageIndex: number
  pageSize: number
  setSearch: (search: string) => void
  setBranch: (branch: Branch | null) => void
  setPageSize: (pageSize: number) => void
  clearFilters: () => void
  setPageIndex: (pageIndex: number) => void
}

/** Lo elegido en la lista de clientes. Se conserva al ir a otra pantalla y volver. */
export const useCustomerView = create<CustomerView>((set) => ({
  search: "",
  branch: null,
  pageIndex: 0,
  pageSize: 5,
  setSearch: (search) => set({ search, pageIndex: 0 }),
  setBranch: (branch) => set({ branch, pageIndex: 0 }),
  setPageSize: (pageSize) => set({ pageSize, pageIndex: 0 }),
  clearFilters: () => set({ search: "", branch: null, pageIndex: 0 }),
  setPageIndex: (pageIndex) => set({ pageIndex }),
}))

/** Al cerrar sesión: la siguiente persona empieza de cero. */
export const resetCustomerView = () => {
  useCustomerView.setState(useCustomerView.getInitialState(), true)
}
