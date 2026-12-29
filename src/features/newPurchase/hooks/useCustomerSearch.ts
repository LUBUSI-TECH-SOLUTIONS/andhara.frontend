import { useEffect, useState } from "react"
import { toast } from "sonner"
import { CustomerService } from "@/features/customer/services/customerService"
import type { Customer } from "@/features/customer/types/customerTypes"

const NO_CUSTOMERS: Customer[] = []

/** Busca clientes de todas las sedes para la venta, sin tocar la tabla de Clientes. */
export function useCustomerSearch(term: string): { customers: Customer[]; isLoading: boolean } {
  const search = term.trim()
  const [result, setResult] = useState({ search: "", customers: NO_CUSTOMERS })

  useEffect(() => {
    if (!search) return
    let ignore = false
    const timer = setTimeout(async () => {
      try {
        const { data } = await CustomerService.getCustomers({ search, skip: 0, limit: 20 })
        if (!ignore) setResult({ search, customers: data })
      } catch (error: any) {
        if (ignore) return
        setResult({ search, customers: NO_CUSTOMERS })
        toast.error(error.message)
      }
    }, 500)
    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [search])

  const isCurrent = result.search === search
  return {
    customers: isCurrent ? result.customers : NO_CUSTOMERS,
    isLoading: search !== "" && !isCurrent,
  }
}
