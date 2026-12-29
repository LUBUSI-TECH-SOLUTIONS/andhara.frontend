import { Customer } from "@/features/customer/types/customerTypes";
import { StateCreator } from "zustand";
import { CustomerCoreSlice } from "./customerCoreSlice";
import { CustomerActionsSlice } from "./customerActionsSlice";

export interface CustomerDialogSlice {
  isNewDialogOpen: boolean;
  isEditDialogOpen: boolean;
  isPurchaseSheetOpen: boolean;

  openNewDialog: () => void;
  closeNewDialog: () => void;

  openEditDialog: (customer: Customer) => void;
  closeEditDialog: () => void;

  openPurchaseSheet: (customer: Customer) => void;
  closePurchaseSheet: () => void;
}

// Cerrar la hoja o pedir otra descarta la que siga esperando su historial
let latestSheetRequest = 0;

export const createDialogSlice: StateCreator<
  CustomerDialogSlice & 
  CustomerCoreSlice & 
  CustomerActionsSlice,
  [],
  [],
  CustomerDialogSlice
> = (set, get) => ({
  isNewDialogOpen: false,
  isEditDialogOpen: false,
  isPurchaseSheetOpen: false,

  openNewDialog: () => set({ isNewDialogOpen: true }),
  closeNewDialog: () => set({ isNewDialogOpen: false }),

  openEditDialog: (customer) => {
    const { setSelectedCustomer } = get();
    set({isEditDialogOpen: true })
    setSelectedCustomer(customer);
  },
  
  closeEditDialog: () => {
    const { setSelectedCustomer } = get();
    set({ isEditDialogOpen: false })
    setSelectedCustomer(null);
  },

  openPurchaseSheet: async (customer) => {
    const request = ++latestSheetRequest;
    // Muestra sus propios avisos y nunca rechaza
    await get().fetchCustomerPurchases(customer.customer_document);
    if (request === latestSheetRequest) set({ isPurchaseSheetOpen: true });
  },

  closePurchaseSheet: () => {
    latestSheetRequest++;
    set({ isPurchaseSheetOpen: false });
  }
})
