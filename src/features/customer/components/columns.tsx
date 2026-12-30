import { formaterDate } from "@/lib/utils"
import { ColumnDef } from "@tanstack/react-table"
import { Customer } from "@/features/customer/types/customerTypes"
import { formatCurrency } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { CustomerActions, CustomerDataAction } from "@/features/customer/components/customerActions"
import { CustomerDiagnosis } from "./customerDiagnosis"

interface ColumnOptions {
  onEdit: (customer: Customer) => void
  onToggle: (customer: Customer) => void
  onHistory: (customer: Customer) => void
}

export const getColumns = ({ onEdit, onToggle, onHistory }: ColumnOptions): ColumnDef<Customer>[] => {
  return [
    {
      id: "branch_name",
      accessorFn: (row) => row.branch?.branch_name,
      header: "Sucursal",
      cell: ({ row }) => (
        <div className="text-left max-w-[100px] truncate">
          {row.original.branch?.branch_name}
        </div>
      ),
    },
    {
      id: "purchase_date",
      accessorFn: (row) => row.last_purchase?.next_purchase_date,
      header: "Última compra",
      cell: ({ row }) => (
        <CustomerDataAction customer={row.original} onHistory={onHistory} />
      )
    },
    {
      accessorKey: "customer_first_name",
      header: "Nombre",
      cell: ({ row }) => (
        <div className="text-left">
          {row.getValue("customer_first_name")}
        </div>
      ),
    },
    {
      accessorKey: "customer_last_name",
      header: "Apellido",
      cell: ({ row }) => (
        <div className="text-left">
          {row.getValue("customer_last_name")}
        </div>
      ),
    },
    {
      accessorKey: "medical_diagnosis",
      header: "Diagnóstico",
      cell: ({ row }) => (
       <CustomerDiagnosis row={row}/>
      ),
    },
    {
      accessorKey: "document_type",
      header: "Tipo de documento",
      cell: ({ row }) => (
        <div className="text-center">
          {row.getValue("document_type")}
        </div>
      ),
    },
    {
      accessorKey: "customer_document",
      header: "Documento",
      cell: ({ row }) => (
        <div className="text-center">
          {row.getValue("customer_document")}
        </div>
      ),
    },
    {
      accessorKey: "phone_number",
      header: "Teléfono",
      cell: ({ row }) => (
        <div className="text-center">
          {row.getValue("phone_number")}
        </div>
      ),
    },
    {
      accessorKey: "email",
      header: "Correo",
      cell: ({ row }) => (
        <div className="text-left">
          {row.getValue("email")}
        </div>
      ),
    },
    {
      accessorKey: "home_address",
      header: "Dirección",
      cell: ({ row }) => (
        <div className="text-left">
          {row.getValue("home_address")}
        </div>
      ),
    },
    {
      id: "branch.city_name",
      accessorFn: (row) => row.branch?.city_name,
      header: "Ciudad",
      cell: ({ row }) => (
        <div className="text-left">
          {row.getValue("branch.city_name")}
        </div>
      ),
    },
    {
      id: "branch.department_name",
      accessorFn: (row) => row.branch?.department_name,
      header: "Departamento",
      cell: ({ row }) => (
        <div className="text-left">
          {row.getValue("branch.department_name")}
        </div>
      ),
    },
    {
      id: "last_purchase.total_purchase",
      accessorFn: (row) => row.last_purchase?.total_purchase,
      header: "Total compra",
      cell: ({ row }) => {
        const total = row.original.last_purchase?.total_purchase
        return (
          <div className="text-right">
            {total ?
              formatCurrency(Number(row.original.last_purchase?.total_purchase || "")) :
              formatCurrency(Number("0"))
            }
          </div>
        )
      },
    },
    {
      id: "last_purchase.next_purchase_date",
      accessorFn: (row) => row.last_purchase?.next_purchase_date,
      header: "Próxima compra",
      cell: ({ row }) => {
        const next_date = row.original.last_purchase?.next_purchase_date
        return (
          <div className="text-center">
            {next_date ?
              formaterDate(row.original.last_purchase?.next_purchase_date || "") :
              "No registrado"
            }
          </div>
        )
      },
    },
    {
      accessorKey: "customer_state",
      header: () => (
        <div className="text-center">
          Estado
        </div>
      ),
      cell: ({ row }) => (
        <div className="flex items-center justify-center">
          <Badge className="text-center" variant={row.getValue("customer_state") ? "success" : "destructive"}>
            {row.getValue("customer_state") ? "Activo" : "Inactivo"}
          </Badge>
        </div>
      ),
    },
    {
      id: "actions",
      header: "Acciones",
      cell: ({ row }) => (
        <div className="sticky right-0 bg-background">
          <CustomerActions customer={row.original} onEdit={onEdit} onToggle={onToggle} />
        </div>
      ),
      size: 100,
      enableSorting: false,
      enableColumnFilter: false
    }
  ]
}

