import { customerManagementService } from "@/features/dashboard/service/customerService";
import { CustomerManagement, CustomerService, CustomerServiceById } from "@/features/dashboard/types/purchaseTypes";
import { create } from "zustand";
import { toast } from "sonner";

interface CustomerManagementStore {
  customerManagementList: CustomerService[];
  selectedService: CustomerServiceById;
  isLoading: boolean;
  error: string | null;
  isOpenManagement: boolean;
  customerServiceId: string;

  fetchCustomerManagementList: () => Promise<void>;
  fetchCustomerManagementById: (id: string) => Promise<void>;
  customerManagement: (data: CustomerManagement) => Promise<void>;
  clearSelectedService: () => void;
  setIsOpenManagement: () => void;
  setIsCloseManagement: () => void;
}

export const customerManagementStore = create<CustomerManagementStore>((set, get) => ({
  customerManagementList: [],
  selectedService: {} as CustomerServiceById,
  isLoading: false,
  error: null,
  isOpenManagement: false,
  customerServiceId: "",

  fetchCustomerManagementList: async () => {
    set({ isLoading: true, error: null });
    try {
      const response = await customerManagementService.customerManagementList();
      const sortedData = [...response.data].sort((a, b) => a.days_remaining - b.days_remaining);

      set({ customerManagementList: sortedData });
    } catch (error: any) {
      const message = error.message || "Error desconocido";
      set({ error: message });
      toast.error(message);
    } finally {
      set({ isLoading: false });
    }
  },

  fetchCustomerManagementById: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      const response = await customerManagementService.customerManagementById(id);
      if (!response.data) {
        throw new Error("No se encontro el servicio")
      }
      set({ selectedService: response.data });
    } catch (error: any) {
      const message = error.message || "Error desconocido";
      set({ error: message });
      toast.error(message);
    } finally {
      set({ isLoading: false });
    }
  },

  customerManagement: async (data: CustomerManagement) => {
    // `error` es el de la lista: un guardado fallido solo se avisa con el toast
    set({ isLoading: true });
    try {
      const response = await customerManagementService.CustomerManagement(data);
      if (!response || !response.data) {
        throw new Error("La operación de gestión de clientes falló o no devolvió datos.");
      }
      toast.success("Gestión de cliente actualizada correctamente");
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : "Error desconocido durante la gestión de clientes.";
      toast.error(errorMessage);
      throw error;
    } finally {
      set({ isLoading: false });
    }
    // Es una consulta aparte: si falla, avisa por su cuenta y lo guardado sigue en pie
    await get().fetchCustomerManagementList();
  },

  clearSelectedService: () => {
    set({ selectedService: {} as CustomerServiceById });
  },

  setIsOpenManagement: () => {
    set({ isOpenManagement: true });
  },

  setIsCloseManagement: () => {
    set({ isOpenManagement: false, selectedService: {} as CustomerServiceById });
  }

}))