import apiClient from "@/app/apiClient"
import type { Product } from "@/features/products/types/productTypes"

export const productApi = {
  list: async (): Promise<Product[]> => {
    const response = await apiClient.get<Product[]>("/v1/product/products")
    return response.data
  },

  create: async (product: Omit<Product, "id_product">): Promise<Product> => {
    const response = await apiClient.post<Product>("/v1/product/create-product", product)
    return response.data
  },

  setActive: async (id: string, active: boolean): Promise<void> => {
    await apiClient.patch(`/v1/product/toggle-product/${id}?activate=${active}`)
  },
}
