import { useEffect, useState } from "react"
import { hashKey } from "@tanstack/react-query"
import { toast } from "sonner"
import { queryClient } from "@/app/queryClient"
import { customerApi } from "@/features/customer/api/customerApi"
import { useFreshQuery, type Visit } from "@/features/customer/api/useFreshQuery"
import type { Customer } from "@/features/customer/types/customerTypes"

export type ListParams = { search: string; id_branch: string | null; pageIndex: number; pageSize: number }
export type CustomerListPage = { customers: Customer[]; hasNextPage: boolean }

const all = ["customers"] as const
const lists = [...all, "list"] as const

export const customerKeys = {
  all,
  lists,
  list: (params: ListParams) => [...lists, params] as const,
  search: (term: string) => [...all, "search", term] as const,
  byDocument: (document: string) => [...all, "document", document] as const,
  // Raíz aparte: las escrituras de clientes no cambian el historial
  history: (document: string) => ["customer-history", document] as const,
}

const NO_CUSTOMERS: Customer[] = []

/** El cliente con ese documento exacto; `null` si no existe. */
export const useCustomerByDocument = (document: string | undefined, earlier?: Visit | null) =>
  useFreshQuery<Customer | null>(
    {
      queryKey: customerKeys.byDocument(document ?? ""),
      queryFn: () => customerApi.findByDocument(document ?? ""),
      enabled: !!document,
    },
    earlier,
  )

/** Guarda un cliente recién obtenido. Con la visita que devuelve, se usa sin volver a consultarlo. */
export const seedCustomer = (customer: Customer): Visit => {
  const queryKey = customerKeys.byDocument(customer.customer_document)
  // Una consulta en curso traería datos anteriores a estos. Se descarta en el acto, sin esperar
  void queryClient.cancelQueries({ queryKey, exact: true })
  // Antes de guardar: así el dato siempre cuenta como recibido en esta visita
  const visit = { id: hashKey(queryKey), since: Date.now() }
  queryClient.setQueryData<Customer | null>(queryKey, customer)
  return visit
}

export const useCustomerHistory = (document: string | undefined) => {
  const { data: history, error, lastError, isFetching, refetch } = useFreshQuery({
    queryKey: customerKeys.history(document ?? ""),
    queryFn: () => customerApi.purchases(document ?? ""),
    enabled: !!document,
  })
  return {
    history,
    error,
    isLoading: !history && isFetching,
    /** La última recarga falló: lo mostrado puede no estar al día, también mientras se vuelve a pedir. */
    isOutdated: !!history && !!lastError,
    retry: () => {
      void refetch()
    },
  }
}

/** Busca clientes de todas las sedes, 500 ms después de la última tecla. */
export const useCustomerSearch = (term: string): { customers: Customer[]; isLoading: boolean } => {
  const search = term.trim()
  const [requested, setRequested] = useState("")
  // Al cambiar el texto se abandona la búsqueda anterior, también su aviso si falla
  if (requested && requested !== search) setRequested("")

  useEffect(() => {
    if (!search) return
    const timer = setTimeout(() => setRequested(search), 500)
    return () => clearTimeout(timer)
  }, [search])

  const { data, error } = useFreshQuery({
    queryKey: customerKeys.search(requested),
    queryFn: () => customerApi.list({ search: requested, skip: 0, limit: 20 }),
    enabled: requested !== "",
  })

  useEffect(() => {
    if (error) toast.error(error.message)
  }, [error])

  return { customers: data ?? NO_CUSTOMERS, isLoading: search !== "" && !data && !error }
}

/**
 * Para otros módulos que cambian las compras, como una venta. No espera ni falla.
 * Refresca las listas y el historial de ese cliente, no el cliente de la venta en pantalla:
 * cambiarlo podría vaciar un carrito que debe conservarse.
 * Se cancela antes de invalidar para descartar lo pedido antes del cambio (ver `refreshProducts`).
 */
export const refreshCustomers = (document: string): void => {
  for (const queryKey of [customerKeys.lists, customerKeys.history(document)]) {
    void queryClient.cancelQueries({ queryKey }).then(() => queryClient.invalidateQueries({ queryKey }))
  }
}
