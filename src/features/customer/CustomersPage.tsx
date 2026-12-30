import { useCallback, useMemo, useState } from "react"
import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useSetCustomerActive } from "@/features/customer/api/queries"
import { getColumns } from "@/features/customer/components/columns"
import { CustomerDialog } from "@/features/customer/components/customerDialog"
import { CustomerFilters } from "@/features/customer/components/customerFilters"
import { CustomerSheet } from "@/features/customer/components/customerSheet"
import { CustomerTableToolbar } from "@/features/customer/components/customerTableToolbar"
import { Pagination } from "@/features/customer/components/pagination"
import { useCustomerList } from "@/features/customer/hooks/useCustomerList"
import type { Customer } from "@/features/customer/types/customerTypes"

interface Opening {
  id: number
  customer: Customer | null
  open: boolean
}

const CLOSED: Opening = { id: 0, customer: null, open: false }

export const CustomersPage = () => {
  const list = useCustomerList()
  const { isLoading } = list
  const { mutate: setCustomerActive } = useSetCustomerActive()

  // Cada apertura usa un id nuevo como `key`: empieza con sus propios datos, y un
  // guardado anterior que siga pendiente no puede cerrarla
  const [dialog, setDialog] = useState(CLOSED)
  const [sheet, setSheet] = useState(CLOSED)

  const openDialog = useCallback((customer: Customer | null) => {
    setDialog(({ id }) => ({ id: id + 1, customer, open: true }))
  }, [])

  const openSheet = useCallback((customer: Customer) => {
    setSheet(({ id }) => ({ id: id + 1, customer, open: true }))
  }, [])

  const toggleCustomer = useCallback(
    (customer: Customer) => {
      setCustomerActive({ document: customer.customer_document, active: !customer.customer_state })
    },
    [setCustomerActive],
  )

  const columns = useMemo(
    () => getColumns({ onEdit: openDialog, onToggle: toggleCustomer, onHistory: openSheet }),
    [openDialog, toggleCustomer, openSheet],
  )

  const table = useReactTable({
    data: list.customers,
    columns,
    // Con el índice, un menú abierto pasaría a otro cliente si la lista cambia al recargar
    getRowId: (customer) => customer.customer_document,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Clientes</CardTitle>
        </CardHeader>
        <CardContent className="grid">
          {list.reloadError && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{list.reloadError.message}</AlertDescription>
            </Alert>
          )}
          <CustomerFilters
            search={list.search}
            branch={list.branch}
            onSearchChange={list.setSearch}
            onBranchChange={list.setBranch}
            onClear={list.clearFilters}
            isLoading={isLoading}
          />
          <CustomerTableToolbar onNew={() => openDialog(null)} isLoading={isLoading} />
          <section className="rounded border overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow key={headerGroup.id}>
                      {headerGroup.headers.map((header) => (
                        <TableHead key={header.id} className="whitespace-nowrap">
                          {isLoading ? (
                            <Skeleton className="h-6 w-full max-w-[120px]" />
                          ) : (
                            flexRender(header.column.columnDef.header, header.getContext())
                          )}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody className="gap-2">
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="h-24 text-center">
                        <Skeleton className="h-10 w-full" />
                      </TableCell>
                    </TableRow>
                  ) : table.getRowModel().rows.length ? (
                    table.getRowModel().rows.map((row) => (
                      <TableRow key={row.id}>
                        {row.getVisibleCells().map((cell) => (
                          <TableCell
                            key={cell.id}
                            className={`sticky ${cell.column.id === "actions" ? "right-0" : ""} bg-background`}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="h-24 text-center">
                        No se encontrarón resultados.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </section>
          <Pagination
            pageIndex={list.pageIndex}
            pageSize={list.pageSize}
            hasNextPage={list.hasNextPage}
            onPageChange={list.setPageIndex}
            onPageSizeChange={list.setPageSize}
            isLoading={isLoading}
          />
        </CardContent>
      </Card>
      <CustomerDialog
        key={`dialog-${dialog.id}`}
        customer={dialog.customer}
        open={dialog.open}
        onClose={() => setDialog((current) => ({ ...current, open: false }))}
      />
      <CustomerSheet
        key={`sheet-${sheet.id}`}
        customer={sheet.customer}
        open={sheet.open}
        onClose={() => setSheet((current) => ({ ...current, open: false }))}
      />
    </>
  )
}
