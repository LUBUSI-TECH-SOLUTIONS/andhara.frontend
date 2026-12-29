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
    const isOutdated = () => filters !== get().filters;

    try {
      const params = { ...filters };
      const response = await reportsService.getGlobalReport(params);
      if (isOutdated()) return;
      set({
        reports: response.data || null,
      })
    } catch (error: any) {
      if (isOutdated()) return;
      console.error("Error fetching reports:", error);
    } finally {
      // Si cambiaron los filtros, la carga la cierra la consulta nueva
      if (!isOutdated()) set({ isLoading: false })
    }
  },
})