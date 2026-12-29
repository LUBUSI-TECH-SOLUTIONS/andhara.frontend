import { useSaleCustomer } from "@/features/newPurchase/hooks/useSaleCustomer"
import { useProducts } from "@/features/products"
import { formatCurrency } from "@/lib/format"
import { usePurchaseStore } from "@/app/stores/purchaseStore"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { MinusCircle, Package, PlusCircle } from "lucide-react"
import { SelectedProdcutsCard } from "@/features/newPurchase/components/selectedProductsCards"
import { getBranchStock } from "@/features/newPurchase/utils/sale"

export const PurchaseFormProducts = () => {
  const saleCustomer = useSaleCustomer()
  const { data, error, isError, isPending, refetch } = useProducts()
  const { addOrUpdateProduct, removeUnitFromProduct, selectedProducts, resetSale, setActiveTab } = usePurchaseStore()

  const handleNext = () => {
    setActiveTab("summary")
  }

  const selectedBranch = saleCustomer?.branch.id_branch

  const activeProducts = (data ?? []).filter((p) => p.product_state !== false)

  return (
    <>
      <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
        <div>
          <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
            <Package className="h-4 w-4 text-slate-600 dark:text-slate-400" />
            Productos Disponibles en {saleCustomer?.branch.branch_name}
          </h3>
          {isError && (
            <Alert variant="destructive" className="mb-2">
              <AlertDescription>
                {error.message}
                <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
                  Reintentar
                </Button>
              </AlertDescription>
            </Alert>
          )}
          <div className="border rounded-md overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="font-medium">Poducto</TableHead>
                  <TableHead className="text-right font-medium">Precio</TableHead>
                  <TableHead className="text-center font-medium">Stock</TableHead>
                  <TableHead className="w-[80px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeProducts.length === 0 ? (
                  // Si la carga falló, no se sabe si hay productos
                  !isError && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-4 text-sm text-muted-foreground">
                        {isPending ? "Cargando..." : "No hay productos disponibles"}
                      </TableCell>
                    </TableRow>
                  )
                ) : (
                  activeProducts.map((product) => {
                    const stock = getBranchStock(product, selectedBranch)
                    const quantity = selectedProducts.find((p) => p.id_product === product.id_product)?.unit_quantity ?? 0

                    return (
                      <TableRow key={product.id_product}>
                        <TableCell className="font-medium text-sm max-w-[150px]">
                          <div>
                            <h2>{product.product_name}</h2>
                            <span className="text-sm font-extralight text-muted-foreground">{product.product_description}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {formatCurrency(Number(product.sale_price))}
                        </TableCell>
                        <TableCell className="text-center">
                          {stock > 0 ? (
                            <Badge variant={
                              stock > 5 ? "default" : "destructive"
                            } >{stock}</Badge>
                          ) : (
                            <Badge variant="destructive" className="text-sm">Sin Stock</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {
                            quantity > 0 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => removeUnitFromProduct(product?.id_product || "")}
                              >
                                <MinusCircle className="h-3 w-3" />
                                <span className="sr-only">Disminuir</span>
                              </Button>
                            )
                          }
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            disabled={quantity >= stock}
                            onClick={() => addOrUpdateProduct(product?.id_product || "", stock)}
                          >
                            <PlusCircle className="h-3 w-3 text-slate-600" />
                            <span className="sr-only">Aumentar</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
        <SelectedProdcutsCard />
      </div>
      <div className="flex items-center justify-end gap-2 mt-4">
        <Button
          variant="outline"
          type="button"
          className="mt-4"
          onClick={resetSale}
        >
          Cancelar
        </Button>
        <Button
          variant="default"
          className="mt-4"
          type="button"
          disabled={selectedProducts.length === 0}
          onClick={handleNext}
        >
          Siguiente
        </Button>
      </div>
    </>
  )
}