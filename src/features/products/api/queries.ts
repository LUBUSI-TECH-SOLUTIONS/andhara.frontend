import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { queryClient } from "@/app/queryClient"
import { productApi } from "@/features/products/api/productApi"
import type { Product, ProductUpdate } from "@/features/products/types/productTypes"

export const productKeys = { all: ["products"] as const }

export const useProducts = () =>
  useQuery({
    queryKey: productKeys.all,
    queryFn: productApi.list,
    // El carrito solo guarda ids: el resumen necesita los precios mientras dure la sesión
    gcTime: Infinity,
  })

// También si falla: sin respuesta no se sabe si quedó guardado.
// No se devuelve la promesa, para que la operación no espere a la recarga
const useReloadProducts = () => {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: productKeys.all })
  }
}

// La recarga puede tardar o fallar: lo confirmado se escribe ya en la lista. Con la fila
// vieja, la siguiente edición enviaría los valores anteriores.
// Antes se cancela la lista en curso, que pudo pedirse antes del cambio. Invalidar no
// alcanza: si todavía no hay datos, se queda con esa misma petición
const useSaveInList = () => {
  const queryClient = useQueryClient()
  return async (change: (products: Product[]) => Product[]) => {
    await queryClient.cancelQueries({ queryKey: productKeys.all })
    queryClient.setQueryData<Product[]>(productKeys.all, (products) => products && change(products))
  }
}

/**
 * Para otros módulos que cambian los productos, como una venta el stock. No espera ni falla.
 * Se cancela antes de invalidar: si ninguna pantalla usa la lista, invalidar no descarta una
 * petición en curso, y la siguiente pantalla la reutilizaría. Los datos se conservan.
 */
export const refreshProducts = (): void => {
  void queryClient
    .cancelQueries({ queryKey: productKeys.all })
    .then(() => queryClient.invalidateQueries({ queryKey: productKeys.all }))
}

/** Hay una operación de productos sin terminar: la lista puede tener valores anteriores. */
export const useIsSavingProducts = () => useIsMutating({ mutationKey: productKeys.all }) > 0

const showError = (error: Error) => {
  toast.error(error.message)
}

export const useCreateProduct = () => {
  const reload = useReloadProducts()
  const saveInList = useSaveInList()
  return useMutation({
    mutationKey: productKeys.all,
    mutationFn: productApi.create,
    onSuccess: async (created) => {
      toast.success("Producto creado correctamente")
      await saveInList((products) =>
        products.some((p) => p.id_product === created.id_product) ? products : [...products, created],
      )
    },
    onError: showError,
    onSettled: reload,
  })
}

export const useUpdateProduct = () => {
  const reload = useReloadProducts()
  const saveInList = useSaveInList()
  return useMutation({
    mutationKey: productKeys.all,
    mutationFn: ({ id, product }: { id: string; product: ProductUpdate }) => productApi.update(id, product),
    onSuccess: async (updated, { id }) => {
      toast.success("Producto actualizado correctamente")
      await saveInList((products) => products.map((p) => (p.id_product === id ? updated : p)))
    },
    onError: showError,
    onSettled: reload,
  })
}

export const useSetProductActive = () => {
  const reload = useReloadProducts()
  const saveInList = useSaveInList()
  return useMutation({
    mutationKey: productKeys.all,
    mutationFn: ({ id, active }: { id: string; active: boolean }) => productApi.setActive(id, active),
    onSuccess: async (_, { id, active }) => {
      toast.success(active ? "Producto activado correctamente" : "Producto desactivado correctamente")
      await saveInList((products) =>
        products.map((p) => (p.id_product === id ? { ...p, product_state: active } : p)),
      )
    },
    onError: showError,
    onSettled: reload,
  })
}
