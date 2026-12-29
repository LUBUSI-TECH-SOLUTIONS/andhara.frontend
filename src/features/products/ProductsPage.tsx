import { useCallback, useMemo, useState } from "react";
import {
   flexRender,
   getCoreRowModel,
   useReactTable,
} from "@tanstack/react-table";

import { Loader2 } from "lucide-react";
import {
   Table,
   TableBody,
   TableCell,
   TableHead,
   TableHeader,
   TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
   useProducts,
   useSetProductActive,
} from "@/features/products/api/queries";
import { getColumns } from "@/features/products/components/columns";
import { ProductDialog } from "@/features/products/components/productDialog";
import { Pagination } from "@/features/products/components/pagination";
import { ProductFilters } from "@/features/products/components/productFilters";
import { ProductTableToolbar } from "@/features/products/components/productTableToolbar";
import { useProductList } from "@/features/products/hooks/useProductList";
import type { Product } from "@/features/products/types/productTypes";

// Referencia fija: un arreglo nuevo por render recalcularía la lista mientras carga
const NO_PRODUCTS: Product[] = [];

export const ProductsPage = () => {
   const { data = NO_PRODUCTS, isFetchedAfterMount, error } = useProducts();
   // Lo que quedó en memoria de otra visita puede ser viejo, y editarlo reenviaría valores
   // anteriores: se espera la primera respuesta desde que se entra
   const isLoading = !isFetchedAfterMount;
   const list = useProductList(data);
   const { sort, toggleSort } = list;
   const { mutate: setProductActive } = useSetProductActive();

   // Cada apertura usa un id nuevo como `key` del diálogo: empieza con sus propios
   // datos, y un guardado anterior que siga pendiente no puede cerrarla
   const [dialog, setDialog] = useState<{
      id: number;
      product: Product | null;
      open: boolean;
   }>({ id: 0, product: null, open: false });

   const openDialog = useCallback((product: Product | null) => {
      setDialog(({ id }) => ({ id: id + 1, product, open: true }));
   }, []);

   const closeDialog = useCallback(() => {
      setDialog((current) => ({ ...current, open: false }));
   }, []);

   const toggleProduct = useCallback(
      (product: Product) => {
         setProductActive({
            id: product.id_product!,
            active: !product.product_state,
         });
      },
      [setProductActive]
   );

   const columns = useMemo(
      () =>
         getColumns({
            sort,
            onSort: toggleSort,
            onEdit: openDialog,
            onToggle: toggleProduct,
            isLoading,
         }),
      [sort, toggleSort, openDialog, toggleProduct, isLoading]
   );

   const table = useReactTable({
      data: list.rows,
      columns,
      // Con el índice, un menú abierto pasaría a otro producto si la lista cambia al recargar
      getRowId: (product) => product.id_product!,
      getCoreRowModel: getCoreRowModel(),
   });

   return (
      <section className="space-y-4">
         <Card>
            <CardHeader>
               <CardTitle className="text-2xl font-semibold">
                  Productos
               </CardTitle>
            </CardHeader>
            <CardContent className="grid">
               {error && (
                  <Alert variant="destructive" className="mb-4">
                     <AlertDescription>{error.message}</AlertDescription>
                  </Alert>
               )}

               <ProductFilters
                  filters={list.filters}
                  search={list.search}
                  onFiltersChange={list.setFilters}
                  onSearchChange={list.setSearch}
                  onClear={list.clearFilters}
                  isLoading={isLoading}
               />
               <ProductTableToolbar
                  table={table}
                  onNew={() => openDialog(null)}
                  isLoading={isLoading}
               />

               <div className="rounded border overflow-hidden">
                  <div className="overflow-x-auto">
                     <Table>
                        <TableHeader>
                           {table.getHeaderGroups().map((headerGroup) => (
                              <TableRow key={headerGroup.id}>
                                 {headerGroup.headers.map((header) => (
                                    <TableHead
                                       key={header.id}
                                       className="whitespace-nowrap">
                                       {header.isPlaceholder
                                          ? null
                                          : flexRender(
                                             header.column.columnDef.header,
                                             header.getContext()
                                          )}
                                    </TableHead>
                                 ))}
                              </TableRow>
                           ))}
                        </TableHeader>
                        <TableBody>
                           {isLoading ? (
                              <TableRow>
                                 <TableCell
                                    colSpan={
                                       table.getVisibleLeafColumns().length
                                    }
                                    className="h-24 text-center">
                                    <div className="flex justify-center items-center">
                                       <Loader2 className="h-6 w-4 animate-spin mr-2" />
                                       Cargando productos...
                                    </div>
                                 </TableCell>
                              </TableRow>
                           ) : table.getRowModel().rows.length ? (
                              table.getRowModel().rows.map((row) => (
                                 <TableRow key={row.id}>
                                    {row.getVisibleCells().map((cell) => (
                                       <TableCell key={cell.id}>
                                          {flexRender(
                                             cell.column.columnDef.cell,
                                             cell.getContext()
                                          )}
                                       </TableCell>
                                    ))}
                                 </TableRow>
                              ))
                           ) : (
                              <TableRow>
                                 <TableCell
                                    colSpan={
                                       table.getVisibleLeafColumns().length
                                    }
                                    className="h-24 text-center">
                                    No se encontraron resultados.
                                 </TableCell>
                              </TableRow>
                           )}
                        </TableBody>
                     </Table>
                  </div>
               </div>
               <Pagination
                  pageIndex={list.pageIndex}
                  pageSize={list.pageSize}
                  total={list.total}
                  pageCount={list.pageCount}
                  onPageChange={list.setPageIndex}
                  onPageSizeChange={list.setPageSize}
                  isLoading={isLoading}
               />
            </CardContent>
         </Card>
         <ProductDialog
            key={dialog.id}
            product={dialog.product}
            open={dialog.open}
            onClose={closeDialog}
         />
      </section>
   );
};
