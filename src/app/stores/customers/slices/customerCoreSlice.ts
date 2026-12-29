import { Customer, CustomerPurchase, DiagnosisTypes } from "@/features/customer/types/customerTypes";
import { StateCreator } from "zustand";

export interface CustomerCoreSlice {
  allCustomers: Customer[];
  allDiagnoses: DiagnosisTypes[];
  filteredCustomers: Customer[];
  displayedCustomers: Customer[];
  selectedCustomer: Customer | null;
  customerPurchase: CustomerPurchase | null;
  /** La última recarga del historial falló: lo mostrado puede no estar al día. */
  isHistoryOutdated: boolean;
  isLoading: boolean;
  error: string | null;
  
  clearSelectedCustomer: () => void;
  setAllCustomers: (customers: Customer[]) => void;
  setFilteredCustomers: (customers: Customer[]) => void;
  setDisplayedCustomers: (customers: Customer[]) => void;
  setSelectedCustomer: (customer: Customer | null) => void;
  setCustomerPurchase: (purchase: CustomerPurchase | null) => void;
  setIsLoading: (isLoading: boolean) => void;
  setError: (error: string | null) => void;

  setDiagnosis: (diagnosis: DiagnosisTypes[]) => void;
}

export const createCoreSlice: StateCreator<
  CustomerCoreSlice, [], [], CustomerCoreSlice
> = (set) => ({
  allCustomers: [],
  allDiagnoses: [],
  filteredCustomers: [],
  displayedCustomers: [],

  selectedCustomer: null,
  customerPurchase: null,
  isHistoryOutdated: false,
  
  isLoading: false,
  error: null,
  
  setAllCustomers: (customers) => set({ allCustomers: customers }),
  setFilteredCustomers: (customers) => set({ filteredCustomers: customers }),
  setDisplayedCustomers: (customers) => set({ displayedCustomers: customers }),
  setSelectedCustomer: (customer) => set({ selectedCustomer: customer }),
  setCustomerPurchase: (purchase) => set({ customerPurchase: purchase }),
  setIsLoading: (value) => set({ isLoading: value }),
  setError: (message) => set({ error: message }),
  clearSelectedCustomer: () => set({ selectedCustomer: null }),

  setDiagnosis: (diagnosis) => set({ allDiagnoses: diagnosis }),
})