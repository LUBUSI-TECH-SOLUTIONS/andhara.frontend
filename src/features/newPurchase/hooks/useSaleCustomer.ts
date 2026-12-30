import { createContext, useContext, useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { seedCustomer, useCustomerByDocument, type Customer, type Visit } from "@/features/customer"

/** Lo llena PurchasePage. Si cada pestaña consultara, al abrirse vería la venta sin cliente. */
export const SaleCustomerContext = createContext<Customer | null>(null)

/** Cliente de la venta: el de la URL, solo si ya se consultó y está activo. */
export const useSaleCustomer = (): Customer | null => useContext(SaleCustomerContext)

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

  const saleCustomer = customer?.customer_state === true ? customer : null
  return { saleCustomer, chooseCustomer }
}
