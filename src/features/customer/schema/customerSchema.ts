import { z } from 'zod';
import { branchesStatic } from '@/shared/static'
import { typesDocument } from '@/shared/static';
import type { Customer } from '@/features/customer/types/customerTypes';

type TextField = 'customer_first_name' | 'customer_last_name' | 'phone_number' | 'email' | 'home_address';

const documentRule = z.string()
  .trim()
  .min(1, 'El documento es requerido')
  .max(20, 'El documento no puede tener más de 20 caracteres')
  .refine((customer_document) => customer_document.length >= 6, {
    message: 'El documento debe tener al menos 6 caracteres',
  });

const documentTypeRule = z.enum(typesDocument.map((type) => type.id) as [string, ...string[]], {
  errorMap: () => ({ message: 'El tipo de documento es requerido' }),
})
  .refine((document_type) => document_type.length >= 2, {
    message: 'El tipo de documento debe tener al menos 2 caracteres',
  });

const textRules: Record<TextField, z.ZodType<string>> = {
  customer_first_name:
    z.string()
      .min(1, 'El nombre es requerido')
      .max(100, 'El nombre no puede tener más de 100 caracteres')
      .refine((customer_first_name) => customer_first_name.length >= 2, {
        message: 'El nombre debe tener al menos 2 caracteres',
      }),
  customer_last_name:
    z.string()
      .min(1, 'El apellido es requerido')
      .max(100, 'El apellido no puede tener más de 100 caracteres')
      .refine((customer_last_name) => customer_last_name.length >= 2, {
        message: 'El apellido debe tener al menos 2 caracteres',
      }),
  phone_number:
    z.string()
      .min(1, 'El teléfono es requerido')
      .regex(/^\d{10}$/, 'El teléfono debe tener 10 dígitos'),
  email:
    z.string()
      .min(1, 'El correo es requerido')
      .max(50, 'El correo no puede tener más de 50 caracteres')
      .email({ message: 'El correo debe tener un formato válido' })
      .refine((email) => email.includes('@'), {
        message: 'El correo debe incluir un @',
      }),
  home_address:
    z.string()
      .min(1, 'La dirección es requerida')
      .max(50, 'La dirección no puede tener más de 50 caracteres')
      .refine((home_address) => home_address.length >= 6, {
        message: 'La dirección debe tener al menos 6 caracteres',
      }),
};

const branchRule = z.enum(branchesStatic.map((branch) => branch.id_branch) as [string, ...string[]], {
  errorMap: () => ({ message: 'La sucursal es requerida' }),
})
  .refine((id_branch) => id_branch.length >= 2, {
    message: 'La sucursal debe tener al menos 2 caracteres',
  });

/**
 * `original` es el cliente que llenó el formulario; `null` para crear.
 * Al editar, lo que no cambió siempre se acepta: un dato antiguo o pendiente no debe impedir
 * corregir otro. "Sin cambios" significa lo mismo que en `toUpdatePayload`.
 */
export const customerSchema = (original: Customer | null) => {
  const text = (field: TextField) =>
    z.string().trim().superRefine((value, ctx) => {
      if (original && value === (original[field] ?? '').trim()) return;
      textRules[field].safeParse(value).error?.issues.forEach((issue) => ctx.addIssue(issue));
    });

  const diagnoses = z.array(z.string().min(1, { message: 'Debe seleccionar un diagnóstico' }));
  const hadNoDiagnoses = !!original && !original.customer_diagnosis?.length;

  return z.object({
    // Al editar no se pueden cambiar
    customer_document: original ? z.string() : documentRule,
    document_type: original ? z.string() : documentTypeRule,
    customer_first_name: text('customer_first_name'),
    customer_last_name: text('customer_last_name'),
    phone_number: text('phone_number'),
    email: text('email'),
    customer_diagnosis: hadNoDiagnoses
      ? diagnoses
      : diagnoses.min(1, { message: 'Al menos un diagnóstico es requerido' }),
    home_address: text('home_address'),
    customer_state: z.boolean().default(true).optional(),
    // Si no tenía sede, hay que elegirla
    id_branch: z.string().superRefine((value, ctx) => {
      if (value && value === original?.branch?.id_branch) return;
      branchRule.safeParse(value).error?.issues.forEach((issue) => ctx.addIssue(issue));
    }),
  });
};

export type CustomerFormValue = z.infer<ReturnType<typeof customerSchema>>;
