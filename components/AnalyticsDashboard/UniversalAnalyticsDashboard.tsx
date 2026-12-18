"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  CreditCard,
  FileText,
  Layers,
  Maximize2,
  Minimize2,
  Package,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import Loader from "@/components/Loader/Loader";
import Portal from "@/components/Portal";
import {
  computeDashboardView,
  fetchUniversalAnalyticsDataset,
  normalizeTextKey,
} from "@/lib/analyticsDashboard";
import {
  INITIAL_VISIBLE_ROWS,
  useAnalyticsDashboardStore,
  type AnalyticsSortKey,
} from "@/store/AnalyticsDashboard";
import { useInitData } from "@/store/InitData";
import { useUser } from "@/store/User";
import type {
  AnalyticsDataset,
  AvailabilityFilter,
  DashboardFilters,
  PaymentStatus,
} from "@/types/analytics";
import DetailDrawer from "./DetailDrawer";
import ExportPrintModal from "./ExportPrintModal";
import styles from "./UniversalAnalyticsDashboard.module.css";

type SortKey = AnalyticsSortKey;

function formatMoney(value: number): string {
  return new Intl.NumberFormat("uk-UA", {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

function formatQty(value: number): string {
  return new Intl.NumberFormat("uk-UA", {
    maximumFractionDigits: 2,
  }).format(value);
}

const ALL_SUPPLEMENTS_FILTERS: DashboardFilters = {
  lineOfBusiness: "ALL",
  availability: "all",
  search: "",
  subgroup: "ALL",
  documentStatus: "ALL",
  paymentStatus: "ALL",
  contractType: "ALL",
  warehouse: "ALL",
  manager: "ALL",
  selectedProduct: null,
};

export default function UniversalAnalyticsDashboard() {
  const initData = useInitData((state) => state.initData);
  const userData = useUser((state) => state.userData);
  const rootRef = useRef<HTMLDivElement>(null);

  const filters = useAnalyticsDashboardStore((state) => state.filters);
  const setFilters = useAnalyticsDashboardStore((state) => state.setFilters);
  const resetStoreFilters = useAnalyticsDashboardStore(
    (state) => state.resetFilters
  );
  const drawerSelection = useAnalyticsDashboardStore(
    (state) => state.drawerSelection
  );
  const setDrawerSelection = useAnalyticsDashboardStore(
    (state) => state.setDrawerSelection
  );
  const sortBy = useAnalyticsDashboardStore((state) => state.sortBy);
  const setSortBy = useAnalyticsDashboardStore((state) => state.setSortBy);
  const visibleLimit = useAnalyticsDashboardStore((state) => state.visibleLimit);
  const setVisibleLimit = useAnalyticsDashboardStore(
    (state) => state.setVisibleLimit
  );
  const savedScrollY = useAnalyticsDashboardStore((state) => state.scrollY);
  const setSavedScrollY = useAnalyticsDashboardStore((state) => state.setScrollY);
  const restoredScrollRef = useRef(false);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [openWarehousePopover, setOpenWarehousePopover] = useState<{
    supplement: string;
    top: number;
    left: number;
  } | null>(null);
  const [copiedWarehouseKey, setCopiedWarehouseKey] = useState<string | null>(null);

  const isAdmin = Boolean(userData?.is_admin);

  const {
    data: dataset,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery<AnalyticsDataset, Error>({
    queryKey: ["universalAnalyticsDataset", initData],
    queryFn: () => fetchUniversalAnalyticsDataset(initData || ""),
    enabled: Boolean(initData) && isAdmin,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
  });

  // Restore scroll position once dataset is ready and save on scroll/unmount
  useEffect(() => {
    if (!dataset || restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    if (savedScrollY > 0) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollY, behavior: "instant" });
      });
    }
  }, [dataset, savedScrollY]);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const handleSaveScroll = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        setSavedScrollY(window.scrollY);
      }, 150);
    };
    window.addEventListener("scroll", handleSaveScroll, { passive: true });
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      setSavedScrollY(window.scrollY);
      window.removeEventListener("scroll", handleSaveScroll);
    };
  }, [setSavedScrollY]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (!openWarehousePopover) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("[data-warehouse-popover-root]")) {
        return;
      }
      setOpenWarehousePopover(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenWarehousePopover(null);
    };
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && typeof target.closest === "function" && target.closest("[data-warehouse-popover-root]")) {
        return;
      }
      setOpenWarehousePopover(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [openWarehousePopover]);

  const handleCopyWarehouse = useCallback((warehouseName: string, keyId: string) => {
    if (!warehouseName) return;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(warehouseName).then(
        () => {
          toast.success(`Склад скопійовано: ${warehouseName}`);
          setCopiedWarehouseKey(keyId);
          setTimeout(() => {
            setCopiedWarehouseKey((prev) => (prev === keyId ? null : prev));
          }, 1500);
        },
        () => {
          toast.error("Не вдалося скопіювати назву складу");
        }
      );
    }
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && rootRef.current) {
        await rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.warn("Fullscreen toggle failed:", err);
    }
  }, []);

  const view = useMemo(() => {
    if (!dataset) return null;
    return computeDashboardView(dataset, filters);
  }, [dataset, filters]);

  const allSupplements = useMemo(() => {
    if (!dataset) return [];
    return computeDashboardView(dataset, ALL_SUPPLEMENTS_FILTERS).supplements;
  }, [dataset]);

  const sortedSupplements = useMemo(() => {
    if (!view) return [];
    const list = [...view.supplements];
    list.sort((a, b) => {
      if (sortBy === "qty") return b.total_qty_needed - a.total_qty_needed;
      if (sortBy === "payment") return b.payment_percent - a.payment_percent;
      if (sortBy === "supplement") {
        return a.contract_supplement.localeCompare(b.contract_supplement, "uk");
      }
      return b.planned_amount - a.planned_amount;
    });
    return list;
  }, [view, sortBy]);

  const visibleSupplements = useMemo(
    () => sortedSupplements.slice(0, visibleLimit),
    [sortedSupplements, visibleLimit]
  );

  const handleSelectLob = useCallback(
    (lob: string) => {
      setVisibleLimit(INITIAL_VISIBLE_ROWS);
      setFilters((prev) => ({
        ...prev,
        lineOfBusiness: lob,
        subgroup: "ALL",
        selectedProduct: null,
      }));
    },
    [setFilters, setVisibleLimit]
  );

  const handleResetFilters = useCallback(() => {
    resetStoreFilters();
  }, [resetStoreFilters]);

  const handleChartProductClick = useCallback(
    (productName: string) => {
      setFilters((prev) => ({
        ...prev,
        selectedProduct:
          prev.selectedProduct &&
          normalizeTextKey(prev.selectedProduct) === normalizeTextKey(productName)
            ? null
            : productName,
      }));
    },
    [setFilters]
  );

  const hasActiveFilters = useMemo(() => {
    return (
      filters.lineOfBusiness !== "ALL" ||
      filters.availability !== "all" ||
      filters.search.trim() !== "" ||
      filters.subgroup !== "ALL" ||
      filters.documentStatus !== "ALL" ||
      filters.paymentStatus !== "ALL" ||
      filters.contractType !== "ALL" ||
      filters.warehouse !== "ALL" ||
      filters.manager !== "ALL" ||
      filters.selectedProduct !== null
    );
  }, [filters]);

  const totalAllSupplementsCount = useMemo(() => {
    if (!view) return 0;
    return view.lobCounters.reduce((sum, item) => sum + item.supplementsCount, 0);
  }, [view]);

  const maxProductNeed = useMemo(() => {
    if (!view || view.products.length === 0) return 1;
    return Math.max(1, ...view.products.map((p) => p.qty_needed));
  }, [view]);

  const maxGroupNeed = useMemo(() => {
    if (!view || view.kpis.volumeBreakdownByGroup.length === 0) return 1;
    return Math.max(1, ...view.kpis.volumeBreakdownByGroup.map((g) => g.qty_needed));
  }, [view]);

  const paymentStatusBreakdown = useMemo(() => {
    if (!view) return [];
    const counts: Record<PaymentStatus, { count: number; planned: number; label: string }> = {
      paid: { count: 0, planned: 0, label: "Оплачено (≥90%)" },
      credit_100: { count: 0, planned: 0, label: "Кредит 100%" },
      partial: { count: 0, planned: 0, label: "Частково оплачено" },
      unpaid: { count: 0, planned: 0, label: "Не оплачено" },
    };
    view.supplements.forEach((s) => {
      counts[s.payment_status].count += 1;
      counts[s.payment_status].planned += s.planned_amount;
    });
    return (Object.entries(counts) as [PaymentStatus, { count: number; planned: number; label: string }][])
      .filter(([, val]) => val.count > 0)
      .map(([status, val]) => ({ status, ...val }));
  }, [view]);

  if (!initData || !userData || (isAdmin && isLoading)) {
    return (
      <div className={styles.dashboardRoot}>
        <Loader />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className={styles.dashboardRoot}>
        <div className={styles.errorBox}>
          <span>Доступ обмежено. Цей розділ доступний лише адміністраторам.</span>
        </div>
      </div>
    );
  }

  if (error || !dataset || !view) {
    return (
      <div className={styles.dashboardRoot}>
        <div className={styles.errorBox}>
          <span>
            Не вдалося завантажити аналітичні дані API:{" "}
            {error?.message || "Невідома помилка"}
          </span>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => refetch()}
          >
            <RefreshCw size={15} /> Повторити
          </button>
        </div>
      </div>
    );
  }

  const fetchedDateFormatted = new Date(dataset.fetchedAt).toLocaleString("uk-UA");
  const breakdownLabel =
    filters.lineOfBusiness === "ALL" ? "за напрямками" : "за підгрупами";

  return (
    <div
      ref={rootRef}
      className={`${styles.dashboardRoot} ${
        isFullscreen ? styles.dashboardRootFullscreen : ""
      }`}
    >
      {/* ─── Top Bar ──────────────────────────────────────────────── */}
      <header className={styles.topBar}>
        <div className={styles.titleGroup}>
          <div className={styles.titleRow}>
            <h1 className={styles.pageTitle}>
              Аналітика заявок, потреб, залишків та оплат
            </h1>
            <span className={styles.liveBadge}>
              API проєкту · {dataset.dataCoverage.orderLinesTotal} позицій
            </span>
          </div>
          <div className={styles.metaRow}>
            <span className={styles.metaItem}>
              <CalendarClock size={14} />
              Дані на: {fetchedDateFormatted}
            </span>
            <span className={styles.metaItem}>
              Доповнень в API: {dataset.dataCoverage.contractsTotal} · Залишки:{" "}
              {dataset.dataCoverage.productsWithStockTotal} номенкл.
            </span>
          </div>
        </div>

        <div className={styles.topActions}>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw size={15} />
            <span>{isFetching ? "Оновлення..." : "Оновити"}</span>
          </button>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={handleToggleFullscreen}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            <span>{isFullscreen ? "Вийти з екрана" : "На весь екран"}</span>
          </button>
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
            onClick={() => setIsExportModalOpen(true)}
          >
            <Printer size={15} />
            <span>Друк / Експорт</span>
          </button>
        </div>
      </header>

      {/* ─── Main Line of Business Filter ─────────────────────────── */}
      <section className={styles.lobBar} aria-label="Вид діяльності">
        <span className={styles.lobLabel}>Вид діяльності:</span>
        <button
          type="button"
          className={`${styles.lobTab} ${
            filters.lineOfBusiness === "ALL" ? styles.lobTabActive : ""
          }`}
          onClick={() => handleSelectLob("ALL")}
        >
          <span>Усі напрямки</span>
          <span className={styles.lobCount}>{totalAllSupplementsCount}</span>
        </button>

        {view.lobCounters.map((lob) => {
          const isActive = filters.lineOfBusiness === lob.name;
          return (
            <button
              key={lob.name}
              type="button"
              className={`${styles.lobTab} ${
                isActive ? styles.lobTabActive : ""
              }`}
              onClick={() => handleSelectLob(lob.name)}
            >
              <span>{lob.name}</span>
              <span className={styles.lobCount}>{lob.supplementsCount}</span>
            </button>
          );
        })}
      </section>

      {/* ─── 5 KPI Cards (xl:grid-cols-5) ─────────────────────────── */}
      <section className={styles.kpiGrid} aria-label="Ключові показники">
        {/* 1. Активні доповнення */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Активні доповнення (заявки)</span>
            <span className={styles.kpiIcon}>
              <FileText size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>
            {view.kpis.activeSupplementsCount}
          </div>
          <div className={styles.kpiSub}>
            Клієнтів: <b>{view.kpis.uniqueClientsCount}</b> · Унік. позицій:{" "}
            <b>{view.kpis.totalPositionsCount}</b>
            <br />
            Зведений план: <b>{formatMoney(view.kpis.totalPlannedAmount)} ₴</b>
          </div>
          {view.kpis.managerBreakdown.length > 0 && (
            <div className={styles.kpiBreakdownList}>
              {view.kpis.managerBreakdown.map((mgr) => (
                <div
                  key={mgr.name}
                  className={styles.kpiBreakdownRow}
                  title={`${mgr.name}: ${mgr.count} доп. · ${formatMoney(mgr.planned_amount)} ₴`}
                >
                  <span className={styles.kpiBreakdownLabel}>{mgr.name}</span>
                  <span className={styles.kpiBreakdownValue}>
                    {mgr.count} доп.
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* 2. Обсяг / потреба */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Обсяг / потреба</span>
            <span className={styles.kpiIcon}>
              <Layers size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>
            {formatQty(view.kpis.totalQtyNeeded)}
          </div>
          <div className={styles.kpiSub}>Розбивка {breakdownLabel} (без 0)</div>
          {view.kpis.volumeBreakdownByGroup.length > 0 && (
            <div className={styles.kpiBreakdownList}>
              {view.kpis.volumeBreakdownByGroup.map((grp) => (
                <div key={grp.name} className={styles.kpiBreakdownRow}>
                  <span className={styles.kpiBreakdownLabel} title={grp.name}>
                    {grp.name}
                  </span>
                  <span className={styles.kpiBreakdownValue}>
                    {formatQty(grp.qty_needed)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* 3. Планова сума */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Планова сума</span>
            <span className={styles.kpiIcon}>
              <CreditCard size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>
            {formatMoney(view.kpis.totalPlannedAmount)} ₴
          </div>
          <div className={styles.kpiSub}>За активними доповненнями вибірки</div>
          {view.kpis.contractTypeBreakdown.length > 0 && (
            <div className={styles.kpiBreakdownList}>
              {view.kpis.contractTypeBreakdown.map((ct) => (
                <div key={ct.name} className={styles.kpiBreakdownRow}>
                  <span className={styles.kpiBreakdownLabel} title={ct.name}>
                    {ct.name} ({ct.count})
                  </span>
                  <span className={styles.kpiBreakdownValue}>
                    {formatMoney(ct.planned_amount)} ₴
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* 4. Фактично оплачено */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Фактично оплачено</span>
            <span className={styles.kpiIcon}>
              <Wallet size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>
            {formatMoney(view.kpis.totalActualPaidAmount)} ₴
          </div>
          <div className={styles.kpiProgressTrack}>
            <div
              className={styles.kpiProgressFill}
              style={{ width: `${view.kpis.paymentPercent}%` }}
            />
          </div>
          <div className={styles.kpiSub}>
            Виконання: <b>{view.kpis.paymentPercent.toFixed(1)}%</b>
            <br />
            Залишок до оплати:{" "}
            <b
              className={
                view.kpis.remainingPaymentAmount > 0
                  ? styles.textWarn
                  : styles.textSuccess
              }
            >
              {formatMoney(view.kpis.remainingPaymentAmount)} ₴
            </b>
            {view.kpis.creditCoveredAmount > 0 && (
              <>
                <br />
                Кредитом: <b>{formatMoney(view.kpis.creditCoveredAmount)} ₴</b> ·
                По передопл.:{" "}
                <b>{formatMoney(view.kpis.prepaymentRemainingAmount)} ₴</b>
              </>
            )}
          </div>
        </article>

        {/* 5. Наявність і дефіцит позицій */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Наявність і дефіцит</span>
            <span className={styles.kpiIcon}>
              <Package size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>
            {view.kpis.totalPositionsCount} поз.
          </div>
          <div className={styles.kpiSub}>
            <span className={styles.textSuccess}>
              В наявності / ін. склади: <b>{view.kpis.availableOrOtherCount}</b>
            </span>{" "}
            <span style={{ opacity: 0.7 }}>
              (наш: {view.kpis.inStockCount} · ін.: {view.kpis.otherWarehousesCount})
            </span>
            <br />
            <span className={styles.textDanger}>
              Дефіцит / немає ніде: <b>{view.kpis.deficitCount}</b>
            </span>
          </div>
          {view.kpis.availabilityBreakdownByGroup.length > 0 && (
            <div className={styles.kpiBreakdownList}>
              {view.kpis.availabilityBreakdownByGroup.map((grp) => (
                <div key={grp.name} className={styles.kpiBreakdownRow}>
                  <span className={styles.kpiBreakdownLabel} title={grp.name}>
                    {grp.name}
                  </span>
                  <span className={styles.kpiBreakdownValue}>
                    <span className={styles.textSuccess}>
                      {grp.in_stock_or_other_count}
                    </span>
                    {" / "}
                    <span className={styles.textDanger}>
                      {grp.deficit_count}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* ─── Filters & Search Bar ─────────────────────────────────── */}
      <section className={styles.filtersPanel} aria-label="Фільтри та пошук">
        <div className={styles.filtersTopRow}>
          <div
            className={styles.availabilityTabs}
            role="group"
            aria-label="Фільтр наявності та дефіциту"
          >
            {(
              [
                { id: "all", label: "Усі позиції" },
                {
                  id: "in_stock_or_other",
                  label: "Є в наявності / на ін. складах",
                },
                { id: "deficit", label: "Немає в наявності / дефіцит" },
              ] as { id: AvailabilityFilter; label: string }[]
            ).map((tab) => {
              const active = filters.availability === tab.id;
              const activeClass =
                active && tab.id === "deficit"
                  ? styles.availBtnActiveWarn
                  : active
                  ? styles.availBtnActive
                  : "";
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`${styles.availBtn} ${activeClass}`}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, availability: tab.id }))
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className={styles.searchBox}>
            <Search size={16} className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Пошук: номенклатура / гібрид, клієнт, ТЕ-..., менеджер..."
              value={filters.search}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, search: e.target.value }))
              }
            />
            {filters.search && (
              <button
                type="button"
                className={styles.searchClear}
                onClick={() => setFilters((prev) => ({ ...prev, search: "" }))}
                aria-label="Очистити пошук"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        <div className={styles.filtersGrid}>
          {view.availableSubgroups.length > 0 && (
            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="filter-subgroup">
                Культура / підгрупа
              </label>
              <select
                id="filter-subgroup"
                className={styles.filterSelect}
                value={filters.subgroup}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, subgroup: e.target.value }))
                }
              >
                <option value="ALL">Усі підгрупи</option>
                {view.availableSubgroups.map((sg) => (
                  <option key={sg} value={sg}>
                    {sg}
                  </option>
                ))}
              </select>
            </div>
          )}

          {view.availableDocumentStatuses.length > 0 && (
            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="filter-doc-status">
                Статус документа
              </label>
              <select
                id="filter-doc-status"
                className={styles.filterSelect}
                value={filters.documentStatus}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    documentStatus: e.target.value,
                  }))
                }
              >
                <option value="ALL">Усі статуси документа</option>
                {view.availableDocumentStatuses.map((ds) => (
                  <option key={ds} value={ds}>
                    {ds}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={styles.filterField}>
            <label className={styles.filterLabel} htmlFor="filter-payment">
              Статус оплат
            </label>
            <select
              id="filter-payment"
              className={styles.filterSelect}
              value={filters.paymentStatus}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  paymentStatus: e.target.value as DashboardFilters["paymentStatus"],
                }))
              }
            >
              <option value="ALL">Усі статуси</option>
              <option value="paid">Оплачено грошима</option>
              <option value="credit_100">Кредит 100%</option>
              <option value="partial">Частково</option>
              <option value="unpaid">Не оплачено</option>
            </select>
          </div>

          <div className={styles.filterField}>
            <label className={styles.filterLabel} htmlFor="filter-contract-type">
              Тип договору
            </label>
            <select
              id="filter-contract-type"
              className={styles.filterSelect}
              value={filters.contractType}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, contractType: e.target.value }))
              }
            >
              <option value="ALL">Усі типи договорів</option>
              {view.availableContractTypes.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.filterField}>
            <label className={styles.filterLabel} htmlFor="filter-warehouse">
              Склад залишків / відвантаження
            </label>
            <select
              id="filter-warehouse"
              className={styles.filterSelect}
              value={filters.warehouse}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, warehouse: e.target.value }))
              }
            >
              <option value="ALL">Усі склади</option>
              {view.availableWarehouses.map((wh) => (
                <option key={wh} value={wh}>
                  {wh}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.filterField}>
            <label className={styles.filterLabel} htmlFor="filter-manager">
              Менеджер
            </label>
            <select
              id="filter-manager"
              className={styles.filterSelect}
              value={filters.manager}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, manager: e.target.value }))
              }
            >
              <option value="ALL">Усі менеджери</option>
              {view.availableManagers.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className={styles.resetBtn}
            onClick={handleResetFilters}
            disabled={!hasActiveFilters}
          >
            <RotateCcw size={14} />
            <span>Скинути фільтри</span>
          </button>
        </div>

        {filters.selectedProduct && (
          <div className={styles.activeChipRow}>
            <button
              type="button"
              className={styles.activeProductChip}
              onClick={() =>
                setFilters((prev) => ({ ...prev, selectedProduct: null }))
              }
            >
              <span>Фільтр за позицією: {filters.selectedProduct}</span>
              <X size={14} />
            </button>
          </div>
        )}
      </section>

      {/* ─── Charts Section ───────────────────────────────────────── */}
      <section className={styles.chartsLayout}>
        {/* Main horizontal bar chart: full product names, internal scroll, click filters only */}
        <div className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <div>
              <h2 className={styles.sectionTitle}>
                <BarChart3 size={18} />
                Потреба та забезпеченість за позиціями ({view.products.length})
              </h2>
              <div className={styles.sectionHint}>
                Клік по рядку фільтрує дашборд (повторний клік скидає)
              </div>
            </div>
            <div className={styles.legendRow}>
              <span className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.dotOur}`} />
                Наш склад
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.dotOther}`} />
                Ін. склади
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.dotDeficit}`} />
                Дефіцит
              </span>
            </div>
          </div>

          {view.products.length === 0 ? (
            <div className={styles.emptyState}>
              Немає позицій, що відповідають обраним фільтрам
            </div>
          ) : (
            <div className={styles.horizontalChartScroll}>
              {view.products.map((prod) => {
                const isSelected =
                  filters.selectedProduct !== null &&
                  normalizeTextKey(filters.selectedProduct) ===
                    normalizeTextKey(prod.product);

                const ourPct = (prod.covered_by_our_stock / maxProductNeed) * 100;
                const otherPct =
                  (prod.covered_by_other_stock / maxProductNeed) * 100;
                const defPct = (prod.deficit_qty / maxProductNeed) * 100;

                return (
                  <button
                    key={prod.product}
                    type="button"
                    className={`${styles.chartBarRow} ${
                      isSelected ? styles.chartBarRowSelected : ""
                    }`}
                    onClick={() => handleChartProductClick(prod.product)}
                  >
                    <div>
                      <div className={styles.chartBarName}>{prod.product}</div>
                      <div className={styles.chartBarSub}>
                        {prod.line_of_business} · {prod.parent_element} ·{" "}
                        {prod.supplements_count} доп.
                      </div>
                    </div>

                    <div className={styles.chartTrack} aria-hidden="true">
                      <div
                        className={styles.segOur}
                        style={{ width: `${ourPct}%` }}
                      />
                      <div
                        className={styles.segOther}
                        style={{ width: `${otherPct}%` }}
                      />
                      <div
                        className={styles.segDeficit}
                        style={{ width: `${defPct}%` }}
                      />
                    </div>

                    <div className={styles.chartMetrics}>
                      <div className={styles.chartMetricsMain}>
                        {formatQty(prod.qty_needed)}
                      </div>
                      <div className={styles.chartMetricsSub}>
                        наш: {formatQty(prod.remain_buh)}
                        {prod.available_other_total > 0
                          ? ` · ін.: ${formatQty(prod.available_other_total)}`
                          : ""}
                        {prod.deficit_qty > 0
                          ? ` · деф.: ${formatQty(prod.deficit_qty)}`
                          : ""}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Side breakdown charts */}
        <div className={styles.sideChartsStack}>
          <div className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                Розбивка {breakdownLabel}
              </h2>
              <span className={styles.sectionHint}>Клік — фільтр</span>
            </div>
            {view.kpis.volumeBreakdownByGroup.length === 0 ? (
              <div className={styles.emptyState}>Немає даних</div>
            ) : (
              <div className={styles.miniBarList}>
                {view.kpis.volumeBreakdownByGroup.map((grp) => {
                  const pct = (grp.qty_needed / maxGroupNeed) * 100;
                  const isActive =
                    filters.lineOfBusiness === "ALL"
                      ? filters.lineOfBusiness === grp.name
                      : filters.subgroup === grp.name;

                  return (
                    <button
                      key={grp.name}
                      type="button"
                      className={`${styles.miniBarItem} ${
                        isActive ? styles.miniBarItemActive : ""
                      }`}
                      onClick={() => {
                        if (filters.lineOfBusiness === "ALL") {
                          handleSelectLob(grp.name);
                        } else {
                          setFilters((prev) => ({
                            ...prev,
                            subgroup:
                              prev.subgroup === grp.name ? "ALL" : grp.name,
                          }));
                        }
                      }}
                    >
                      <div className={styles.miniBarTop}>
                        <span>{grp.name}</span>
                        <span>{formatQty(grp.qty_needed)}</span>
                      </div>
                      <div className={styles.miniBarTrack}>
                        <div
                          className={styles.segOur}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>Статуси оплат</h2>
              <span className={styles.sectionHint}>Клік — фільтр</span>
            </div>
            {paymentStatusBreakdown.length === 0 ? (
              <div className={styles.emptyState}>Немає даних</div>
            ) : (
              <div className={styles.miniBarList}>
                {paymentStatusBreakdown.map((item) => {
                  const isActive = filters.paymentStatus === item.status;
                  const share =
                    view.kpis.activeSupplementsCount > 0
                      ? (item.count / view.kpis.activeSupplementsCount) * 100
                      : 0;
                  const barClass =
                    item.status === "paid"
                      ? styles.segOur
                      : item.status === "credit_100" || item.status === "partial"
                      ? styles.segOther
                      : styles.segDeficit;

                  return (
                    <button
                      key={item.status}
                      type="button"
                      className={`${styles.miniBarItem} ${
                        isActive ? styles.miniBarItemActive : ""
                      }`}
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          paymentStatus:
                            prev.paymentStatus === item.status
                              ? "ALL"
                              : item.status,
                        }))
                      }
                    >
                      <div className={styles.miniBarTop}>
                        <span>
                          {item.label} ({item.count})
                        </span>
                        <span>{formatMoney(item.planned)} ₴</span>
                      </div>
                      <div className={styles.miniBarTrack}>
                        <div
                          className={barClass}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ─── Supplements Registry (One row = One supplement) ─────── */}
      <section className={styles.sectionCard} aria-label="Реєстр доповнень">
        <div className={styles.registryControls}>
          <div>
            <h2 className={styles.sectionTitle}>
              Реєстр доповнень ({sortedSupplements.length})
            </h2>
            <div className={styles.sectionHint}>
              Один рядок = одне доповнення · Натисніть на номер ТЕ-... або
              клієнта, щоб відкрити картку
            </div>
          </div>

          <div className={styles.sortGroup}>
            {(
              [
                { key: "planned", label: "За сумою" },
                { key: "qty", label: "За обсягом" },
                { key: "payment", label: "За % оплати" },
                { key: "supplement", label: "За № ТЕ" },
              ] as { key: SortKey; label: string }[]
            ).map((btn) => (
              <button
                key={btn.key}
                type="button"
                className={`${styles.sortBtn} ${
                  sortBy === btn.key ? styles.sortBtnActive : ""
                }`}
                onClick={() => setSortBy(btn.key)}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {sortedSupplements.length === 0 ? (
          <div className={styles.emptyState}>
            Доповнень за обраними критеріями не знайдено
          </div>
        ) : (
          <>
            <table className={styles.desktopTable}>
              <thead>
                <tr>
                  <th className={styles.colSupp}>Доповнення</th>
                  <th className={styles.colClient}>Клієнт і менеджер</th>
                  <th className={styles.colLob}>Напрямок і склад</th>
                  <th className={styles.colQty}>Потреба та наявність</th>
                  <th className={styles.colFinance}>Договір та оплата</th>
                </tr>
              </thead>
              <tbody>
                {visibleSupplements.map((row) => {
                  const payPillClass =
                    row.payment_status === "paid"
                      ? styles.pillSuccess
                      : row.payment_status === "credit_100"
                      ? styles.pillInfo
                      : row.payment_status === "partial"
                      ? styles.pillWarn
                      : styles.pillDanger;
                  const payLabel =
                    row.payment_status === "paid"
                      ? `Оплачено (${row.payment_percent.toFixed(0)}%)`
                      : row.payment_status === "credit_100"
                      ? "Кредит 100%"
                      : row.payment_status === "partial"
                      ? `Частково (${row.payment_percent.toFixed(0)}%)`
                      : "Не оплачено (0%)";

                  const hasOtherWarehouses = row.other_warehouses_summary.length > 0;

                  const availBadge =
                    row.availability_summary === "in_stock" ? (
                      <span className={`${styles.statusPill} ${styles.pillSuccess}`}>
                        <CheckCircle2 size={11} /> В наявності
                      </span>
                    ) : hasOtherWarehouses ? (
                      <button
                        type="button"
                        data-warehouse-popover-root="true"
                        className={`${styles.statusPill} ${
                          row.availability_summary === "other_warehouses"
                            ? styles.pillInfo
                            : styles.pillWarn
                        } ${styles.pillInteractiveBtn}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (openWarehousePopover?.supplement === row.contract_supplement) {
                            setOpenWarehousePopover(null);
                            return;
                          }
                          const rect = e.currentTarget.getBoundingClientRect();
                          const popoverWidth = Math.min(350, window.innerWidth - 24);
                          const left = Math.max(
                            12,
                            Math.min(rect.left, window.innerWidth - popoverWidth - 12)
                          );
                          const estimatedHeight = Math.min(
                            300,
                            72 + row.other_warehouses_summary.length * 52
                          );
                          const spaceBelow = window.innerHeight - rect.bottom - 12;
                          const top =
                            spaceBelow >= estimatedHeight || rect.top < estimatedHeight
                              ? rect.bottom + 6
                              : Math.max(12, rect.top - estimatedHeight - 6);
                          setOpenWarehousePopover({
                            supplement: row.contract_supplement,
                            top,
                            left,
                          });
                        }}
                        title="Натисніть, щоб побачити склади та скопіювати назву"
                      >
                        <span>
                          {row.availability_summary === "other_warehouses"
                            ? `На ін. складах (${row.other_warehouses_summary.length})`
                            : `Частково дефіцит · ін. (${row.other_warehouses_summary.length})`}
                        </span>
                        <ChevronDown size={11} />
                      </button>
                    ) : row.availability_summary === "partial_deficit" ? (
                      <span className={`${styles.statusPill} ${styles.pillWarn}`}>
                        Частково дефіцит ({row.deficit_positions}/{row.positions_count})
                      </span>
                    ) : (
                      <span className={`${styles.statusPill} ${styles.pillDanger}`}>
                        <AlertTriangle size={11} /> Дефіцит
                      </span>
                    );

                  return (
                    <tr key={row.contract_supplement}>
                      <td>
                        <button
                          type="button"
                          className={styles.clickableLinkBtn}
                          onClick={() =>
                            setDrawerSelection({
                              kind: "supplement",
                              contractSupplement: row.contract_supplement,
                            })
                          }
                        >
                          {row.contract_supplement}
                        </button>
                        <div className={styles.cellSub}>
                          {row.document_status} · Пост.: {row.delivery_status}
                        </div>
                      </td>

                      <td>
                        <button
                          type="button"
                          className={styles.clickableClientBtn}
                          onClick={() =>
                            setDrawerSelection({
                              kind: "client",
                              clientName: row.client,
                              activeLineOfBusiness:
                                (filters.lineOfBusiness !== "ALL"
                                  ? filters.lineOfBusiness
                                  : row.line_of_business) || undefined,
                            })
                          }
                        >
                          {row.client}
                        </button>
                        <div className={styles.cellSub}>{row.manager}</div>
                      </td>

                      <td>
                        <div>{row.line_of_business}</div>
                        <div className={styles.cellSub}>
                          Склад: {row.shipping_warehouse}
                        </div>
                      </td>

                      <td>
                        <div>
                          <b>{formatQty(row.total_qty_needed)}</b>{" "}
                          <span style={{ opacity: 0.7 }}>
                            ({row.positions_count} поз.)
                          </span>
                        </div>
                        <div className={styles.cellSub}>{availBadge}</div>
                        {row.total_qty_moved > 0 && (
                          <div className={styles.movedInfoBlock}>
                            <span className={styles.movedBadge}>
                              Переміщено: {formatQty(row.total_qty_moved)}
                            </span>
                            {row.moved_parties.length > 0 && (
                              <div className={styles.movedPartiesList}>
                                {row.moved_parties.map((p, idx) => (
                                  <span
                                    key={`${row.contract_supplement}-party-${idx}`}
                                    className={styles.movedPartyChip}
                                  >
                                    {p.party}: <b>{formatQty(p.moved_q)}</b>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td>
                        <div className={styles.finRow}>
                          <span>
                            План: <b>{formatMoney(row.planned_amount)} ₴</b>
                          </span>
                          <span className={`${styles.statusPill} ${payPillClass}`}>
                            {payLabel}
                          </span>
                        </div>
                        <div className={styles.finBarTrack}>
                          <div
                            className={styles.finBarFill}
                            style={{ width: `${row.payment_percent}%` }}
                          />
                        </div>
                        <div className={styles.cellSub}>
                          Факт: {formatMoney(row.actual_payment_amount)} ₴ (
                          {row.payment_percent.toFixed(0)}%) · Зал.:{" "}
                          {formatMoney(row.remaining_payment)} ₴
                          <br />
                          <b>{row.contract_terms_label}</b>
                          {!row.is_credit_100 &&
                            row.loan_percentage > 0 &&
                            ` (передопл.: ${formatMoney(row.prepayment_required_amount)} ₴)`}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Mobile Card List */}
            <div className={styles.mobileCardsList}>
              {visibleSupplements.map((row) => (
                <div
                  key={row.contract_supplement}
                  className={styles.mobileSuppCard}
                >
                  <div className={styles.finRow}>
                    <button
                      type="button"
                      className={styles.clickableLinkBtn}
                      onClick={() =>
                        setDrawerSelection({
                          kind: "supplement",
                          contractSupplement: row.contract_supplement,
                        })
                      }
                    >
                      {row.contract_supplement}
                    </button>
                    <span
                      className={`${styles.statusPill} ${
                        row.payment_status === "paid"
                          ? styles.pillSuccess
                          : row.payment_status === "credit_100"
                          ? styles.pillInfo
                          : row.payment_status === "partial"
                          ? styles.pillWarn
                          : styles.pillDanger
                      }`}
                    >
                      {row.payment_status === "paid"
                        ? `Оплачено (${row.payment_percent.toFixed(0)}%)`
                        : row.payment_status === "credit_100"
                        ? "Кредит 100%"
                        : row.payment_status === "partial"
                        ? `Частково (${row.payment_percent.toFixed(0)}%)`
                        : "Не оплачено (0%)"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.clickableClientBtn}
                    onClick={() =>
                      setDrawerSelection({
                        kind: "client",
                        clientName: row.client,
                        activeLineOfBusiness:
                          (filters.lineOfBusiness !== "ALL"
                            ? filters.lineOfBusiness
                            : row.line_of_business) || undefined,
                      })
                    }
                  >
                    {row.client}
                  </button>
                  <div className={styles.cellSub}>
                    {row.line_of_business} · {row.manager} · Склад:{" "}
                    {row.shipping_warehouse}
                  </div>
                  <div className={styles.finRow}>
                    <span>
                      Потреба: <b>{formatQty(row.total_qty_needed)}</b> (
                      {row.positions_count} поз.)
                    </span>
                    <span>
                      План: <b>{formatMoney(row.planned_amount)} ₴</b>
                    </span>
                  </div>
                  {row.total_qty_moved > 0 && (
                    <div className={styles.movedInfoBlock}>
                      <span className={styles.movedBadge}>
                        Переміщено: {formatQty(row.total_qty_moved)}
                      </span>
                      {row.moved_parties.length > 0 && (
                        <div className={styles.movedPartiesList}>
                          {row.moved_parties.map((p, idx) => (
                            <span
                              key={`${row.contract_supplement}-mob-party-${idx}`}
                              className={styles.movedPartyChip}
                            >
                              {p.party}: <b>{formatQty(p.moved_q)}</b>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <div className={styles.cellSub}>
                    Оплачено: {formatMoney(row.actual_payment_amount)} ₴ (
                    {row.payment_percent.toFixed(0)}%) · Залишок:{" "}
                    {formatMoney(row.remaining_payment)} ₴ ·{" "}
                    <b>{row.contract_terms_label}</b>
                  </div>
                </div>
              ))}
            </div>

            {sortedSupplements.length > visibleLimit && (
              <div className={styles.showMoreRow}>
                <button
                  type="button"
                  className={styles.actionBtn}
                  onClick={() => setVisibleLimit(sortedSupplements.length)}
                >
                  Показати всі ({sortedSupplements.length})
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* ─── Detail Drawer (opens ONLY on TE-... or Client click) ── */}
      <DetailDrawer
        selection={drawerSelection}
        onClose={() => setDrawerSelection(null)}
        supplements={view.supplements}
        allSupplements={allSupplements}
        dataset={dataset}
        initData={initData}
      />

      {/* ─── Export / Print / PDF Modal ──────────────────────────── */}
      <ExportPrintModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        view={view}
        dataset={dataset}
        filters={filters}
        fetchedAt={dataset.fetchedAt}
      />

      {/* ─── Portal Warehouse Popover (always on top & opaque) ───── */}
      {openWarehousePopover && (() => {
        const activeRow = view.supplements.find(
          (s) => s.contract_supplement === openWarehousePopover.supplement
        );
        if (!activeRow || activeRow.other_warehouses_summary.length === 0) {
          return null;
        }
        return (
          <Portal>
            <div
              className={styles.warehousePopover}
              data-warehouse-popover-root="true"
              style={{
                top: `${openWarehousePopover.top}px`,
                left: `${openWarehousePopover.left}px`,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.warehousePopoverHeader}>
                <span>Вільні залишки на інших складах</span>
                <span className={styles.warehousePopoverHint}>
                  Клік — копіювати
                </span>
              </div>
              <div className={styles.warehousePopoverList}>
                {activeRow.other_warehouses_summary.map((wh, idx) => {
                  const copyKey = `${activeRow.contract_supplement}::${wh.warehouse}::${idx}`;
                  const isCopied = copiedWarehouseKey === copyKey;
                  return (
                    <button
                      key={copyKey}
                      type="button"
                      className={styles.warehousePopoverItem}
                      onClick={() => handleCopyWarehouse(wh.warehouse, copyKey)}
                      title={`Копіювати: ${wh.warehouse}`}
                    >
                      <div className={styles.warehousePopoverInfo}>
                        <span className={styles.warehousePopoverDiv}>
                          {wh.division}
                        </span>
                        <span className={styles.warehousePopoverName}>
                          {wh.warehouse}
                        </span>
                      </div>
                      <span className={styles.warehousePopoverRight}>
                        <span>{formatQty(wh.available)}</span>
                        {isCopied ? (
                          <Check size={13} className={styles.textSuccess} />
                        ) : (
                          <Copy size={13} style={{ opacity: 0.7 }} />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </Portal>
        );
      })()}
    </div>
  );
}
