import { useState } from "react"
import { hashKey, useQuery, type QueryKey } from "@tanstack/react-query"

/** Desde cuándo se muestra una consulta. Lo recibido antes no se entrega. */
export interface Visit {
  /** `hashKey` de la consulta */
  id: string
  since: number
}

interface FreshQueryOptions<T> {
  queryKey: QueryKey
  queryFn: () => Promise<T>
  enabled?: boolean
}

/**
 * Consulta que solo entrega lo recibido desde que se entró o se cambió de clave: lo guardado
 * en una visita anterior puede haber cambiado. `earlier` continúa una visita ya empezada.
 *
 * Cuenta cuándo llegó la respuesta, no cuándo se pidió: si al volver a entrar sigue una
 * petición en curso, se aprovecha esa.
 *
 * No se usa `isFetchedAfterMount`: también es verdadero tras un fallo, y mostraría datos viejos.
 */
export const useFreshQuery = <T>(options: FreshQueryOptions<T>, earlier?: Visit | null) => {
  const id = hashKey(options.queryKey)
  const start = (): Visit => (earlier?.id === id ? earlier : { id, since: Date.now() })
  const [stored, setStored] = useState(start)
  let visit = stored
  if (stored.id !== id) {
    visit = start()
    setStored(visit) // durante el render: nunca se pinta la visita anterior
  }
  const { since } = visit

  const { data, error, dataUpdatedAt, errorUpdatedAt, isFetching, refetch } = useQuery({
    ...options,
    // Lo recibido en esta visita no se vuelve a pedir, salvo que se invalide
    staleTime: ({ state }) => (state.dataUpdatedAt >= since ? Infinity : 0),
  })

  return {
    data: dataUpdatedAt >= since ? data : undefined,
    // Mientras se vuelve a pedir, el fallo anterior ya no cuenta
    error: isFetching ? null : error,
    /** Fallo de la última petición terminada. Con datos cargados, sigue hasta que otra responde bien. */
    lastError: error,
    isFetching,
    errorUpdatedAt,
    visit,
    refetch,
  }
}
