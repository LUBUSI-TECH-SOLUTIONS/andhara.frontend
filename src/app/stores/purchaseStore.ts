import { create } from "zustand";
import { purchaseService } from "@/features/dashboard/service/purchaseService";
import { ProductSelected, PurchaseRequest } from "@/features/dashboard/types/purchaseTypes";
import { refreshCustomers } from "@/features/customer";
import { refreshProducts } from "@/features/products";
import { toast } from "sonner";

interface saleSate {
  activeTab: string;
  selectedProducts: ProductSelected[];
  isLoading: boolean;

  createPurchase: (data: PurchaseRequest) => Promise<void>;

  addOrUpdateProduct: (productId: string, maxStock: number) => void;
  removeUnitFromProduct: (productId: string) => void;
  removeProductCompletely: (productId: string) => void;

  setActiveTab: (activeTab: string) => void;
  resetSale: () => void;
}

export const usePurchaseStore = create<saleSate>((set, get) => ({
  activeTab: "details",
  selectedProducts: [],
  isLoading: false,

  createPurchase: async (data: PurchaseRequest) => {
    if (get().isLoading) return;
    set({ isLoading: true });
    try {
      await purchaseService.createPurchase(data);
      // El carrito puede ser ya el de otra venta. Se compara la referencia:
      // `data.products` debe ser el mismo array del carrito, no una copia
      if (get().selectedProducts === data.products) get().resetSale();
      toast.success("Venta creada correctamente");
    } catch (error: any) {
      toast.error(error.message, { description: "Revisa el historial del cliente antes de repetir la venta" });
      throw error;
    } finally {
      set({ isLoading: false });
      // También si falla: sin respuesta no se sabe si la venta quedó registrada
      refreshProducts();
      refreshCustomers(data.customer_document);
    }
  },

  addOrUpdateProduct: (productId: string, maxStock: number) =>
    set((state) => {
      const existingProduct = state.selectedProducts?.find(p => p.id_product === productId);
      if ((existingProduct?.unit_quantity ?? 0) >= maxStock) return {}
      if (existingProduct) {
        return {
          selectedProducts: state.selectedProducts?.map(p =>
            p.id_product === productId
              ? { ...p, unit_quantity: p.unit_quantity + 1 }
              : p
          )
        }
      } else {
        return {
          selectedProducts: [
            ...state.selectedProducts,
            { id_product: productId, unit_quantity: 1 }
          ]
        }
      }
    }),

  removeUnitFromProduct: (productId: string) =>
    set((state) => {
      const existingProduct = state.selectedProducts?.find(
        p => p.id_product === productId
      )

      if (!existingProduct) return {}

      if (existingProduct.unit_quantity > 1) {
        return {
          selectedProducts: state.selectedProducts?.map(p =>
            p.id_product === productId
              ? { ...p, unit_quantity: p.unit_quantity - 1 }
              : p
          )
        }
      } else {
        return {
          selectedProducts: state.selectedProducts?.filter(
            p => p.id_product !== productId
          )
        }
      }
    }),

  removeProductCompletely: (productId: string) =>
    set((state) => ({
      selectedProducts: state.selectedProducts.filter(
        (product) => product.id_product !== productId
      ),
    })),


  setActiveTab: (activeTab: string) => set({ activeTab }),
  resetSale: () => set({ selectedProducts: [], activeTab: "details" }),
}))
