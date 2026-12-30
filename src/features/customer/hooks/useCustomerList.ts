import { useEffect, useState } from "react"
import { toast } from "sonner"
import { customerApi } from "@/features/customer/api/customerApi"
import { customerKeys, type CustomerListPage, type ListParams } from "@/features/customer/api/queries"
import { useFreshQuery, type Visit } from "@/features/customer/api/useFreshQuery"
import { useCustomerView, type CustomerView } from "@/features/customer/store"
import type { Customer } from "@/features/customer/types/customerTypes"

interface CustomerList extends CustomerView {
  customers: Customer[]
  hasNextPage: boolean
  /** Sin respuesta para lo elegido. Una recarga de filas visibles no cuenta. */
  isLoading: boolean
  /** La última recarga falló: las filas pueden no estar al día. */
  reloadError: Error | null
}

const NO_CUSTOMERS: Customer[] = []

const fetchPage = async ({ search, id_branch, pageIndex, pageSize }: ListParams): Promise<CustomerListPage> => {
  // Se pide uno de más: si llega, hay otra página
  const found = await customerApi.list({ search, id_branch, skip: pageIndex * pageSize, limit: pageSize + 1 })
  return { customers: found.slice(0, pageSize), hasNextPage: found.length > pageSize }
}

const sameFilters = (a: ListParams, b: ListParams) =>
  a.search === b.search && a.id_branch === b.id_branch && a.pageSize === b.pageSize

/** Página de clientes según lo elegido en la pantalla. */
export const useCustomerList = (): CustomerList => {
  const view = useCustomerView()
  const { search, branch, pageIndex, pageSize, setPageIndex } = view
  const params: ListParams = { search, id_branch: branch?.id_branch ?? null, pageIndex, pageSize }

  // Última página mostrada, a la que se vuelve si falla otra. Con otros filtros ya no sirve
  const [stored, setStored] = useState<{ params: ListParams; visit: Visit } | null>(null)
  const shown = stored && sameFilters(stored.params, params) ? stored : null

  const { data, error, lastError, visit } = useFreshQuery(
    { queryKey: customerKeys.list(params), queryFn: () => fetchPage(params) },
    shown?.visit, // al volver a ella no se pide otra vez
  )

  const failure = data ? null : error
  const isPastEnd = data?.customers.length === 0 && pageIndex > 0
  let returnTo: number | null = null
  if (isPastEnd) returnTo = pageIndex - 1
  else if (failure && shown && shown.params.pageIndex !== pageIndex) returnTo = shown.params.pageIndex

  let latest = shown
  // Se olvida para que la anterior se pida de nuevo: lo guardado aún diría que hay página siguiente
  if (isPastEnd) latest = null
  else if (data && shown?.visit !== visit) latest = { params, visit }
  if (latest !== stored) setStored(latest)

  useEffect(() => {
    if (failure) toast.error(failure.message)
  }, [failure])

  useEffect(() => {
    if (returnTo !== null) setPageIndex(returnTo)
  }, [returnTo, setPageIndex])

  return {
    ...view,
    customers: data?.customers ?? NO_CUSTOMERS,
    hasNextPage: data?.hasNextPage ?? false,
    // Mientras se cambia de página sigue cargando: no se pinta "sin resultados" entre medias
    isLoading: returnTo !== null || (!data && !failure),
    reloadError: data ? lastError : null,
  }
}
