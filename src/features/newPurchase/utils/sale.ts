import { ProductSelected } from "@/features/dashboard/types/purchaseTypes"
import { Product } from "@/features/products/types/productTypes"

export interface SaleTotals {
  subtotal: number
  vat: number
  delivery: number
  total: number
}

export const getBranchStock = (product: Product, branchId: string | undefined): number =>
  product.stock.find((s) => s.id_branch === branchId)?.quantity ?? 0

// El total es precio × cantidad × (1 + IVA / 100). `product_discount` no se aplica
export const getSaleTotals = (products: Product[], selected: ProductSelected[], deliveryCost: number): SaleTotals => {
  let subtotal = 0
  let vat = 0
  for (const { id_product, unit_quantity } of selected) {
    const product = products.find((p) => p.id_product === id_product)
    if (!product) continue
    const amount = Number(product.sale_price) * unit_quantity
    subtotal += amount
    vat += amount * Number(product.vat ?? 0) / 100
  }
  return { subtotal, vat, delivery: deliveryCost, total: subtotal + vat + deliveryCost }
}
