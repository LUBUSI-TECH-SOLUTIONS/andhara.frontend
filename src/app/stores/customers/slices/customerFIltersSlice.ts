import { CustomerTableFilters } from "@/features/customer/types/customerTypes";
import { StateCreator } from "zustand";
import { CustomerCoreSlice } from "./customerCoreSlice";
import { SortOption } from "@/lib/utils";
import { filterByBranch } from "@/app/stores/customers/utils/customerFilters";
import { CustomerPaginationSlice } from "./customerPaginationSlice";
import { CustomerActionsSlice } from "./customerActionsSlice";

export interface CustomerFilters {
  search: string;
  filters: CustomerTableFilters;
  sort: SortOption | undefined;
  total: number;
}

export interface CustomerFiltersSlice extends CustomerFilters {
  setSearch: (search: string) => void;
  setFilters: (filters: Partial<CustomerTableFilters>) => void;
  setTotal: (total: number) => void;
  applyFilters: () => void;
  setSort: (sort: SortOption | undefined) => void;
  clearFilters: () => void;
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
  CustomerFiltersSlice &
  CustomerCoreSlice &
  CustomerPaginationSlice &
  CustomerActionsSlice,
  [],
  [],
  CustomerFiltersSlice
> = (set, get) => ({
  search: "",
  filters: { ...initialFilters },
  sort: undefined,
  total: 0,

  setSearch: (value) => set({ search: value }),
  setFilters: (newFilter) => {
    const { filters, applyFilters, setPageIndex, fetchCustomers } = get();
    const updatedFilters = { ...filters, ...newFilter };

    set({ filters: updatedFilters });

    // La sede se filtra en el backend, así que al cambiarla hay que volver
    // a consultar sobre todo el conjunto (no solo la página cargada) y
    // reiniciar a la primera página.
    if ("branch" in newFilter) {
      setPageIndex(0);
      fetchCustomers();
      return;
    }

    applyFilters();
  },
  setSort: (sort) => {
    set({ sort });
    const { applyFilters } = get();
    applyFilters();
  },
  setTotal: (total) => set({ total }),
  applyFilters: () => {
    const { 
      allCustomers, 
      filters, 
      setFilteredCustomers,
      applyPagination,
    } = get();
    let filtered = [...allCustomers];

    filtered = filterByBranch(filtered, filters.branch) || [];

    setFilteredCustomers(filtered);
    applyPagination();
  },
  clearFilters: () => {
    set({ search: "", filters: { ...initialFilters }, sort: undefined });
    const { applyFilters } = get();
    applyFilters();
  },

})
