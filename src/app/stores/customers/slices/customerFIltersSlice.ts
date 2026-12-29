import { CustomerTableFilters } from "@/features/customer/types/customerTypes";
import { StateCreator } from "zustand";
import { CustomerPaginationSlice } from "./customerPaginationSlice";

export interface CustomerFilters {
  search: string;
  filters: CustomerTableFilters;
}

export interface CustomerFiltersSlice extends CustomerFilters {
  setSearch: (search: string) => void;
  setFilters: (filters: Partial<CustomerTableFilters>) => void;
  clearFilters: () => Promise<void>;
}

const initialFilters: CustomerTableFilters = {
  customer_address: null,
  customer_document: null,
  customer_email: null,
  customer_name: null,
  customer_phone: null,
  branch: null,
  customer_state: null,
  minPurchase: null,
  maxPurchase: null,
  minDuration: null,
  maxDuration: null,
}

export const createFilterSlice: StateCreator<
  CustomerFiltersSlice & CustomerPaginationSlice,
  [],
  [],
  CustomerFiltersSlice
> = (set, get) => ({
  search: "",
  filters: { ...initialFilters },

  setSearch: (value) => set({ search: value }),
  setFilters: (newFilter) => {
    set({ filters: { ...get().filters, ...newFilter } });
    get().goToPage(0);
  },
  clearFilters: async () => {
    set({ search: "", filters: { ...initialFilters } });
    await get().goToPage(0);
  },
})
