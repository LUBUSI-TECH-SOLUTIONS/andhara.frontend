import { useEffect } from "react";
import { useCustomerStore } from "@/app/stores/customers/customerStore";
import { CostumerTable } from "@/features/customer/components/customerTable";
import { CustomersFilters } from "@/features/customer/components/custumerFilters";
import { ProductTableToolbar } from "@/features/customer/components/customerTableToolbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/features/customer/components/pagination"
import { CustomerSheet } from "@/features/customer/components/customerSheet";

const CustomerPage = () => {
  // La edición no sigue a otra pantalla, donde el cliente seleccionado puede ser otro.
  // Solo si está abierta: cerrarla también quita la selección, que la venta necesita
  useEffect(() => {
    return () => {
      const { isEditDialogOpen, closeEditDialog } = useCustomerStore.getState()
      if (isEditDialogOpen) closeEditDialog()
    }
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Clientes</CardTitle>
      </CardHeader>
      <CardContent className="grid">
        <CustomersFilters />
        <ProductTableToolbar />
        <CostumerTable />
        <Pagination />
        <CustomerSheet />
      </CardContent>
    </Card>
  );
}

export default CustomerPage;