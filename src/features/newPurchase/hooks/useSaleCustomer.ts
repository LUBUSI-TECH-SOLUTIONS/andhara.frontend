import { createContext, useContext, useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { seedCustomer, useCustomerByDocument, type Customer, type Visit } from "@/features/customer"

/** Cliente al que se le puede vender: activo y con sede, porque el stock y la venta son de una sede. */
export type SaleCustomer = Customer & { branch: NonNullable<Customer["branch"]> }

const canBuy = (customer: Customer): customer is SaleCustomer => customer.customer_state && !!customer.branch

/** Lo llena PurchasePage. Si cada pestaña consultara, al abrirse vería la venta sin cliente. */
export const SaleCustomerContext = createContext<SaleCustomer | null>(null)

/** Cliente de la venta: el de la URL, solo si ya se consultó y se le puede vender. */
export const useSaleCustomer = (): SaleCustomer | null => useContext(SaleCustomerContext)

/** Consulta al cliente de la URL y avisa si no se le puede vender. Solo para PurchasePage. */
export const useUrlCustomer = () => {
  const { customer_document: urlDocument } = useParams()
  const navigate = useNavigate()

  // Cliente elegido en la búsqueda: evita consultarlo de nuevo al llegar a su URL.
  // Solo vale para el siguiente cambio de URL; después, volver a él exige una respuesta nueva
  const [choice, setChoice] = useState<Visit | null>(null)
  const [lastDocument, setLastDocument] = useState(urlDocument)
  if (lastDocument !== urlDocument) {
    setLastDocument(urlDocument)
    setChoice(null)
  }

  // En este render `choice` aún es el elegido, y la consulta lo guarda como su visita
  const { data: customer, error } = useCustomerByDocument(urlDocument, choice)

  useEffect(() => {
    if (customer === null) {
      toast.error(`No se encontró un cliente con el documento ${urlDocument}`)
    } else if (customer?.customer_state === false) {
      toast.error("El cliente está inactivo y no se le puede registrar una venta")
    } else if (customer && !customer.branch) {
      toast.error("El cliente no tiene sede. Asígnale una en Clientes para registrar la venta")
    }
  }, [customer, urlDocument])

  const loadError = customer === undefined ? error : null
  useEffect(() => {
    if (loadError) toast.error(loadError.message)
  }, [loadError])

  const chooseCustomer = (chosen: Customer) => {
    setChoice(seedCustomer(chosen))
    navigate(`/nueva-compra/${encodeURIComponent(chosen.customer_document)}`, { replace: true })
  }

  const saleCustomer = customer && canBuy(customer) ? customer : null
  return { saleCustomer, chooseCustomer }
}
