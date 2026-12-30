import { useCustomerStore } from "@/app/stores/customers/customerStore"
import { useEffect } from "react"
import { branchesStatic, typesDocument } from "@/shared/static"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { DialogDescription } from "@/components/ui/dialog"
import { customerEschema, CustomerFormValue } from "@/features/customer/schema/customerSchema"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, Plus, UserPen, UserPlus } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"

export const CustomerDialog = () => {
  const {
    createCustomer,
    updateCustomer,
    isLoading,
    selectedCustomer,
    isNewDialogOpen,
    isEditDialogOpen,
    closeEditDialog,
    closeNewDialog,
    fetchDiagnoses,
    allDiagnoses
  } = useCustomerStore()

  // El cliente elegido en una venta no es un cliente por editar
  const editedCustomer = isEditDialogOpen ? selectedCustomer : null
  const isEditing = !!editedCustomer
  const isOpen = isEditDialogOpen || isNewDialogOpen

  useEffect(() => {
    fetchDiagnoses()
  }, [fetchDiagnoses])

  // Si no llegaron, se piden otra vez al abrir
  const hasDiagnoses = allDiagnoses.length > 0
  useEffect(() => {
    if (isOpen && !hasDiagnoses) fetchDiagnoses()
  }, [isOpen, hasDiagnoses, fetchDiagnoses])

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      if (isEditDialogOpen) {
        closeEditDialog()
      }
      if (isNewDialogOpen) {
        closeNewDialog()
      }
    }
  }

  const form = useForm<CustomerFormValue>({
    resolver: zodResolver(customerEschema),
    mode: "onChange",
    defaultValues: {
      customer_document: "",
      document_type: "CC",
      customer_first_name: "",
      customer_last_name: "",
      customer_diagnosis: [],
      phone_number: "",
      email: "",
      home_address: "",
      customer_state: true,
      id_branch: branchesStatic[0].id_branch,
    }
  })

  const diagnosis = form.watch("customer_diagnosis")

  const addDiagnosis = () => {
    const currentDiagnosis = form.getValues("customer_diagnosis") || []
    form.setValue("customer_diagnosis", [...currentDiagnosis, ""])
  }

  const removeDiagnosis = (index: number) => {
    const currentDiagnosis = form.getValues("customer_diagnosis") || []
    currentDiagnosis.splice(index, 1)
    form.setValue("customer_diagnosis", currentDiagnosis)
  }

  useEffect(() => {
    if (editedCustomer) {
      form.reset({
        customer_document: editedCustomer.customer_document,
        document_type: editedCustomer.document_type,
        customer_first_name: editedCustomer.customer_first_name,
        customer_last_name: editedCustomer.customer_last_name,
        phone_number: editedCustomer.phone_number ?? "",
        email: editedCustomer.email ?? "",
        customer_diagnosis: editedCustomer.customer_diagnosis?.map(d => String(d.id_diagnosis)) ?? [],
        home_address: editedCustomer.home_address ?? "",
        customer_state: editedCustomer.customer_state,
        id_branch:
          typeof editedCustomer.branch ===
            "string"
            ? editedCustomer.branch
            : editedCustomer.branch?.id_branch ?? undefined

      })
    } else {
      form.reset({
        customer_document: "",
        document_type: "",
        customer_first_name: "",
        customer_last_name: "",
        customer_diagnosis: [],
        phone_number: "",
        email: "",
        home_address: "",
        customer_state: true,
        id_branch: ""
      })
    }
  }, [editedCustomer, form, isOpen])

  const onSubmit = async (data: CustomerFormValue) => {
    try {
      if (isEditing && editedCustomer) {
        await updateCustomer({
          customer_document: editedCustomer.customer_document,
          document_type: editedCustomer.document_type,
          customer_first_name: data.customer_first_name,
          customer_last_name: data.customer_last_name,
          phone_number: data.phone_number,
          email: data.email,
          customer_diagnosis: data.customer_diagnosis,
          home_address: data.home_address,
          customer_state: data.customer_state ?? true,
          id_branch: data.id_branch,
        })
      } else {
        await createCustomer({
          customer_document: data.customer_document,
          document_type: data.document_type,
          customer_first_name: data.customer_first_name,
          customer_last_name: data.customer_last_name,
          phone_number: data.phone_number,
          email: data.email,
          customer_diagnosis: data.customer_diagnosis,
          home_address: data.home_address,
          customer_state: data.customer_state ?? true,
          id_branch: data.id_branch,
        })
      }
    } catch {
      // El aviso ya lo muestra el store; el diálogo queda abierto con lo escrito
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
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
                        defaultValue={field.value}
                        value={field.value}
                        disabled={isEditing || isLoading}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full" disabled={isLoading}>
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
                          disabled={isEditing || isLoading}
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
                        <Input {...field} placeholder="Ingrese el nombre" />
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
                        <Input {...field} placeholder="Ingrese el apellido" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="p-4 w-full border rounded-lg col-span-2 bg-neutral-50 space-y-4">
                  {
                    diagnosis.map((_dig, index) => (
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
                                  <SelectTrigger className="w-full" disabled={isLoading}>
                                    <SelectValue placeholder="Seleccione el diagnostico" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {allDiagnoses.map((diagnosis) => (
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
                          disabled={isLoading}
                        >
                          <Plus className="rotate-45 h-4 w-4" />
                        </Button>
                      </div>
                    ))
                  }
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => addDiagnosis()}
                    disabled={isLoading}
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
                        <Input {...field} placeholder="Ingrese el teléfono" />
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
                        <Input {...field} placeholder="Ingrese el correo electrónico" />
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
                        <Input {...field} placeholder="Ingrese la dirección" />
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
                      defaultValue={field.value}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full" disabled={isLoading}>
                          <SelectValue placeholder="Seleccione la sucursal" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {branchesStatic.map((branch) => (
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
                        disabled={isLoading}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={isLoading || !form.formState.isValid}>
                  {isLoading && (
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
