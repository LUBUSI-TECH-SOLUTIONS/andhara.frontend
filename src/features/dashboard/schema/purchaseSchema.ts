import { z } from "zod";

// Campos opcionales: vacío equivale a 0
const optionalAmount = (message: string) =>
  z.string().refine((value) => value === "" || Number(value) >= 0, message)

export const purchaseSchema = z.object({
  purchase_duration: z.string().refine(
    (value) => /^\d+$/.test(value) && Number(value) > 0,
    "La duración debe ser un número entero mayor que cero",
  ),
  payment_type: z.string().min(1, "Payment type is required"),
  payment_status: z.string().min(1, "Payment status is required"),
  remaining_balance: optionalAmount("El saldo no puede ser negativo"),
  delivery_type: z.string().min(1, "Delivery type is required"),
  delivery_comment: z.string().optional(),
  delivery_cost: optionalAmount("El costo de entrega no puede ser negativo"),
})

export type PurchaseFormValue = z.infer<typeof purchaseSchema>;