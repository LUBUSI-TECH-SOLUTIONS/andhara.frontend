import { StateCreator } from "zustand";
import { IncomeCoreSlice } from "./incomeCoreSlice";
import { reportsService } from "@/features/dashboardDetail/service/reportsService";

export interface IncomeReportSlice {
  fetchReports: (opts?: { reset?: boolean }) => Promise<void>;
  resetReports: () => void;
}

export const createIncomeReportSlice: StateCreator<
  IncomeReportSlice &
  IncomeCoreSlice
> = (set, get) => ({
  ...get(),
  fetchReports: async () => {
    const { filters, isLoading } = get();
    if (isLoading) return
    set({ isLoading: true })

    try {
      const params = { ...filters };
      const response = await reportsService.getGlobalReport(params);
      if (filters !== get().filters) return;
      set({
        reports: response.data || null,
      })
    } catch (error: any) {
      if (filters !== get().filters) return;
      console.error("Error fetching reports:", error);
    } finally {
      // Si cambiaron los filtros, la carga la cierra la consulta nueva
      if (filters === get().filters) set({ isLoading: false })
    }
  },
})