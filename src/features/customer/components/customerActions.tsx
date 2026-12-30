import { formaterDate } from "@/lib/utils"
import { useIsSavingCustomers } from "@/features/customer/api/queries"
import type { Customer } from "@/features/customer/types/customerTypes"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Edit, ExternalLink, MoreHorizontal, Power, ShoppingCart } from "lucide-react"
import { useNavigate } from "react-router-dom"

interface CustomerActionsProps {
  customer: Customer
  onEdit: (customer: Customer) => void
  onToggle: (customer: Customer) => void
}

export const CustomerActions = ({ customer, onEdit, onToggle }: CustomerActionsProps) => {
  // Se lee aquí y no en las columnas: recrearlas cerraría los menús abiertos
  const isSaving = useIsSavingCustomers()
  const navigate = useNavigate()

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
        <DropdownMenuItem disabled={isSaving} onSelect={() => onEdit(customer)}>
          <Edit className="mr-2 h-4 w-4" />
          Editar
        </DropdownMenuItem>
        {/* Vender no parte de esta fila: la venta consulta al cliente de nuevo */}
        <DropdownMenuItem
          disabled={!customer.customer_state}
          onSelect={() => navigate(`/nueva-compra/${encodeURIComponent(customer.customer_document)}`)}
        >
          <ShoppingCart className="mr-2 h-4 w-4" />
          Agregar venta
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isSaving} onSelect={() => onToggle(customer)}>
          <Power className="mr-2 h-4 w-4" />
          {customer.customer_state ? "Desactivar" : "Activar"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface CustomerDataActionProps {
  customer: Customer
  onHistory: (customer: Customer) => void
}

export const CustomerDataAction = ({ customer, onHistory }: CustomerDataActionProps) => {
  return (
    <Button variant="link" className="cursor-pointer" onClick={() => onHistory(customer)}>
      {customer.last_purchase?.purchase_date
        ? formaterDate(customer.last_purchase.purchase_date)
        : "No registrado"}
      <ExternalLink className="h-4 w-4 ml-1" />
    </Button>
  )
}
