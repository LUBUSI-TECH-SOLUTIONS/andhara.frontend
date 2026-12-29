import { useIsSavingProducts } from "@/features/products/api/queries"
import type { Product } from "@/features/products/types/productTypes"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Edit, MoreHorizontal, Power} from "lucide-react"

interface ProductActionsProps {
  product: Product
  onEdit: (product: Product) => void
  onToggle: (product: Product) => void
}

export const ProductActions = ({ product, onEdit, onToggle }: ProductActionsProps) => {
  // Se lee aquí y no en las columnas: recrearlas cerraría los menús abiertos
  const isSaving = useIsSavingProducts()

  return (
    // Sin modal={false}, la página queda sin responder al cerrar el diálogo que abre el menú
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-8 w-8 p-0">
          <span className="sr-only">Abrir menú</span>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={isSaving} onSelect={() => onEdit(product)}>
          <Edit className="mr-2 h-4 w-4" />
          Editar
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isSaving} onSelect={() => onToggle(product)}>
          <Power className="mr-2 h-4 w-4" />
          {product.product_state ? "Desactivar" : "Activar"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
