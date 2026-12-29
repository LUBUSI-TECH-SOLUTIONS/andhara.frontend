import { useParams } from "react-router-dom"
import { useCustomerStore } from "@/app/stores/customers/customerStore"
import type { Customer } from "@/features/customer/types/customerTypes"

export const isSaleCustomer = (customer: Customer | null, urlDocument: string | undefined): customer is Customer =>
  customer !== null && customer.customer_state === true && customer.customer_document === urlDocument

/** Cliente de la venta: el seleccionado, solo si está activo y es el de la URL. */
export function useSaleCustomer(): Customer | null {
  const { customer_document: urlDocument } = useParams()
  const selectedCustomer = useCustomerStore((state) => state.selectedCustomer)
  return isSaleCustomer(selectedCustomer, urlDocument) ? selectedCustomer : null
}
