import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { productApi } from "@/features/products/api/productApi"
import type { ProductUpdate } from "@/features/products/types/productTypes"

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

const showError = (error: Error) => {
  toast.error(error.message)
}

export const useCreateProduct = () => {
  const reload = useReloadProducts()
  return useMutation({
    mutationFn: productApi.create,
    onSuccess: () => {
      toast.success("Producto creado correctamente")
    },
    onError: showError,
    onSettled: reload,
  })
}

export const useUpdateProduct = () => {
  const reload = useReloadProducts()
  return useMutation({
    mutationFn: ({ id, product }: { id: string; product: ProductUpdate }) => productApi.update(id, product),
    onSuccess: () => {
      toast.success("Producto actualizado correctamente")
    },
    onError: showError,
    onSettled: reload,
  })
}

export const useSetProductActive = () => {
  const reload = useReloadProducts()
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => productApi.setActive(id, active),
    onSuccess: (_, { active }) => {
      toast.success(active ? "Producto activado correctamente" : "Producto desactivado correctamente")
    },
    onError: showError,
    onSettled: reload,
  })
}
