import apiClient from "@/app/apiClient"
import { supplierStatic } from "@/shared/static"
import type { Product } from "@/features/products/types/productTypes"

/**
 * Service responsible for interacting with the product API and managing product-related logic.
 */
export const ProductService = {
  /**
   * Retrieves the name of a supplier by its ID from a static supplier list.
   * @param supplierId - The ID of the supplier.
   * @returns The supplier name, or the ID if not found.
   */
  getSupplierName: (supplierId: string): string => {
    const supplier = supplierStatic.find((s) => s.id === supplierId)
    return supplier ? supplier.supplier_name : supplierId
  },

  /**
   * Returns supplier options for filtering, derived from a static list.
   * @returns An array of supplier IDs and names.
   */
  getSupplierFilterOptions: () => {
    return supplierStatic.map((supplier) => ({
      id: supplier.id,
      supplier_name: supplier.supplier_name,
    }))
  },

  /**
   * Updates an existing product.
   * @param product - The product object including its ID.
   * @returns A promise that resolves to the updated product.
   * @throws Error if the request fails.
   */
  updateProduct: async (product: Product): Promise<Product> => {
    const response = await apiClient.put<Product>(`/v1/product/update-product/${product.id_product}`, product)
    return response.data
  },

  /**
   * Filters a list of products by the supplier ID.
   * @param products - The full list of products.
   * @param supplierId - The ID of the supplier to filter by.
   * @returns The filtered list of products.
   */
  filterProductsBySupplier: (products: Product[], supplierId: string | null): Product[] => {
    if (!supplierId) return products
    return products.filter((product) => product.id_supplier === supplierId)
  },
}
