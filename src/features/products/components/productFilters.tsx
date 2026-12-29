import type { ProductTableFilters } from "@/features/products/types/productTypes"
import { getSupplierName, supplierOptions } from "@/features/products/utils/suppliers"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Search } from "lucide-react"

interface ProductFiltersProps {
  filters: ProductTableFilters
  search: string
  onFiltersChange: (change: Partial<ProductTableFilters>) => void
  onSearchChange: (search: string) => void
  onClear: () => void
  isLoading: boolean
}

export const ProductFilters = ({
  filters,
  search,
  onFiltersChange,
  onSearchChange,
  onClear,
  isLoading,
}: ProductFiltersProps) => {
  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row items-start md:items-center gap-4 py-4">
        <div className="relative w-full md:w-72">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar productos..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-8"
            disabled={isLoading}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Select
            value={filters.id_supplier?.toString() || ""}
            onValueChange={(value) => onFiltersChange({ id_supplier: value === "all" ? null : value })}
            disabled={isLoading}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filtrar por proveedor" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los proveedores</SelectItem>
              {supplierOptions.map((supplier) => (
                <SelectItem key={supplier.id} value={supplier.id}>
                  {supplier.supplier_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filters.product_state === null ? "all" : filters.product_state ? "active" : "inactive"}
            onValueChange={(value) => {
              if (value === "all") {
                onFiltersChange({ product_state: null })
              } else {
                onFiltersChange({ product_state: value === "active" })
              }
            }}
            disabled={isLoading}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Estado del producto" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              <SelectItem value="active">Activos</SelectItem>
              <SelectItem value="inactive">Inactivos</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              placeholder="Stock mínimo"
              className="w-32"
              value={filters.minStock || ""}
              onChange={(e) => onFiltersChange({ minStock: e.target.value ? Number(e.target.value) : null })}
              disabled={isLoading}
            />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(filters).map(([key, value]) => {
          if (value === null) return null
          let label = ""
          if (key === "id_supplier") {
            label = `Proveedor: ${getSupplierName(value as string)}`
          }
          if (key === "minStock") label = `Stock mín: ${value}`
          if (key === "product_state") label = `Estado: ${value ? "Activo" : "Inactivo"}`

          return (
            <Badge key={key} variant="secondary" className="flex items-center gap-1">
              {label}
              <Button
                variant="ghost"
                size="sm"
                className="h-4 w-4 p-0 ml-1"
                onClick={() => onFiltersChange({ [key]: null })}
                disabled={isLoading}
              >
                ×
              </Button>
            </Badge>
          )
        })}
        {(Object.values(filters).some((v) => v !== null) || search) && (
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={onClear} disabled={isLoading}>
            Limpiar filtros
          </Button>
        )}
      </div>
    </div>
  )
}
