// La pantalla aún no se exporta: crearía un ciclo con `purchaseStore`
export {
  refreshCustomers,
  seedCustomer,
  useCustomerByDocument,
  useCustomerHistory,
  useCustomerSearch,
} from "@/features/customer/api/queries"
export type { Visit } from "@/features/customer/api/useFreshQuery"
export type {
  Customer,
  CustomerPurchase,
  CustomerRequest,
  DiagnosisTypes,
} from "@/features/customer/types/customerTypes"
