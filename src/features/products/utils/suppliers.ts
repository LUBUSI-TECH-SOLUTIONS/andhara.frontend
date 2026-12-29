import { supplierStatic } from "@/shared/static"

/** Nombre del proveedor, o el id si no existe. */
export const getSupplierName = (id: string): string =>
  supplierStatic.find((s) => s.id === id)?.supplier_name ?? id

export const supplierOptions: { id: string; supplier_name: string }[] = supplierStatic.map(
  ({ id, supplier_name }) => ({ id, supplier_name }),
)
