"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Layers,
  Maximize2,
  Minimize2,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import Loader from "@/components/Loader/Loader";
import {
  computeDashboardView,
  fetchUniversalAnalyticsDataset,
  INITIAL_FILTERS,
  normalizeTextKey,
} from "@/lib/analyticsDashboard";
import { useInitData } from "@/store/InitData";
import { useUser } from "@/store/User";
import type {
  AnalyticsDataset,
  AvailabilityFilter,
  DashboardFilters,
  DrawerSelection,
  PaymentStatus,
} from "@/types/analytics";
import DetailDrawer from "./DetailDrawer";
import { downloadStandaloneHtml } from "./htmlExport";
import styles from "./UniversalAnalyticsDashboard.module.css";

type SortKey = "planned" | "qty" | "payment" | "supplement";

const INITIAL_VISIBLE_ROWS = 60;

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

export default function UniversalAnalyticsDashboard() {
  const initData = useInitData((state) => state.initData);
  const userData = useUser((state) => state.userData);
  const rootRef = useRef<HTMLDivElement>(null);

  const [filters, setFilters] = useState<DashboardFilters>(INITIAL_FILTERS);
  const [drawerSelection, setDrawerSelection] = useState<DrawerSelection>(null);
  const [sortBy, setSortBy] = useState<SortKey>("planned");
  const [visibleLimit, setVisibleLimit] = useState<number>(INITIAL_VISIBLE_ROWS);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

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
    staleTime: 1000 * 60 * 3,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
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

  const handleSelectLob = useCallback((lob: string) => {
    setVisibleLimit(INITIAL_VISIBLE_ROWS);
    setFilters((prev) => ({
      ...prev,
      lineOfBusiness: lob,
      subgroup: "ALL",
      selectedProduct: null,
    }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setVisibleLimit(INITIAL_VISIBLE_ROWS);
    setFilters(INITIAL_FILTERS);
  }, []);

  const handleChartProductClick = useCallback((productName: string) => {
    setFilters((prev) => ({
      ...prev,
      selectedProduct:
        prev.selectedProduct &&
        normalizeTextKey(prev.selectedProduct) === normalizeTextKey(productName)
          ? null
          : productName,
    }));
  }, []);

  const hasActiveFilters = useMemo(() => {
    return (
      filters.lineOfBusiness !== "ALL" ||
      filters.availability !== "all" ||
      filters.search.trim() !== "" ||
      filters.subgroup !== "ALL" ||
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
      paid: { count: 0, planned: 0, label: "Оплачено / Кредит 100%" },
      partial: { count: 0, planned: 0, label: "Частично оплачено" },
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
            Не удалось загрузить аналитические данные API:{" "}
            {error?.message || "Неизвестная ошибка"}
          </span>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => refetch()}
          >
            <RefreshCw size={15} /> Повторить
          </button>
        </div>
      </div>
    );
  }

  const fetchedDateFormatted = new Date(dataset.fetchedAt).toLocaleString("uk-UA");
  const breakdownLabel =
    filters.lineOfBusiness === "ALL" ? "по направлениям" : "по подгруппам";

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
              Аналитика заявок, потребностей, остатков и оплат
            </h1>
            <span className={styles.liveBadge}>
              API проекта · {dataset.dataCoverage.orderLinesTotal} позиций
            </span>
          </div>
          <div className={styles.metaRow}>
            <span className={styles.metaItem}>
              <CalendarClock size={14} />
              Данные на: {fetchedDateFormatted}
            </span>
            <span className={styles.metaItem}>
              Дополнений в API: {dataset.dataCoverage.contractsTotal} · Остатки:{" "}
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
            <span>{isFetching ? "Обновление..." : "Обновить"}</span>
          </button>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={handleToggleFullscreen}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            <span>{isFullscreen ? "Выйти из экрана" : "На весь экран"}</span>
          </button>
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
            onClick={() =>
              downloadStandaloneHtml(view, filters, dataset.fetchedAt)
            }
          >
            <Download size={15} />
            <span>Скачать HTML</span>
          </button>
        </div>
      </header>

      {/* ─── Main Line of Business Filter ─────────────────────────── */}
      <section className={styles.lobBar} aria-label="Вид деятельности">
        <span className={styles.lobLabel}>Вид деятельности:</span>
        <button
          type="button"
          className={`${styles.lobTab} ${
            filters.lineOfBusiness === "ALL" ? styles.lobTabActive : ""
          }`}
          onClick={() => handleSelectLob("ALL")}
        >
          <span>Все направления</span>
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
      <section className={styles.kpiGrid} aria-label="Ключевые показатели">
        {/* 1. Активные дополнения */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Активные дополнения (ТЕ-...)</span>
            <span className={styles.kpiIcon}>
              <FileText size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>
            {view.kpis.activeSupplementsCount}
          </div>
          <div className={styles.kpiSub}>
            Клиентов: <b>{view.kpis.uniqueClientsCount}</b> · Уник. позиций:{" "}
            <b>{view.kpis.totalPositionsCount}</b>
            <br />
            Сводный план: <b>{formatMoney(view.kpis.totalPlannedAmount)} ₴</b>
          </div>
        </article>

        {/* 2. Объём / потребность */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Объём / потребность</span>
            <span className={styles.kpiIcon}>
              <Layers size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>
            {formatQty(view.kpis.totalQtyNeeded)}
          </div>
          <div className={styles.kpiSub}>Разбивка {breakdownLabel} (без 0)</div>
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

        {/* 3. Плановая сумма */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Плановая сумма</span>
            <span className={styles.kpiIcon}>
              <CreditCard size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>
            {formatMoney(view.kpis.totalPlannedAmount)} ₴
          </div>
          <div className={styles.kpiSub}>По активным дополнениям выборки</div>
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

        {/* 4. Фактически оплачено */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Фактически оплачено</span>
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
            Выполнение: <b>{view.kpis.paymentPercent.toFixed(1)}%</b>
            <br />
            Остаток к оплате:{" "}
            <b
              className={
                view.kpis.remainingPaymentAmount > 0
                  ? styles.textWarn
                  : styles.textSuccess
              }
            >
              {formatMoney(view.kpis.remainingPaymentAmount)} ₴
            </b>
          </div>
        </article>

        {/* 5. Наличие и дефицит позиций */}
        <article className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiTitle}>Наличие и дефицит</span>
            <span className={styles.kpiIcon}>
              <Package size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>
            {view.kpis.totalPositionsCount} поз.
          </div>
          <div className={styles.kpiSub}>
            <span className={styles.textSuccess}>
              В наличии / др. склады: <b>{view.kpis.availableOrOtherCount}</b>
            </span>{" "}
            <span style={{ opacity: 0.7 }}>
              (наш: {view.kpis.inStockCount} · др.: {view.kpis.otherWarehousesCount})
            </span>
            <br />
            <span className={styles.textDanger}>
              Дефицит / нет нигде: <b>{view.kpis.deficitCount}</b>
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
      <section className={styles.filtersPanel} aria-label="Фильтры и поиск">
        <div className={styles.filtersTopRow}>
          <div
            className={styles.availabilityTabs}
            role="group"
            aria-label="Фильтр наличия и дефицита"
          >
            {(
              [
                { id: "all", label: "Все позиции" },
                {
                  id: "in_stock_or_other",
                  label: "Есть в наличии / на др. складах",
                },
                { id: "deficit", label: "Нет в наличии / дефицит" },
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
              placeholder="Поиск: номенклатура / гибрид, клиент, ТЕ-..., менеджер..."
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
                aria-label="Очистить поиск"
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
                Культура / подгруппа
              </label>
              <select
                id="filter-subgroup"
                className={styles.filterSelect}
                value={filters.subgroup}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, subgroup: e.target.value }))
                }
              >
                <option value="ALL">Все подгруппы</option>
                {view.availableSubgroups.map((sg) => (
                  <option key={sg} value={sg}>
                    {sg}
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
              <option value="ALL">Все статусы</option>
              <option value="paid">Оплачено / Кредит 100%</option>
              <option value="partial">Частично</option>
              <option value="unpaid">Не оплачено</option>
            </select>
          </div>

          <div className={styles.filterField}>
            <label className={styles.filterLabel} htmlFor="filter-contract-type">
              Тип договора
            </label>
            <select
              id="filter-contract-type"
              className={styles.filterSelect}
              value={filters.contractType}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, contractType: e.target.value }))
              }
            >
              <option value="ALL">Все типы договоров</option>
              {view.availableContractTypes.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.filterField}>
            <label className={styles.filterLabel} htmlFor="filter-warehouse">
              Склад остатков / отгрузки
            </label>
            <select
              id="filter-warehouse"
              className={styles.filterSelect}
              value={filters.warehouse}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, warehouse: e.target.value }))
              }
            >
              <option value="ALL">Все склады</option>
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
              <option value="ALL">Все менеджеры</option>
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
            <span>Сбросить фильтры</span>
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
              <span>Фильтр по позиции: {filters.selectedProduct}</span>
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
                Потребность и обеспеченность по позициям ({view.products.length})
              </h2>
              <div className={styles.sectionHint}>
                Клик по строке фильтрует дашборд (повторный клик сбрасывает)
              </div>
            </div>
            <div className={styles.legendRow}>
              <span className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.dotOur}`} />
                Наш склад
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.dotOther}`} />
                Др. склады
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.dotDeficit}`} />
                Дефицит
              </span>
            </div>
          </div>

          {view.products.length === 0 ? (
            <div className={styles.emptyState}>
              Нет позиций, соответствующих выбранным фильтрам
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
                          ? ` · др.: ${formatQty(prod.available_other_total)}`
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
                Разбивка {breakdownLabel}
              </h2>
              <span className={styles.sectionHint}>Клик — фильтр</span>
            </div>
            {view.kpis.volumeBreakdownByGroup.length === 0 ? (
              <div className={styles.emptyState}>Нет данных</div>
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
              <h2 className={styles.sectionTitle}>Статусы оплат</h2>
              <span className={styles.sectionHint}>Клик — фильтр</span>
            </div>
            {paymentStatusBreakdown.length === 0 ? (
              <div className={styles.emptyState}>Нет данных</div>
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
                      : item.status === "partial"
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
      <section className={styles.sectionCard} aria-label="Реестр дополнений">
        <div className={styles.registryControls}>
          <div>
            <h2 className={styles.sectionTitle}>
              Реестр дополнений ({sortedSupplements.length})
            </h2>
            <div className={styles.sectionHint}>
              Одна строка = одно дополнение · Нажмите на номер ТЕ-... или
              клиента, чтобы открыть карточку
            </div>
          </div>

          <div className={styles.sortGroup}>
            {(
              [
                { key: "planned", label: "По сумме" },
                { key: "qty", label: "По объёму" },
                { key: "payment", label: "По % оплаты" },
                { key: "supplement", label: "По № ТЕ" },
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
            Дополнений по выбранным критериям не найдено
          </div>
        ) : (
          <>
            <table className={styles.desktopTable}>
              <thead>
                <tr>
                  <th className={styles.colSupp}>Дополнение</th>
                  <th className={styles.colClient}>Клиент и менеджер</th>
                  <th className={styles.colLob}>Направление и склад</th>
                  <th className={styles.colQty}>Потребность и наличие</th>
                  <th className={styles.colFinance}>Договор и оплата</th>
                </tr>
              </thead>
              <tbody>
                {visibleSupplements.map((row) => {
                  const payPillClass =
                    row.payment_status === "paid"
                      ? styles.pillSuccess
                      : row.payment_status === "partial"
                      ? styles.pillWarn
                      : styles.pillDanger;
                  const payLabel =
                    row.payment_status === "paid"
                      ? "Оплачено"
                      : row.payment_status === "partial"
                      ? "Частично"
                      : "Не оплачено";

                  const availBadge =
                    row.availability_summary === "in_stock" ? (
                      <span className={`${styles.statusPill} ${styles.pillSuccess}`}>
                        <CheckCircle2 size={11} /> В наличии
                      </span>
                    ) : row.availability_summary === "other_warehouses" ? (
                      <span className={`${styles.statusPill} ${styles.pillInfo}`}>
                        На др. складах
                      </span>
                    ) : row.availability_summary === "partial_deficit" ? (
                      <span className={`${styles.statusPill} ${styles.pillWarn}`}>
                        Частично дефицит ({row.deficit_positions}/{row.positions_count})
                      </span>
                    ) : (
                      <span className={`${styles.statusPill} ${styles.pillDanger}`}>
                        <AlertTriangle size={11} /> Дефицит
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
                          {row.payment_percent.toFixed(0)}%) · Ост.:{" "}
                          {formatMoney(row.remaining_payment)} ₴ ·{" "}
                          {row.contract_type}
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
                          : row.payment_status === "partial"
                          ? styles.pillWarn
                          : styles.pillDanger
                      }`}
                    >
                      {row.payment_status === "paid"
                        ? "Оплачено"
                        : row.payment_status === "partial"
                        ? "Частично"
                        : "Не оплачено"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.clickableClientBtn}
                    onClick={() =>
                      setDrawerSelection({
                        kind: "client",
                        clientName: row.client,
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
                      Потребность: <b>{formatQty(row.total_qty_needed)}</b> (
                      {row.positions_count} поз.)
                    </span>
                    <span>
                      План: <b>{formatMoney(row.planned_amount)} ₴</b>
                    </span>
                  </div>
                  <div className={styles.cellSub}>
                    Оплачено: {formatMoney(row.actual_payment_amount)} ₴ (
                    {row.payment_percent.toFixed(0)}%) · Остаток:{" "}
                    {formatMoney(row.remaining_payment)} ₴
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
                  Показать все ({sortedSupplements.length})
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
        onSelectSupplement={(contractSupplement) =>
          setDrawerSelection({ kind: "supplement", contractSupplement })
        }
        supplements={view.supplements}
        dataset={dataset}
        initData={initData}
      />
    </div>
  );
}
