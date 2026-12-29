import { useQuery } from "@tanstack/react-query"
import { productApi } from "@/features/products/api/productApi"

export const productKeys = { all: ["products"] as const }

export const useProducts = () => useQuery({ queryKey: productKeys.all, queryFn: productApi.list })
