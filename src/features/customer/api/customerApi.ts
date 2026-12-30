import apiClient from "@/app/apiClient"
import type {
  Customer,
  CustomerPurchase,
  CustomerRequest,
  CustomerUpdate,
  DiagnosisTypes,
} from "@/features/customer/types/customerTypes"

export const customerApi = {
  list: async ({ search, skip, limit, id_branch }: {
    search: string
    skip: number
    limit: number
    id_branch?: string | null
  }): Promise<Customer[]> => {
    const params: Record<string, string | number> = { search, skip, limit }
    if (id_branch) params.id_branch = id_branch
    const response = await apiClient.get<Customer[]>("/v1/customer/customers", { params })
    return response.data
  },

  /** El cliente con ese documento exacto; la búsqueda también devuelve coincidencias parciales. */
  findByDocument: async (document: string): Promise<Customer | null> => {
    const customers = await customerApi.list({ search: document, skip: 0, limit: 100 })
    return customers.find((customer) => customer.customer_document === document) ?? null
  },

  purchases: async (document: string): Promise<CustomerPurchase> => {
    const response = await apiClient.get<CustomerPurchase>("/v1/customer/purchases", { params: { document } })
    return response.data
  },

  create: async (customer: CustomerRequest): Promise<Customer> => {
    const response = await apiClient.post<Customer>("/v1/customer/create-customer", customer)
    return response.data
  },

  update: async (document: string, changes: CustomerUpdate): Promise<Customer> => {
    const response = await apiClient.patch<Customer>(`/v1/customer/update-customer/${encodeURIComponent(document)}`, changes)
    return response.data
  },

  setActive: async (document: string, active: boolean): Promise<Customer> => {
    const response = await apiClient.patch<Customer>(
      `/v1/customer/toggle-customer/${encodeURIComponent(document)}?activate=${active}`,
    )
    return response.data
  },

  diagnoses: async (): Promise<DiagnosisTypes[]> => {
    const response = await apiClient.get<DiagnosisTypes[]>("/v2/diagnoses/list-all")
    return response.data
  },
}
