import { create } from "zustand";
import { persist } from "zustand/middleware";
import { INITIAL_FILTERS } from "@/lib/analyticsDashboard";
import type { DashboardFilters, DrawerSelection } from "@/types/analytics";

export type AnalyticsSortKey = "planned" | "qty" | "payment" | "supplement";

export const INITIAL_VISIBLE_ROWS = 60;

interface AnalyticsDashboardStoreState {
  filters: DashboardFilters;
  sortBy: AnalyticsSortKey;
  visibleLimit: number;
  drawerSelection: DrawerSelection;
  scrollY: number;
  setFilters: (
    updater:
      | DashboardFilters
      | ((prev: DashboardFilters) => DashboardFilters)
  ) => void;
  resetFilters: () => void;
  setSortBy: (sortBy: AnalyticsSortKey) => void;
  setVisibleLimit: (limit: number) => void;
  setDrawerSelection: (selection: DrawerSelection) => void;
  setScrollY: (scrollY: number) => void;
}

export const useAnalyticsDashboardStore = create<AnalyticsDashboardStoreState>()(
  persist(
    (set) => ({
      filters: INITIAL_FILTERS,
      sortBy: "planned",
      visibleLimit: INITIAL_VISIBLE_ROWS,
      drawerSelection: null,
      scrollY: 0,
      setFilters: (updater) =>
        set((state) => ({
          filters:
            typeof updater === "function" ? updater(state.filters) : updater,
        })),
      resetFilters: () =>
        set({
          filters: INITIAL_FILTERS,
          visibleLimit: INITIAL_VISIBLE_ROWS,
        }),
      setSortBy: (sortBy) => set({ sortBy }),
      setVisibleLimit: (visibleLimit) => set({ visibleLimit }),
      setDrawerSelection: (drawerSelection) => set({ drawerSelection }),
      setScrollY: (scrollY) => set({ scrollY }),
    }),
    {
      name: "analytics-dashboard-storage",
      partialize: (state) => ({
        filters: state.filters,
        sortBy: state.sortBy,
        visibleLimit: state.visibleLimit,
        drawerSelection: state.drawerSelection,
        scrollY: state.scrollY,
      }),
    }
  )
);
