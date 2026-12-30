import type { CustomerFormValue } from "@/features/customer/schema/customerSchema"
import type { Customer, CustomerRequest, CustomerUpdate } from "@/features/customer/types/customerTypes"

export const toCreatePayload = (values: CustomerFormValue): CustomerRequest => ({
  customer_document: values.customer_document.trim(),
  document_type: values.document_type,
  customer_first_name: values.customer_first_name.trim(),
  customer_last_name: values.customer_last_name.trim(),
  phone_number: values.phone_number.trim(),
  email: values.email.trim(),
  home_address: values.home_address.trim(),
  customer_diagnosis: values.customer_diagnosis,
  customer_state: values.customer_state ?? true,
  id_branch: values.id_branch,
})

const REQUIRED_TEXTS = ["customer_first_name", "customer_last_name"] as const
const OPTIONAL_TEXTS = ["phone_number", "email", "home_address"] as const

const sameItems = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())

/**
 * `original` es el cliente que llenó el formulario. Solo se envía lo que cambió la persona:
 * reenviar lo demás desharía cambios hechos entretanto. `{}` si nada cambió.
 */
export const toUpdatePayload = (values: CustomerFormValue, original: Customer): CustomerUpdate => {
  const changes: CustomerUpdate = {}
  for (const field of REQUIRED_TEXTS) {
    const text = values[field].trim()
    if (text !== original[field].trim()) changes[field] = text
  }
  for (const field of OPTIONAL_TEXTS) {
    const text = values[field].trim()
    // Un dato que ya existía no se puede borrar desde el formulario
    if (text && text !== original[field]?.trim()) changes[field] = text
  }
  // La lista enviada reemplaza a la anterior: va completa
  const diagnoses = original.customer_diagnosis?.map((d) => d.id_diagnosis) ?? []
  if (!sameItems(values.customer_diagnosis, diagnoses)) changes.customer_diagnosis = values.customer_diagnosis
  if (values.customer_state !== undefined && values.customer_state !== original.customer_state) {
    changes.customer_state = values.customer_state
  }
  // Un cliente puede llegar sin sede
  if (values.id_branch !== original.branch?.id_branch) changes.id_branch = values.id_branch
  return changes
}
