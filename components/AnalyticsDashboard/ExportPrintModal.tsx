"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  FileCode2,
  FileSpreadsheet,
  Printer,
  X,
} from "lucide-react";
import Portal from "@/components/Portal";
import type {
  AnalyticsDataset,
  DashboardComputedView,
  DashboardFilters,
} from "@/types/analytics";
import {
  buildFilterSummaryItems,
  DEFAULT_EXPORT_OPTIONS,
  exportAnalyticsToExcel,
  openPrintOrPdfDialog,
  type ExportPrintOptions,
} from "./analyticsExport";
import { downloadStandaloneHtml } from "./htmlExport";
import styles from "./UniversalAnalyticsDashboard.module.css";

interface ExportPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  view: DashboardComputedView;
  dataset: AnalyticsDataset;
  filters: DashboardFilters;
  fetchedAt: string;
}

export default function ExportPrintModal({
  isOpen,
  onClose,
  view,
  dataset,
  filters,
  fetchedAt,
}: ExportPrintModalProps) {
  const [options, setOptions] = useState<ExportPrintOptions>(DEFAULT_EXPORT_OPTIONS);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, onClose]);

  const filterItems = useMemo(
    () => buildFilterSummaryItems(filters),
    [filters]
  );

  if (!isOpen) return null;

  const hasAnySection =
    options.includeKpis ||
    options.includeProductsSummary ||
    options.includeExpandedRegistry;

  const totalLinesCount = view.supplements.reduce(
    (sum, s) => sum + s.positions_count,
    0
  );

  return (
    <Portal>
      <div
        className={styles.exportModalOverlay}
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Друк та експорт аналітики"
      >
        <div
          className={styles.exportModalPanel}
          onClick={(e) => e.stopPropagation()}
        >
          <div className={styles.exportModalHeader}>
            <h2 className={styles.exportModalTitle}>
              <Printer size={19} />
              <span>Друк, PDF та Експорт даних</span>
            </h2>
            <button
              type="button"
              className={styles.drawerCloseBtn}
              onClick={onClose}
              aria-label="Закрити вікно"
            >
              <X size={18} />
            </button>
          </div>

          <div className={styles.exportSummaryCard}>
            <div>
              Вибірка: <b>{view.kpis.activeSupplementsCount}</b> доповнень (ТЕ-...) ·{" "}
              <b>{view.kpis.totalPositionsCount}</b> унік. позицій ·{" "}
              <b>{totalLinesCount}</b> рядків деталізації
            </div>
            <div className={styles.exportFiltersChips}>
              {filterItems.map((item) => (
                <span key={item.label} className={styles.exportFilterChip}>
                  {item.label}: <b>{item.value}</b>
                </span>
              ))}
            </div>
          </div>

          <div className={styles.exportOptionsGroup}>
            <div className={styles.exportGroupTitle}>
              Розділи для включення у звіт
            </div>

            <label className={styles.exportCheckboxLabel}>
              <input
                type="checkbox"
                checked={options.includeKpis}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    includeKpis: e.target.checked,
                  }))
                }
              />
              <span>Ключові показники (KPI)</span>
            </label>

            <label className={styles.exportCheckboxLabel}>
              <input
                type="checkbox"
                checked={options.includeProductsSummary}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    includeProductsSummary: e.target.checked,
                  }))
                }
              />
              <span>Зведення по позиціях та складах ({view.products.length})</span>
            </label>

            <label className={styles.exportCheckboxLabel}>
              <input
                type="checkbox"
                checked={options.includeExpandedRegistry}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    includeExpandedRegistry: e.target.checked,
                  }))
                }
              />
              <span>
                Розгорнутий реєстр доповнень (ТЕ-... + позиції і склади)
              </span>
            </label>
          </div>

          <div className={styles.exportOptionsGroup}>
            <div className={styles.exportGroupTitle}>
              Орієнтація сторінки (Друк / PDF)
            </div>
            <div className={styles.exportOrientationRow}>
              <button
                type="button"
                className={`${styles.exportOrientBtn} ${
                  options.orientation === "landscape"
                    ? styles.exportOrientBtnActive
                    : ""
                }`}
                onClick={() =>
                  setOptions((prev) => ({ ...prev, orientation: "landscape" }))
                }
              >
                Альбомна (широка)
              </button>
              <button
                type="button"
                className={`${styles.exportOrientBtn} ${
                  options.orientation === "portrait"
                    ? styles.exportOrientBtnActive
                    : ""
                }`}
                onClick={() =>
                  setOptions((prev) => ({ ...prev, orientation: "portrait" }))
                }
              >
                Книжкова (вертикальна)
              </button>
            </div>
          </div>

          <div className={styles.exportActionsStack}>
            <button
              type="button"
              disabled={!hasAnySection}
              className={`${styles.exportActionBtn} ${styles.exportActionExcel}`}
              onClick={() => {
                exportAnalyticsToExcel(
                  view,
                  dataset,
                  filters,
                  fetchedAt,
                  options
                );
                onClose();
              }}
            >
              <FileSpreadsheet size={17} />
              <span>Завантажити Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              disabled={!hasAnySection}
              className={`${styles.exportActionBtn} ${styles.exportActionPrint}`}
              onClick={() => {
                openPrintOrPdfDialog(
                  view,
                  dataset,
                  filters,
                  fetchedAt,
                  options
                );
                onClose();
              }}
            >
              <Printer size={17} />
              <span>Друк / Зберегти в PDF</span>
            </button>

            <button
              type="button"
              className={`${styles.exportActionBtn} ${styles.exportActionFull}`}
              onClick={() => {
                downloadStandaloneHtml(view, filters, fetchedAt);
                onClose();
              }}
            >
              <FileCode2 size={17} />
              <span>Завантажити автономний HTML</span>
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
