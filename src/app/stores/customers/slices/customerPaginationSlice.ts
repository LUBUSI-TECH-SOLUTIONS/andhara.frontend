import { StateCreator } from "zustand"
import { CustomerActionsSlice } from "./customerActionsSlice"

export interface CustomerPaginationSlice {
  pageIndex: number
  pageSize: number
  hasNextPage: boolean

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

  goToPage: async (pageIndex) => {
    set({ pageIndex })
    await get().fetchCustomers()
  },
  setPageSize: async (size) => {
    set({ pageSize: size })
    await get().goToPage(0)
  }
})
