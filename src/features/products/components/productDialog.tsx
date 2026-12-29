import { useRef } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
   useCreateProduct,
   useUpdateProduct,
} from "@/features/products/api/queries";
import type { Product } from "@/features/products/types/productTypes";
import {
   toCreatePayload,
   toUpdatePayload,
} from "@/features/products/utils/productPayload";
import { supplierOptions } from "@/features/products/utils/suppliers";
import { BRANCHES } from "@/shared/static";

import { FormDescription } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from "@/components/ui/dialog";
import {
   Form,
   FormControl,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from "@/components/ui/select";
import {
   productsSchema,
   type ProductFormValues,
} from "@/features/products/schema/productSchema";
import { Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";

interface ProductDialogProps {
   /** Producto a editar, tal como estaba al abrir. `null` para crear. */
   product: Product | null;
   open: boolean;
   onClose: () => void;
}

const getDefaultValues = (product: Product | null): ProductFormValues => ({
   id_product: product?.id_product,
   product_name: product?.product_name ?? "",
   product_description: product?.product_description ?? "",
   purchase_price: product?.purchase_price.toString() ?? "0",
   product_discount: product?.product_discount.toString() ?? "0",
   sale_price: product?.sale_price?.toString() ?? "0",
   // Hay productos sin IVA: si no tiene valor se propone 0. El 19 es solo para los nuevos
   vat: product ? (product.vat ?? 0).toString() : "19",
   product_state: product?.product_state ?? true,
   id_supplier: product?.id_supplier ?? supplierOptions[0]?.id ?? "",
   stock: BRANCHES.map(({ id_branch }) => ({
      id_branch,
      quantity:
         product?.stock.find((item) => item.id_branch === id_branch)
            ?.quantity ?? 0,
   })),
});

/** Cada apertura debe ser una instancia nueva (`key`): los valores iniciales se leen al montar. */
export const ProductDialog = ({
   product,
   open,
   onClose,
}: ProductDialogProps) => {
   const createProduct = useCreateProduct();
   const updateProduct = useUpdateProduct();
   const isSaving = createProduct.isPending || updateProduct.isPending;
   // isPending llega con el siguiente render: un doble clic alcanzaría a enviar dos veces
   const submitted = useRef(false);

   const form = useForm<ProductFormValues>({
      resolver: zodResolver(productsSchema),
      defaultValues: getDefaultValues(product),
   });

   const onSubmit = (values: ProductFormValues) => {
      if (submitted.current) return;
      submitted.current = true;

      const callbacks = {
         onSuccess: onClose,
         // Solo tras un fallo se puede volver a enviar
         onError: () => {
            submitted.current = false;
         },
      };

      if (product) {
         updateProduct.mutate(
            {
               id: product.id_product!,
               product: toUpdatePayload(values, product),
            },
            callbacks
         );
      } else {
         createProduct.mutate(toCreatePayload(values), callbacks);
      }
   };

   return (
      <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
         <DialogContent className="sm:max-w-[900px] max-w-[900px]">
            <DialogHeader>
               <DialogTitle>
                  {product ? "Editar Producto" : "Nuevo Producto"}
               </DialogTitle>
               <DialogDescription>
                  {product
                     ? "Actualice los detalles del producto. Haga clic en guardar cuando termine."
                     : "Ingrese los detalles del nuevo producto. Haga clic en guardar cuando termine."}
               </DialogDescription>
            </DialogHeader>
            <Form {...form}>
               <form
                  onSubmit={form.handleSubmit(onSubmit)}
                  className="space-y-4">
                  {product && (
                     <FormField
                        control={form.control}
                        name="id_product"
                        render={({ field }) => (
                           <FormItem>
                              <FormLabel>ID</FormLabel>
                              <FormControl>
                                 <Input
                                    {...field}
                                    disabled
                                    value={product.id_product}
                                 />
                              </FormControl>
                           </FormItem>
                        )}
                     />
                  )}
                  <div className="grid grid-cols-2 gap-2">
                     <FormField
                        control={form.control}
                        name="product_name"
                        render={({ field }) => (
                           <FormItem>
                              <FormLabel>Nombre</FormLabel>
                              <FormControl>
                                 <Input {...field} />
                              </FormControl>
                              <FormMessage />
                           </FormItem>
                        )}
                     />

                     <FormField
                        control={form.control}
                        name="product_description"
                        render={({ field }) => (
                           <FormItem>
                              <FormLabel>Descripción</FormLabel>
                              <FormControl>
                                 <Input {...field} />
                              </FormControl>
                              <FormMessage />
                           </FormItem>
                        )}
                     />

                     <FormField
                        control={form.control}
                        name="id_supplier"
                        render={({ field }) => (
                           <FormItem>
                              <FormLabel>Proveedor</FormLabel>
                              <Select
                                 onValueChange={field.onChange}
                                 defaultValue={field.value}
                                 value={field.value}>
                                 <FormControl>
                                    <SelectTrigger className="w-full">
                                       <SelectValue placeholder="Seleccione un proveedor" />
                                    </SelectTrigger>
                                 </FormControl>
                                 <SelectContent>
                                    {supplierOptions.map((supplier) => (
                                       <SelectItem
                                          key={supplier.id}
                                          value={supplier.id}>
                                          {supplier.supplier_name}
                                       </SelectItem>
                                    ))}
                                 </SelectContent>
                              </Select>
                              <FormMessage />
                           </FormItem>
                        )}
                     />

                     <FormField
                        control={form.control}
                        name="purchase_price"
                        render={({ field }) => (
                           <FormItem>
                              <FormLabel>Precio Compra</FormLabel>
                              <FormControl>
                                 <Input
                                    {...field}
                                    type="number"
                                    step="0.01"
                                    min="0"
                                 />
                              </FormControl>
                              <FormMessage />
                           </FormItem>
                        )}
                     />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                     <FormField
                        control={form.control}
                        name="sale_price"
                        render={({ field }) => (
                           <FormItem>
                              <FormLabel>Precio Venta</FormLabel>
                              <FormControl>
                                 <Input
                                    {...field}
                                    type="number"
                                    step="0.01"
                                    min="0"
                                 />
                              </FormControl>
                              <FormMessage />
                           </FormItem>
                        )}
                     />

                     <FormField
                        control={form.control}
                        name="product_discount"
                        render={({ field }) => (
                           <FormItem>
                              <FormLabel>Descuento (%)</FormLabel>
                              <FormControl>
                                 <Input
                                    {...field}
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                 />
                              </FormControl>
                              <FormMessage />
                           </FormItem>
                        )}
                     />

                     <FormField
                        control={form.control}
                        name="vat"
                        render={({ field }) => (
                           <FormItem>
                              <FormLabel>IVA (%)</FormLabel>
                              <FormControl>
                                 <Input
                                    {...field}
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                 />
                              </FormControl>
                              <FormMessage />
                           </FormItem>
                        )}
                     />
                  </div>
                  <FormField
                     control={form.control}
                     name="product_state"
                     render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                           <div className="space-y-0.5">
                              <FormLabel>Estado del producto</FormLabel>
                              <FormDescription>
                                 {field.value
                                    ? "El producto está activo"
                                    : "El producto está inactivo"}
                              </FormDescription>
                           </div>
                           <FormControl>
                              <Switch
                                 checked={field.value}
                                 onCheckedChange={field.onChange}
                              />
                           </FormControl>
                        </FormItem>
                     )}
                  />

                  <h3 className="font-medium text-sm text-center">
                     Stock por Sucursal
                  </h3>
                  <Separator className="my-4" />
                  <div className="grid grid-cols-3 gap-2">
                     {BRANCHES.map((branch, index) => (
                        <FormField
                           key={branch.id_branch}
                           control={form.control}
                           name={`stock.${index}.quantity`}
                           render={({ field }) => (
                              <FormItem>
                                 <FormLabel>{branch.name}</FormLabel>
                                 <FormControl>
                                    <Input {...field} type="number" min="0" />
                                 </FormControl>
                                 <FormMessage />
                                 <input
                                    type="hidden"
                                    {...form.register(
                                       `stock.${index}.id_branch`
                                    )}
                                    value={branch.id_branch}
                                 />
                              </FormItem>
                           )}
                        />
                     ))}
                  </div>
                  <DialogFooter>
                     <Button type="submit" disabled={isSaving}>
                        {isSaving && (
                           <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        )}
                        Guardar cambios
                     </Button>
                  </DialogFooter>
               </form>
            </Form>
         </DialogContent>
      </Dialog>
   );
}
