import { useEffect, useState } from "react"
import { hashKey, useIsMutating, useMutation, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import { queryClient } from "@/app/queryClient"
import { customerApi } from "@/features/customer/api/customerApi"
import { useFreshQuery, type Visit } from "@/features/customer/api/useFreshQuery"
import type { Customer, CustomerUpdate } from "@/features/customer/types/customerTypes"

export type ListParams = { search: string; id_branch: string | null; pageIndex: number; pageSize: number }
export type CustomerListPage = { customers: Customer[]; hasNextPage: boolean }

const all = ["customers"] as const
const lists = [...all, "list"] as const
const searches = [...all, "search"] as const

export const customerKeys = {
  all,
  lists,
  searches,
  list: (params: ListParams) => [...lists, params] as const,
  search: (term: string) => [...searches, term] as const,
  byDocument: (document: string) => [...all, "document", document] as const,
  // Raíz aparte: las escrituras de clientes no cambian el historial
  history: (document: string) => ["customer-history", document] as const,
  // También aparte: no se vuelven a pedir al guardar un cliente
  diagnoses: ["diagnoses"] as const,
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
    /** Se está volviendo a pedir: puede faltar una compra en lo mostrado. */
    isReloading: !!history && isFetching,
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

/** Se piden una vez por sesión; si fallan, otra vez al habilitarse. */
export const useDiagnoses = (enabled: boolean) =>
  useQuery({
    queryKey: customerKeys.diagnoses,
    queryFn: customerApi.diagnoses,
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
  })

const replaceIn = (customers: Customer[], updated: Customer) =>
  customers.map((c) => (c.customer_document === updated.customer_document ? updated : c))

/**
 * Cambia lo ya guardado bajo `queryKey` conservando la fecha en que llegó: las demás filas
 * son de entonces, y con la fecha de hoy `useFreshQuery` las daría por actuales.
 */
const changeStored = <T>(queryKey: readonly string[], change: (stored: T) => T) => {
  for (const { queryKey: key, state } of queryClient.getQueryCache().findAll({ queryKey })) {
    queryClient.setQueryData<T>(key, (stored) => stored && change(stored), { updatedAt: state.dataUpdatedAt })
  }
}

// La recarga puede tardar o fallar: lo confirmado se escribe ya en todo lo guardado. Con la
// fila vieja, la siguiente edición partiría de los valores anteriores.
// Antes se cancela lo que está en curso, que pudo pedirse antes del cambio. Se descarta en el
// acto: sin esperar, nada puede empezar entre la cancelación y la escritura
const saveConfirmed = (updated: Customer) => {
  void queryClient.cancelQueries({ queryKey: customerKeys.all })
  changeStored<CustomerListPage>(customerKeys.lists, (page) => ({
    ...page,
    customers: replaceIn(page.customers, updated),
  }))
  changeStored<Customer[]>(customerKeys.searches, (customers) => replaceIn(customers, updated))
  // Solo si ya se había consultado; `null` es que entonces no existía
  queryClient.setQueryData<Customer | null>(customerKeys.byDocument(updated.customer_document), (stored) =>
    stored === undefined ? undefined : updated,
  )
}

// También si falla: sin respuesta no se sabe si quedó guardado. Por eso se cancela antes de
// invalidar (ver `refreshCustomers`).
// No se devuelve la promesa, para que la operación no espere a la recarga
const reloadCustomers = () => {
  void queryClient
    .cancelQueries({ queryKey: customerKeys.all })
    .then(() => queryClient.invalidateQueries({ queryKey: customerKeys.all }))
}

const showError = (error: Error) => {
  toast.error(error.message)
}

/** Hay una operación de clientes sin terminar: las filas pueden tener valores anteriores. */
export const useIsSavingCustomers = () => useIsMutating({ mutationKey: customerKeys.all }) > 0

export const useCreateCustomer = () =>
  useMutation({
    mutationKey: customerKeys.all,
    mutationFn: customerApi.create,
    // No se agrega a las listas: el orden lo decide la API
    onSuccess: () => {
      toast.success("Cliente creado correctamente")
    },
    onError: showError,
    onSettled: reloadCustomers,
  })

export const useUpdateCustomer = () =>
  useMutation({
    mutationKey: customerKeys.all,
    mutationFn: ({ document, changes }: { document: string; changes: CustomerUpdate }) =>
      customerApi.update(document, changes),
    onSuccess: (updated) => {
      toast.success("Cliente actualizado correctamente")
      saveConfirmed(updated)
    },
    onError: showError,
    onSettled: reloadCustomers,
  })

export const useSetCustomerActive = () =>
  useMutation({
    mutationKey: customerKeys.all,
    mutationFn: ({ document, active }: { document: string; active: boolean }) =>
      customerApi.setActive(document, active),
    onSuccess: (updated, { active }) => {
      toast.success(active ? "Cliente activado correctamente" : "Cliente desactivado correctamente")
      saveConfirmed(updated)
    },
    onError: showError,
    onSettled: reloadCustomers,
  })
