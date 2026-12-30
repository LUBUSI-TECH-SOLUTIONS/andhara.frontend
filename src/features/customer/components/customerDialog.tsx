import { useEffect, useMemo, useRef } from "react"
import { branchesStatic, typesDocument } from "@/shared/static"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useCreateCustomer, useDiagnoses, useUpdateCustomer } from "@/features/customer/api/queries"
import { customerSchema, type CustomerFormValue } from "@/features/customer/schema/customerSchema"
import type { Customer, DiagnosisTypes } from "@/features/customer/types/customerTypes"
import { toCreatePayload, toUpdatePayload } from "@/features/customer/utils/customerPayload"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, Plus, UserPen, UserPlus } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"

interface CustomerDialogProps {
  /** Cliente a editar, tal como estaba al abrir. `null` para crear. */
  customer: Customer | null
  open: boolean
  onClose: () => void
}

const getDefaultValues = (customer: Customer | null): CustomerFormValue => ({
  customer_document: customer?.customer_document ?? "",
  document_type: customer?.document_type ?? "",
  customer_first_name: customer?.customer_first_name ?? "",
  customer_last_name: customer?.customer_last_name ?? "",
  customer_diagnosis: customer?.customer_diagnosis?.map((d) => d.id_diagnosis) ?? [],
  phone_number: customer?.phone_number ?? "",
  email: customer?.email ?? "",
  home_address: customer?.home_address ?? "",
  customer_state: customer?.customer_state ?? true,
  id_branch: customer?.branch?.id_branch ?? "",
})

/** La lista general más los que el cliente ya tiene, que pueden no venir en ella. */
const getDiagnosisOptions = (general: DiagnosisTypes[], customer: Customer | null): DiagnosisTypes[] => {
  const options = new Map(general.map((d) => [d.id_diagnosis, d]))
  for (const own of customer?.customer_diagnosis ?? []) {
    if (!options.has(own.id_diagnosis)) options.set(own.id_diagnosis, own)
  }
  return [...options.values()]
}

/** Las sedes de siempre más la que el cliente ya tiene, que puede no estar entre ellas. */
const getBranchOptions = (customer: Customer | null) => {
  const own = customer?.branch
  return !own || branchesStatic.some((b) => b.id_branch === own.id_branch) ? branchesStatic : [...branchesStatic, own]
}

/** Cada apertura debe ser una instancia nueva (`key`): los valores iniciales se leen al montar. */
export const CustomerDialog = ({ customer, open, onClose }: CustomerDialogProps) => {
  const isEditing = !!customer
  const createCustomer = useCreateCustomer()
  const updateCustomer = useUpdateCustomer()
  const isSaving = createCustomer.isPending || updateCustomer.isPending
  // isPending llega con el siguiente render: un doble clic alcanzaría a enviar dos veces
  const submitted = useRef(false)

  const diagnoses = useDiagnoses(open)
  const diagnosisOptions = getDiagnosisOptions(diagnoses.data ?? [], customer)

  const resolver = useMemo(() => zodResolver(customerSchema(customer)), [customer])
  const form = useForm<CustomerFormValue>({
    resolver,
    mode: "onChange",
    defaultValues: getDefaultValues(customer),
  })

  // Sin sede no se puede guardar: se dice al abrir, antes de que la persona cambie algo
  const lacksBranch = isEditing && !customer.branch
  const { trigger } = form
  useEffect(() => {
    if (open && lacksBranch) void trigger("id_branch")
  }, [open, lacksBranch, trigger])

  const selectedDiagnoses = form.watch("customer_diagnosis")

  const addDiagnosis = () => {
    form.setValue("customer_diagnosis", [...form.getValues("customer_diagnosis"), ""])
  }

  const removeDiagnosis = (index: number) => {
    form.setValue(
      "customer_diagnosis",
      form.getValues("customer_diagnosis").filter((_, i) => i !== index),
    )
    // Sin validar, quitar uno sin elegir dejaría "Guardar cambios" deshabilitado.
    // `shouldValidate` no sirve: con la lista vacía no valida nada
    void form.trigger("customer_diagnosis")
  }

  const onSubmit = (values: CustomerFormValue) => {
    if (submitted.current) return
    submitted.current = true

    const callbacks = {
      onSuccess: onClose,
      // Solo tras un fallo se puede volver a enviar
      onError: () => {
        submitted.current = false
      },
    }

    if (!customer) {
      createCustomer.mutate(toCreatePayload(values), callbacks)
      return
    }
    const changes = toUpdatePayload(values, customer)
    if (Object.keys(changes).length === 0) {
      onClose()
      return
    }
    updateCustomer.mutate({ document: customer.customer_document, changes }, callbacks)
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-[900px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isEditing
              ? <UserPen className="w-6 h-6 text-primary" />
              : <UserPlus className="w-6 h-6 text-primary" />}
            {isEditing ? "Editar Cliente" : "Crear Cliente"}
          </DialogTitle>
          <DialogDescription>
            {isEditing ? "Modifique los detalles del cliente." : "Ingrese los detalles del nuevo cliente."}
          </DialogDescription>
          <Separator className="my-2" />
        </DialogHeader>
        <ScrollArea className="h-[300px] w-full rounded-md border p-4">
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="space-y-4"
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="document_type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo de documento</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={isEditing || isSaving}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full" disabled={isSaving}>
                            <SelectValue placeholder="Seleccione el tipo de documento" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {typesDocument.map((branch) => (
                            <SelectItem key={branch.id} value={branch.id}>
                              {branch.name}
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
                  name="customer_document"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Documento</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          disabled={isEditing || isSaving}
                          placeholder="Ingrese el documento"
                          value={field.value}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="customer_first_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nombre</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={isSaving} placeholder="Ingrese el nombre" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="customer_last_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Apellido</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={isSaving} placeholder="Ingrese el apellido" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="p-4 w-full border rounded-lg col-span-2 bg-neutral-50 space-y-4">
                  {
                    selectedDiagnoses.map((_, index) => (
                      <div key={index} className="mt-2 flex items-end gap-2">
                        <FormField
                          control={form.control}
                          name={`customer_diagnosis.${index}`}
                          render={({ field }) => (
                            <FormItem className="flex-1">
                              <FormLabel>Diagnostico {index + 1}</FormLabel>
                              <Select
                                onValueChange={field.onChange}
                                value={field.value}
                              >
                                <FormControl>
                                  <SelectTrigger className="w-full" disabled={isSaving}>
                                    <SelectValue placeholder="Seleccione el diagnostico" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {diagnosisOptions.map((diagnosis) => (
                                    <SelectItem key={diagnosis.id_diagnosis} value={diagnosis.id_diagnosis}>
                                      {diagnosis.diagnosis_name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <Button
                          type="button"
                          aria-label="Quitar diagnóstico"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeDiagnosis(index)}
                          disabled={isSaving}
                        >
                          <Plus className="rotate-45 h-4 w-4" />
                        </Button>
                      </div>
                    ))
                  }
                  {diagnoses.error && (
                    <Alert variant="destructive">
                      <AlertDescription>
                        {diagnoses.error.message}
                        <Button type="button" variant="outline" size="sm" onClick={() => void diagnoses.refetch()}>
                          Reintentar
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={addDiagnosis}
                    disabled={isSaving}
                    type="button"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Agregar Diagnóstico
                  </Button>
                  {form.formState.errors.customer_diagnosis && (
                    <p className="text-sm font-medium text-destructive">
                      {form.formState.errors.customer_diagnosis.message}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="phone_number"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Teléfono</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={isSaving} placeholder="Ingrese el teléfono" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Correo electrónico</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={isSaving} placeholder="Ingrese el correo electrónico" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="home_address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Dirección</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={isSaving} placeholder="Ingrese la dirección" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="id_branch"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>Sucursal</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full" disabled={isSaving}>
                          <SelectValue placeholder="Seleccione la sucursal" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {getBranchOptions(customer).map((branch) => (
                          <SelectItem key={branch.id_branch} value={branch.id_branch}>
                            {branch.branch_name}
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
                name="customer_state"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                    <div className="space-y-0.5">
                      <FormLabel>Estado</FormLabel>
                      <FormDescription>
                        {field.value
                          ? "El cliente está activo"
                          : "El cliente está inactivo"}
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={isSaving}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={isSaving || !form.formState.isValid}>
                  {isSaving && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Guardar cambios
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
