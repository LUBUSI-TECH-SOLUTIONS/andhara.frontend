import { QueryClient } from "@tanstack/react-query"

export const queryClient = new QueryClient({
  defaultOptions: {
    // "always": sin red, la petición falla y se avisa. Con el valor por defecto, una
    // operación quedaría en espera y se enviaría sola al volver la conexión
    queries: { retry: false, refetchOnWindowFocus: false, networkMode: "always" },
    mutations: { retry: false, networkMode: "always" },
  },
})
