import type { ProductFormValues } from "@/features/products/schema/productSchema"
import type { Product, ProductUpdate } from "@/features/products/types/productTypes"

// Ni id_product ni profit_margin se envían
const toProductData = (values: ProductFormValues) => ({
  id_supplier: values.id_supplier,
  product_name: values.product_name,
  product_description: values.product_description,
  purchase_price: Number(values.purchase_price),
  product_discount: Number(values.product_discount),
  sale_price: Number(values.sale_price),
  vat: Number(values.vat),
  product_state: values.product_state,
})

const toStock = (values: ProductFormValues) => values.stock.map(({ id_branch, quantity }) => ({ id_branch, quantity }))

export const toCreatePayload = (values: ProductFormValues): Omit<Product, "id_product"> => ({
  ...toProductData(values),
  stock: toStock(values),
})

/**
 * `original` es el producto tal como estaba al abrir el diálogo. Solo se envían las sedes
 * cuya cantidad cambió la persona: reenviar las demás desharía las ventas hechas entretanto.
 */
export const toUpdatePayload = (values: ProductFormValues, original: Product): ProductUpdate => {
  const changed = toStock(values).filter(
    ({ id_branch, quantity }) =>
      quantity !== (original.stock.find((s) => s.id_branch === id_branch)?.quantity ?? 0),
  )
  return { ...toProductData(values), ...(changed.length > 0 && { stock: changed }) }
}
