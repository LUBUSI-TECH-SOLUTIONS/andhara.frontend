import { CustomerRequest } from "@/features/customer/types/customerTypes";
import { StateCreator } from "zustand";
import { CustomerCoreSlice } from "./customerCoreSlice";
import { CustomerFiltersSlice } from "./customerFIltersSlice";
import { CustomerPaginationSlice } from "./customerPaginationSlice";
import { CustomerDialogSlice } from "./customerDialogSlice";
import { CustomerService } from "@/features/customer/services/customerService";
import { toast } from "sonner";

export interface CustomerActionsSlice {
  fetchCustomers: (
    params?: {
      search?: string;
      skip?: number;
      limit?: number;
      pageIndex?: number;
      pageSize?: number;
      id_branch?: string | null;
    }) => Promise<void>;
  fetchCustomerByDocument: (document: string) => Promise<void>;
  /** `keepHistory`: recarga el historial del mismo cliente sin borrarlo ni mostrar avisos. */
  fetchCustomerPurchases: (document: string, options?: { keepHistory?: boolean }) => Promise<void>;
  createCustomer: (data: CustomerRequest) => Promise<void>;
  updateCustomer: (data: CustomerRequest) => Promise<void>;
  toggleCustomerStatus: (document: string, status: boolean) => Promise<void>;

  fetchDiagnoses: () => Promise<void>;
}

// Solo cuenta la respuesta de la última consulta de historial
let latestPurchasesRequest = 0;

export const createActionsSlice: StateCreator<
  CustomerCoreSlice &
  CustomerFiltersSlice &
  CustomerPaginationSlice &
  CustomerDialogSlice &
  CustomerActionsSlice,
  [],
  [],
  CustomerActionsSlice
> = (set, get) => ({
  fetchCustomers: async (params) => {
    const {
      setIsLoading,
      setError,
      setAllCustomers,
      applyFilters,
      applyPagination,
      setTotal,
      search,
      filters,
      pageIndex,
      pageSize,
    } = get();

    try {
      setIsLoading(true);
      const data = await CustomerService.getCustomers(
        {
          search: params?.search || search,
          skip: (params?.pageIndex || pageIndex) * (params?.pageSize || pageSize),
          limit: params?.pageSize || pageSize,
          id_branch:
            params?.id_branch !== undefined
              ? params.id_branch
              : filters.branch?.id_branch ?? null,
        }
      );
      setAllCustomers(data.data || []);
      applyFilters();
      applyPagination();
      setTotal(data.data.length);
      if (data.data.length > 0) {
        // Optional: toast.success("Clientes obtenidos correctamente"); 
        // Usually we don't toast on fetch success unless it's a manual refresh
      }
    } catch (error: any) {
      const message = error.message || "Failed to fetch customers";
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  },

  fetchCustomerByDocument: async (document) => {
    const { setIsLoading, setError, setSelectedCustomer } = get();

    try {
      setIsLoading(true);
      const customers = await CustomerService.getCustomers({
        search: document,
        skip: 0,
        limit: 1,
      });
      if (customers.data && customers.data.length > 0) {
        const foundCustomer = customers.data.find(c => c.customer_document === document);
        if (foundCustomer) {
          setSelectedCustomer(foundCustomer);
        }
      }
      setError(null);
    } catch (error: any) {
      const message = error.message || "Failed to fetch customer";
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  },

  fetchCustomerPurchases: async (document, { keepHistory = false } = {}) => {
    const { setIsLoading, setError, setCustomerPurchase } = get();
    const request = ++latestPurchasesRequest;
    if (!keepHistory) {
      setCustomerPurchase(null);
      set({ isHistoryOutdated: false });
    }
    setIsLoading(true);

    try {
      const response = await CustomerService.getCustomerPurchase(document);
      if (request !== latestPurchasesRequest) return;
      setCustomerPurchase(response.data);
      set({ isHistoryOutdated: false });
    } catch (error: any) {
      if (request !== latestPurchasesRequest) return;
      const message = error.message || "Failed to fetch customer purchases";
      setError(message);
      if (keepHistory) {
        set({ isHistoryOutdated: true });
      } else {
        toast.error(message);
      }
    } finally {
      if (request === latestPurchasesRequest) setIsLoading(false);
    }
  },

  createCustomer: async (data) => {
    const {
      fetchCustomers,
      closeNewDialog,
      setError,
      setIsLoading,
      applyFilters
    } = get()

    try {
      setIsLoading(true);
      await CustomerService.createCostumer(data);
      setError(null);
      closeNewDialog();
      toast.success("Cliente creado correctamente");
    } catch (error: any) {
      const message = error.message || "Failed to create customer";
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
      applyFilters();
      await fetchCustomers();
    }
  },

  updateCustomer: async (data) => {
    const {
      fetchCustomers,
      closeEditDialog,
      setError,
      setIsLoading,
      applyFilters
    } = get()

    try {
      setIsLoading(true);
      await CustomerService.updateCustomer(data);
      setError(null);
      closeEditDialog();
      toast.success("Cliente actualizado correctamente");
    } catch (error: any) {
      const message = error.message || "Failed to update customer";
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
      applyFilters();
      await fetchCustomers();
    }
  },

  toggleCustomerStatus: async (document, status) => {
    const {
      fetchCustomers,
      setError,
      setIsLoading,
      applyFilters
    } = get();

    try {
      setIsLoading(true);
      await CustomerService.toggleCustomer(document, status);
      setError(null);
      toast.success("Estado del cliente cambiado correctamente");
    } catch (error: any) {
      const message = error.message || "Failed to toggle customer status";
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
      applyFilters();
      await fetchCustomers();
    }
  },

  fetchDiagnoses: async () => {
    const { setIsLoading, setError, setDiagnosis } = get();
    try {
      setIsLoading(true);
      const response = await CustomerService.getCustomerDiagnostics();
      setDiagnosis(response.data || []);
    } catch (error: any) {
      const message = error.message || "Failed to fetch diagnoses";
      setError(message);
      toast.error(message);
    }
    finally {
      setIsLoading(false);
    }
  }
})