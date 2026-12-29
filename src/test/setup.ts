import { transferableAbortController } from "node:util";
import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { toast } from "sonner";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { useAuthStore } from "@/app/stores/authStore";
import { customerManagementStore } from "@/app/stores/customerManagementStore";
import { useCustomerStore } from "@/app/stores/customers/customerStore";
import { useDashboardStore } from "@/app/stores/dashboardStore";
import { incomesStore } from "@/app/stores/dashboard_detail/dashboardDetailStore";
import { useProductStore } from "@/app/stores/productStore";
import { usePurchaseStore } from "@/app/stores/purchaseStore";
import { useRegisterStore } from "@/app/stores/registerStore";
import { resetDb } from "./db";
import { server } from "./server";

// Margen para máquinas lentas, como las del CI
configure({ asyncUtilTimeout: 5000 });

// React Router crea Request de Node, que solo aceptan el AbortSignal de Node y no el de jsdom
const nodeController = transferableAbortController();
vi.stubGlobal("AbortController", nodeController.constructor);
vi.stubGlobal("AbortSignal", nodeController.signal.constructor);

// jsdom no implementa estas funciones, que usan Radix, cmdk y la tabla de ingresos
class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
vi.stubGlobal("ResizeObserver", ObserverStub);
vi.stubGlobal("IntersectionObserver", ObserverStub);
window.matchMedia = (query: string) =>
  ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }) as unknown as MediaQueryList;
Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};

const resetStores = () => {
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  useCustomerStore.setState(useCustomerStore.getInitialState(), true);
  useProductStore.setState(useProductStore.getInitialState(), true);
  usePurchaseStore.setState(usePurchaseStore.getInitialState(), true);
  useRegisterStore.setState(useRegisterStore.getInitialState(), true);
  useDashboardStore.setState(useDashboardStore.getInitialState(), true);
  customerManagementStore.setState(customerManagementStore.getInitialState(), true);
  incomesStore.setState(incomesStore.getInitialState(), true);
};

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

afterEach(() => {
  cleanup();
  toast.dismiss();
  // Radix puede dejar el body sin eventos de puntero, y eso pasaría a la siguiente prueba
  document.body.style.pointerEvents = "";
  server.resetHandlers();
  resetDb();
  localStorage.clear();
  resetStores();
});

afterAll(() => server.close());
