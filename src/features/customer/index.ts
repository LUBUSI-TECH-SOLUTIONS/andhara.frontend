export { CustomersPage } from "@/features/customer/CustomersPage"
export { CustomerDialog } from "@/features/customer/components/customerDialog"
export { resetCustomerView } from "@/features/customer/store"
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
