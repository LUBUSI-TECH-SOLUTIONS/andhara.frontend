import { useEffect, useRef, useState, type ChangeEvent } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { CustomerView } from "@/features/customer/store"
import { branchesStatic } from "@/shared/static"
import { Search, Store } from "lucide-react"

interface CustomerFiltersProps {
  search: CustomerView["search"]
  branch: CustomerView["branch"]
  onSearchChange: CustomerView["setSearch"]
  onBranchChange: CustomerView["setBranch"]
  onClear: () => void
  isLoading: boolean
}

export const CustomerFilters = ({
  search,
  branch,
  onSearchChange,
  onBranchChange,
  onClear,
  isLoading,
}: CustomerFiltersProps) => {
  // Lo escrito se ve en el acto; se busca 300 ms después de la última tecla
  const [localSearch, setLocalSearch] = useState(search)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const handleSearchChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target
    setLocalSearch(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => onSearchChange(value), 300)
  }

  const handleClear = () => {
    // Lo recién escrito no debe buscarse después de limpiar
    clearTimeout(timer.current)
    setLocalSearch("")
    onClear()
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col md:flex-row items-start md:items-center gap-4 py-4">
        <div className="relative w-full md:w-72">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar clientes..."
            value={localSearch}
            onChange={handleSearchChange}
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Select
            value={branch?.branch_name ?? "all"}
            onValueChange={(value) => onBranchChange(branchesStatic.find((b) => b.branch_name === value) ?? null)}
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Selecciona una sede" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                <Store className="mr-2 h-4 w-4" />
                Todas las sedes
              </SelectItem>
              {branchesStatic.map((option) => (
                <SelectItem key={option.id_branch} value={option.branch_name}>
                  {option.branch_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {branch && (
          <Badge variant="secondary" className="flex items-center gap-1">
            Sede: {branch.branch_name}
            <Button
              variant="ghost"
              size="sm"
              className="h-4 w-4 p-0 ml-1"
              onClick={() => onBranchChange(null)}
              disabled={isLoading}
            >
              ×
            </Button>
          </Badge>
        )}
        {(branch || search) && (
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={handleClear} disabled={isLoading}>
            Limpiar filtros
          </Button>
        )}
      </div>
    </section>
  )
}
