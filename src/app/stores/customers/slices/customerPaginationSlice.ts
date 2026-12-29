import { StateCreator } from "zustand"
import { CustomerActionsSlice } from "./customerActionsSlice"

export interface CustomerPaginationSlice {
  pageIndex: number
  pageSize: number
  hasNextPage: boolean
  /** A qué consulta y página pertenecen las filas visibles; `null` si no hay filas cargadas. */
  shownPage: { query: string; pageIndex: number } | null

  goToPage: (pageIndex: number) => Promise<void>
  setPageSize: (size: number) => Promise<void>
}

export const createPaginationSlice: StateCreator<
  CustomerPaginationSlice & CustomerActionsSlice,
  [],
  [],
  CustomerPaginationSlice
> = (set, get) => ({
  pageIndex: 0,
  pageSize: 5,
  hasNextPage: false,
  shownPage: null,

  goToPage: async (pageIndex) => {
    set({ pageIndex })
    await get().fetchCustomers()
  },
  setPageSize: async (size) => {
    set({ pageSize: size })
    await get().goToPage(0)
  }
})
