import { CustomerRequest } from "@/features/customer/types/customerTypes";
import { StateCreator } from "zustand";
import { CustomerCoreSlice } from "./customerCoreSlice";
import { CustomerFiltersSlice } from "./customerFIltersSlice";
import { CustomerPaginationSlice } from "./customerPaginationSlice";
import { CustomerDialogSlice } from "./customerDialogSlice";
import { CustomerService } from "@/features/customer/services/customerService";
import { toast } from "sonner";

export interface CustomerActionsSlice {
  /** Consulta la página actual con la búsqueda y la sede elegidas. */
  fetchCustomers: () => Promise<void>;
  /** `keepHistory`: recarga el historial del mismo cliente sin borrarlo ni mostrar avisos. */
  fetchCustomerPurchases: (document: string, options?: { keepHistory?: boolean }) => Promise<void>;
  createCustomer: (data: CustomerRequest) => Promise<void>;
  updateCustomer: (data: CustomerRequest) => Promise<void>;
  toggleCustomerStatus: (document: string, status: boolean) => Promise<void>;

  fetchDiagnoses: () => Promise<void>;
}

// Solo cuenta la respuesta de la última consulta de la lista y del historial
let latestCustomersRequest = 0;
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
  fetchCustomers: async () => {
    const { setIsLoading, setError, goToPage, search, filters, pageIndex, pageSize } = get();
    const request = ++latestCustomersRequest;
    const id_branch = filters.branch?.id_branch ?? null;
    // Lo que se pide, sin contar la página
    const query = JSON.stringify([search, id_branch, pageSize]);
    setIsLoading(true);

    try {
      // Se pide uno de más: si llega, hay otra página
      const response = await CustomerService.getCustomers({
        search,
        skip: pageIndex * pageSize,
        limit: pageSize + 1,
        id_branch,
      });
      if (request !== latestCustomersRequest) return;
      const customers = response.data || [];
      if (customers.length === 0 && pageIndex > 0) {
        await goToPage(pageIndex - 1);
        return;
      }
      set({
        displayedCustomers: customers.slice(0, pageSize),
        hasNextPage: customers.length > pageSize,
        shownPage: { query, pageIndex },
      });
    } catch (error: any) {
      if (request !== latestCustomersRequest) return;
      const message = error.message || "Failed to fetch customers";
      setError(message);
      toast.error(message);
      const { shownPage } = get();
      if (shownPage?.query === query) {
        // Las filas siguen sirviendo: se vuelve a la página a la que pertenecen
        set({ pageIndex: shownPage.pageIndex });
      } else {
        set({ pageIndex: 0, displayedCustomers: [], hasNextPage: false, shownPage: null });
      }
    } finally {
      if (request === latestCustomersRequest) setIsLoading(false);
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
      setIsLoading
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
      throw error;
    } finally {
      setIsLoading(false);
    }
    await fetchCustomers();
  },

  updateCustomer: async (data) => {
    const {
      fetchCustomers,
      closeEditDialog,
      setError,
      setIsLoading,
      selectedCustomer: edited
    } = get()

    try {
      setIsLoading(true);
      await CustomerService.updateCustomer(data);
      setError(null);
      // Si ya se seleccionó otra cosa, como el cliente de una venta, no tocarla
      if (get().selectedCustomer === edited) closeEditDialog();
      toast.success("Cliente actualizado correctamente");
    } catch (error: any) {
      const message = error.message || "Failed to update customer";
      setError(message);
      toast.error(message);
      throw error;
    } finally {
      setIsLoading(false);
    }
    await fetchCustomers();
  },

  toggleCustomerStatus: async (document, status) => {
    const {
      fetchCustomers,
      setError,
      setIsLoading
    } = get();

    try {
      setIsLoading(true);
      await CustomerService.toggleCustomer(document, status);
      setError(null);
      toast.success(`Cliente ${status ? "activado" : "desactivado"} correctamente`);
    } catch (error: any) {
      const message = error.message || "Failed to toggle customer status";
      setError(message);
      toast.error(message);
      throw error;
    } finally {
      setIsLoading(false);
    }
    await fetchCustomers();
  },

  fetchDiagnoses: async () => {
    const { setError, setDiagnosis, isLoadingDiagnoses } = get();
    if (isLoadingDiagnoses) return;
    set({ isLoadingDiagnoses: true });
    try {
      const response = await CustomerService.getCustomerDiagnostics();
      setDiagnosis(response.data || []);
    } catch (error: any) {
      const message = error.message || "Failed to fetch diagnoses";
      setError(message);
      toast.error(message);
    } finally {
      set({ isLoadingDiagnoses: false });
    }
  }
})