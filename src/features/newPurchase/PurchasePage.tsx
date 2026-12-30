import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Form } from "@/components/ui/form"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ArrowLeft, ShoppingCart } from "lucide-react"
import { PurchaseFormDetails } from "./components/purchaseFormDetails"
import { PurchaseFormProducts } from "./components/purchaseProductSelector"
import { PurchaseSumary } from "./components/purchaseSumary"
import { Button } from "@/components/ui/button"
import { usePurchaseStore } from "@/app/stores/purchaseStore"
import { useForm } from "react-hook-form"
import { PurchaseFormValue, purchaseSchema } from "../dashboard/schema/purchaseSchema"
import { zodResolver } from "@hookform/resolvers/zod"
import { PurchaseRequest } from "../dashboard/types/purchaseTypes"
import { Separator } from "@/components/ui/separator"
import { formatCurrency } from "@/lib/format"
import { formaterDate } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { useEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { useCustomerHistory } from "@/features/customer"
import { SaleCustomerContext, useUrlCustomer } from "./hooks/useSaleCustomer"


export const PurchasePage = () => {
  const { activeTab, setActiveTab, selectedProducts, createPurchase, isLoading, resetSale } = usePurchaseStore()
  const navigate = useNavigate()
  const { saleCustomer, chooseCustomer } = useUrlCustomer()
  const saleDocument = saleCustomer?.customer_document
  const saleBranch = saleCustomer?.branch.id_branch
  const {
    history,
    error: historyError,
    isLoading: isHistoryLoading,
    isReloading: isHistoryReloading,
    isOutdated: isHistoryOutdated,
    retry: retryHistory,
  } = useCustomerHistory(saleDocument)

  // Cambia cada vez que se abandona la venta actual
  const currentSale = useRef({})
  // La venta que se está enviando, si hay una
  const submittingSale = useRef<object | null>(null)

  // Cliente cuyo carrito se acaba de vaciar con productos dentro
  const emptiedDocument = useRef<string | undefined>(undefined)

  // Vacía el carrito al cambiar el cliente o su sede y al salir de la pantalla:
  // el stock y la venta son de una sede
  useEffect(() => {
    // Mismo cliente: lo que cambió fue la sede
    if (saleDocument && emptiedDocument.current === saleDocument) {
      toast.warning("La sede del cliente cambió. Elige de nuevo los productos")
    }
    return () => {
      const hadProducts = usePurchaseStore.getState().selectedProducts.length > 0
      // Una venta ya enviada no se avisa: pedir los productos otra vez invitaría a repetirla
      const isSubmitting = submittingSale.current === currentSale.current
      emptiedDocument.current = hadProducts && !isSubmitting ? saleDocument : undefined
      currentSale.current = {}
      resetSale()
    }
  }, [saleDocument, saleBranch, resetSale])

  const form = useForm<PurchaseFormValue>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      purchase_duration: "",
      payment_type: "",
      payment_status: "",
      remaining_balance: "",
      delivery_type: "",
      delivery_comment: "",
      delivery_cost: "0",
    },
    mode: "onChange",
  })

  // El saldo y el comentario son de cada cliente: se borran al pasar de uno a otro,
  // no al elegir el primero
  const lastDocument = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!saleDocument) return
    if (lastDocument.current && lastDocument.current !== saleDocument) {
      form.resetField("remaining_balance")
      form.resetField("delivery_comment")
    }
    lastDocument.current = saleDocument
  }, [saleDocument, form])

  const isSelectCustomer = saleBranch ? false : true

  const onSubmit = async (data: PurchaseFormValue) => {
    // Un segundo envío no debe sacar de la pantalla mientras el primero sigue en curso
    if (usePurchaseStore.getState().isLoading) return
    if (!saleCustomer) return
    const sale = currentSale.current
    submittingSale.current = sale
    try {
      const finalData: PurchaseRequest = {
        customer_document: saleCustomer.customer_document,
        id_branch: saleCustomer.branch.id_branch,
        purchase_duration: Number(data.purchase_duration),
        payment_type: data.payment_type,
        payment_status: data.payment_status,
        remaining_balance: Number(data.remaining_balance),
        delivery_type: data.delivery_type,
        delivery_comment: data.delivery_comment,
        delivery_cost: Number(data.delivery_cost),
        products: selectedProducts,
      }
      await createPurchase(finalData)
      // Si la venta ya no está en pantalla, no tocar lo que se esté haciendo ahora
      if (currentSale.current !== sale) return

      form.reset()
      navigate("/dashboard")
    } catch {
      // createPurchase ya avisa y vuelve a pedir el historial, que dice si la venta quedó registrada
    } finally {
      submittingSale.current = null
    }
  }
  return (
    <SaleCustomerContext.Provider value={saleCustomer}>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate(-1)}
        className="mb-4"
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        Volver
      </Button>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-slate-700" />
            <CardTitle className="text-xl font-semibold text-slate-800 dark:text-slate-200">
              Nueva Venta {saleCustomer ? saleCustomer.customer_first_name + " " + saleCustomer.customer_last_name : ""}</CardTitle>
          </div>
          <CardDescription>Crear una nueva venta con detalles de cliente y productos</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-y-4   ">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full col-span-2">
            <TabsList className="grid w-full grid-cols-3 mb-4">
              <TabsTrigger value="details">Detalle</TabsTrigger>
              <TabsTrigger disabled={isSelectCustomer} value="products">Productos</TabsTrigger>
              <TabsTrigger disabled={isSelectCustomer} value="summary">Resumen</TabsTrigger>
            </TabsList>
            <Form {...form}>
              <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
                <ScrollArea className="overflow-auto">
                  <TabsContent value="details">
                    <PurchaseFormDetails onSelectCustomer={chooseCustomer} />
                  </TabsContent>
                  <TabsContent value="products">
                    <PurchaseFormProducts />
                  </TabsContent>
                  <TabsContent value="summary">
                    <PurchaseSumary />
                    <Button
                      type="submit"
                      className="w-full mt-4"
                      disabled={
                        !form.formState.isValid
                        || !saleCustomer
                        || selectedProducts.length === 0
                        || isLoading
                      }>
                      {isLoading ? "Cargando..." : "Crear Venta"}
                    </Button>
                  </TabsContent>
                </ScrollArea>
              </form>
            </Form>
          </Tabs>
          {saleCustomer ? (
            <div className="col-span-1 mx-2 border-dashed border-primary/30">
              <ScrollArea className="h-[600px] border p-4 rounded-md">
                {/* Siempre montado, para que se anuncie; fijo, para que se vea con las compras desplazadas */}
                <p
                  role="status"
                  className="sticky top-0 bg-card pb-4 text-sm font-medium text-muted-foreground empty:pb-0"
                >
                  {isHistoryLoading && "Cargando el historial…"}
                  {isHistoryReloading && "Actualizando el historial…"}
                </p>
                <div className="space-y-6">
                  {isHistoryOutdated && (
                    <p className="text-sm font-medium text-destructive">
                      No se pudo actualizar el historial. Recarga la página antes de repetir la venta
                    </p>
                  )}
                  {!history && historyError && (
                    <Alert variant="destructive">
                      <AlertDescription>
                        {historyError.message}
                        <Button type="button" variant="outline" size="sm" onClick={retryHistory}>
                          Reintentar
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}
                  {history?.purchases.map((purchase) => (
                    <Card key={purchase.id_purchase}>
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
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-40 bg-neutral-200/40 m-4 border-dashed border-primary border rounded">
              <h2 className="text-muted-foreground text-xl font-semibold text-center">Busca un cliente por documento o nombre para comenzar una venta</h2>
              {/* <Search className="text-xl text-primary mb-2" /> */}
            </div>
          )}
        </CardContent>
      </Card>
    </SaleCustomerContext.Provider>
  )
}
