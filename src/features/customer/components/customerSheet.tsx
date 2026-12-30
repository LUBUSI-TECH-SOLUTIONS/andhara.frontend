import { formaterDate } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomerHistory } from "@/features/customer/api/queries";
import { PurchaseSkeleton } from "@/features/customer/components/purchaseSkeleton";
import type { Customer } from "@/features/customer/types/customerTypes";

interface CustomerSheetProps {
  /** `null` solo antes de la primera apertura. */
  customer: Customer | null
  open: boolean
  onClose: () => void
}

/** Cada apertura debe ser una instancia nueva (`key`): así vuelve a pedir el historial. */
export const CustomerSheet = ({ customer, open, onClose }: CustomerSheetProps) => {
  const { history, error, isLoading, retry } = useCustomerHistory(customer?.customer_document)

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent
        className="w-full sm:max-w-md md:max-w-lg p-5"
        // Sin historial no hay descripción a la cual apuntar
        {...(!history && { "aria-describedby": undefined })}
      >
        <SheetHeader>
          <SheetTitle className="text-3xl">Compras realizadas</SheetTitle>
          {isLoading && <Skeleton className="h-5 w-48" />}
          {history && (
            <SheetDescription className="font-medium text-primary">
              Historial de compras: {formatCurrency(history.historical_purchases)}
            </SheetDescription>
          )}
        </SheetHeader>
        <Separator />
        <ScrollArea className="h-[calc(100vh-180px)]">
          <div className="space-y-6">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>
                  {error.message}
                  <Button type="button" variant="outline" size="sm" onClick={retry}>
                    Reintentar
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            {isLoading && (
              <>
                <PurchaseSkeleton />
                <PurchaseSkeleton />
                <PurchaseSkeleton />
              </>
            )}
            {history?.purchases.map((purchase) => (
              <Card key={purchase.id_purchase} className="border-l-4 border-l-primary">
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-center">
                    <CardTitle className="text-lg">Compra del {formaterDate(purchase.purchase_date)}</CardTitle>
                    <Badge variant="secondary" className="font-semibold">
                      {formatCurrency(purchase.total_purchase)}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Duración: {purchase.purchase_duration} días</span>
                    <span className="font-medium">Próxima compra: {formaterDate(purchase.next_purchase_date)}</span>
                  </div>
                </CardHeader>
                <CardContent>
                  <h4 className="font-medium mb-2">Productos:</h4>
                  <div className="space-y-3">
                    {purchase.products.map((product) => (
                      <div key={product.id_product} className="bg-muted p-3 rounded-md">
                        <div className="flex justify-between items-center">
                          <span className="font-medium">{product.product_name}</span>
                          <Badge variant="secondary">
                            {product.unit_quantity} {product.unit_quantity > 1 ? "unidades" : "unidad"}
                          </Badge>
                        </div>
                        <Separator className="my-2" />
                        <div className="grid grid-cols-2 gap-2 mt-2 text-sm">
                          <div>
                            <span className="text-muted-foreground">Subtotal (sin IVA):</span>
                            <p>{formatCurrency(product.subtotal_without_vat)}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Total (con IVA):</span>
                            <p className="font-semibold">{formatCurrency(product.total_price_with_vat)}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </ScrollArea>
        <div className="mt-6 flex justify-between items-center">
          <div>
            {(isLoading || history) && <p className="text-muted-foreground">Total de compras</p>}
            {isLoading && <Skeleton className="h-8 w-24 mt-1" />}
            {history && <p className="text-2xl font-bold">{formatCurrency(history.historical_purchases)}</p>}
          </div>
          <Button onClick={onClose}>Cerrar</Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
