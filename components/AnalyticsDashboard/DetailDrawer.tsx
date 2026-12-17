"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  MapPin,
  Package,
  Truck,
  User,
  Warehouse,
  X,
  AlertTriangle,
} from "lucide-react";
import toast from "react-hot-toast";
import { getOrdersDetailsById } from "@/lib/api";
import { normalizeTextKey, parseNumeric } from "@/lib/analyticsDashboard";
import type {
  AggregatedSupplementRow,
  AnalyticsDataset,
  DrawerSelection,
} from "@/types/analytics";
import type { OrdersDetails } from "@/types/types";
import styles from "./UniversalAnalyticsDashboard.module.css";

interface DetailDrawerProps {
  selection: DrawerSelection;
  onClose: () => void;
  onSelectSupplement: (contractSupplement: string) => void;
  supplements: AggregatedSupplementRow[];
  dataset: AnalyticsDataset;
  initData: string;
}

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

export default function DetailDrawer({
  selection,
  onClose,
  onSelectSupplement,
  supplements,
  dataset,
  initData,
}: DetailDrawerProps) {
  const [activeSuppId, setActiveSuppId] = useState<string | null>(null);

  useEffect(() => {
    if (!selection) {
      setActiveSuppId(null);
      return;
    }
    if (selection.kind === "supplement") {
      setActiveSuppId(selection.contractSupplement);
    } else {
      const clientSupps = supplements.filter(
        (s) => normalizeTextKey(s.client) === normalizeTextKey(selection.clientName)
      );
      setActiveSuppId(clientSupps[0]?.contract_supplement || null);
    }
  }, [selection, supplements]);

  useEffect(() => {
    if (!selection) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selection, onClose]);

  const clientSupplements = useMemo(() => {
    if (!selection) return [];
    const targetClient =
      selection.kind === "client"
        ? selection.clientName
        : supplements.find(
            (s) =>
              normalizeTextKey(s.contract_supplement) ===
              normalizeTextKey(selection.contractSupplement)
          )?.client || "";

    return supplements.filter(
      (s) => normalizeTextKey(s.client) === normalizeTextKey(targetClient)
    );
  }, [selection, supplements]);

  const currentSupplement = useMemo(() => {
    if (!selection) return null;
    if (activeSuppId) {
      const found = supplements.find(
        (s) =>
          normalizeTextKey(s.contract_supplement) === normalizeTextKey(activeSuppId)
      );
      if (found) return found;
    }
    return clientSupplements[0] || null;
  }, [selection, activeSuppId, supplements, clientSupplements]);

  // Lazy-fetch party allocations and moved_q details for the opened supplement
  const { data: orderDetails, isLoading: isLoadingDetails } = useQuery<
    OrdersDetails[]
  >({
    queryKey: [
      "analytics_drawer_details",
      currentSupplement?.contract_supplement,
      initData,
    ],
    queryFn: () =>
      getOrdersDetailsById({
        orderId: currentSupplement!.contract_supplement,
        initData,
      }),
    enabled: Boolean(currentSupplement?.contract_supplement && initData),
    staleTime: 60_000,
  });

  const detailsByProductKey = useMemo(() => {
    const map = new Map<string, OrdersDetails>();
    (orderDetails || []).forEach((item) => {
      const fullName =
        item.product?.trim() ||
        [item.nomenclature, item.party_sign, item.buying_season]
          .map((x) => (x || "").trim())
          .filter(Boolean)
          .join(" ");
      const key = normalizeTextKey(fullName);
      if (key) {
        map.set(key, item);
      }
    });
    return map;
  }, [orderDetails]);

  if (!selection) return null;

  const clientName =
    selection.kind === "client"
      ? selection.clientName
      : currentSupplement?.client || "Клієнт";
  const clientAddress = dataset.addressesByClient[normalizeTextKey(clientName)];

  const clientTotals = clientSupplements.reduce(
    (acc, s) => {
      acc.planned += s.planned_amount;
      acc.paid += s.actual_payment_amount;
      acc.remaining += s.remaining_payment;
      acc.qty += s.total_qty_needed;
      return acc;
    },
    { planned: 0, paid: 0, remaining: 0, qty: 0 }
  );

  return (
    <div
      className={styles.drawerBackdrop}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Деталізація доповнення та клієнта"
    >
      <aside
        className={styles.drawerPanel}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.drawerHeader}>
          <div className={styles.drawerTitleBlock}>
            <div className={styles.drawerEyebrow}>
              {selection.kind === "client"
                ? "Картка клієнта"
                : "Деталізація доповнення"}
            </div>
            <h2 className={styles.drawerTitle}>
              {selection.kind === "client"
                ? clientName
                : currentSupplement?.contract_supplement ||
                  selection.contractSupplement}
            </h2>
            {selection.kind === "supplement" && currentSupplement && (
              <div className={styles.drawerSubtitle}>
                <Building2 size={14} />
                <span>{currentSupplement.client}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            className={styles.drawerCloseBtn}
            onClick={onClose}
            aria-label="Закрити панель"
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.drawerBody}>
          {/* Client summary + address if available */}
          <div className={styles.drawerCard}>
            <div className={styles.drawerMetaGrid}>
              <div className={styles.drawerMetaItem}>
                <span className={styles.drawerMetaLabel}>
                  <User size={12} /> Менеджер
                </span>
                <span className={styles.drawerMetaValue}>
                  {currentSupplement?.manager ||
                    clientAddress?.manager ||
                    "Не вказано"}
                </span>
              </div>
              <div className={styles.drawerMetaItem}>
                <span className={styles.drawerMetaLabel}>
                  <FileText size={12} /> Доповнень у вибірці
                </span>
                <span className={styles.drawerMetaValue}>
                  {clientSupplements.length} (План: {formatMoney(clientTotals.planned)} ₴)
                </span>
              </div>
              {clientAddress && (
                <div className={styles.drawerMetaItemFull}>
                  <span className={styles.drawerMetaLabel}>
                    <MapPin size={12} /> Адреса доставки
                  </span>
                  <span className={styles.drawerMetaValue}>
                    {[
                      clientAddress.region,
                      clientAddress.area,
                      clientAddress.city,
                      clientAddress.address,
                    ]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Switcher between client's supplements when client has 1+ supplements */}
          {clientSupplements.length > 0 && (
            <div className={styles.drawerSection}>
              <div className={styles.drawerSectionTitle}>
                Доповнення клієнта ({clientSupplements.length})
              </div>
              <div className={styles.drawerTabs}>
                {clientSupplements.map((s) => {
                  const isActive =
                    currentSupplement?.contract_supplement ===
                    s.contract_supplement;
                  return (
                    <button
                      key={s.contract_supplement}
                      type="button"
                      className={`${styles.drawerTabBtn} ${
                        isActive ? styles.drawerTabBtnActive : ""
                      }`}
                      onClick={() => {
                        setActiveSuppId(s.contract_supplement);
                        onSelectSupplement(s.contract_supplement);
                      }}
                    >
                      <span>{s.contract_supplement}</span>
                      <span className={styles.drawerTabMeta}>
                        {s.positions_count} поз.
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selected supplement details */}
          {currentSupplement && (
            <>
              <div className={styles.drawerCard}>
                <div className={styles.drawerSuppHeader}>
                  <div>
                    <div className={styles.drawerSuppCode}>
                      {currentSupplement.contract_supplement}
                    </div>
                    <div className={styles.drawerSuppLob}>
                      {currentSupplement.line_of_business}
                    </div>
                  </div>
                  <Link
                    href={`/orders?client=${encodeURIComponent(
                      currentSupplement.client
                    )}&contract=${encodeURIComponent(
                      currentSupplement.contract_supplement
                    )}`}
                    className={styles.drawerExternalLink}
                  >
                    <span>Відкрити заявку</span>
                    <ExternalLink size={14} />
                  </Link>
                </div>

                <div className={styles.drawerFinanceGrid}>
                  <div className={styles.drawerFinCell}>
                    <span>План</span>
                    <strong>
                      {formatMoney(currentSupplement.planned_amount)} ₴
                    </strong>
                  </div>
                  <div className={styles.drawerFinCell}>
                    <span>Оплачено</span>
                    <strong className={styles.textSuccess}>
                      {formatMoney(currentSupplement.actual_payment_amount)} ₴ (
                      {currentSupplement.payment_percent.toFixed(0)}%)
                    </strong>
                  </div>
                  <div className={styles.drawerFinCell}>
                    <span>Залишок до оплати</span>
                    <strong
                      className={
                        currentSupplement.remaining_payment > 0
                          ? styles.textWarn
                          : styles.textSuccess
                      }
                    >
                      {formatMoney(currentSupplement.remaining_payment)} ₴
                    </strong>
                  </div>
                </div>

                <div className={styles.drawerProgressTrack}>
                  <div
                    className={styles.drawerProgressBar}
                    style={{ width: `${currentSupplement.payment_percent}%` }}
                  />
                </div>

                <div className={styles.drawerMetaGrid}>
                  <div className={styles.drawerMetaItem}>
                    <span className={styles.drawerMetaLabel}>Умови договору</span>
                    <span className={styles.drawerMetaValue}>
                      {currentSupplement.contract_terms_label}
                      {!currentSupplement.is_credit_100 &&
                        currentSupplement.loan_percentage > 0 &&
                        ` (передоплата: ${formatMoney(currentSupplement.prepayment_required_amount)} ₴)`}
                    </span>
                  </div>
                  <div className={styles.drawerMetaItem}>
                    <span className={styles.drawerMetaLabel}>
                      <Warehouse size={12} /> Склад відвантаження
                    </span>
                    <span className={styles.drawerMetaValue}>
                      {currentSupplement.shipping_warehouse}
                    </span>
                  </div>
                  <div className={styles.drawerMetaItem}>
                    <span className={styles.drawerMetaLabel}>Статус документа</span>
                    <span className={styles.drawerMetaValue}>
                      {currentSupplement.document_status}
                    </span>
                  </div>
                  <div className={styles.drawerMetaItem}>
                    <span className={styles.drawerMetaLabel}>
                      <Truck size={12} /> До постачання
                    </span>
                    <span className={styles.drawerMetaValue}>
                      {currentSupplement.delivery_status}
                    </span>
                  </div>
                </div>
              </div>

              <div className={styles.drawerSection}>
                <div className={styles.drawerSectionTitle}>
                  Позиції номенклатури ({currentSupplement.lines.length})
                  {isLoadingDetails && (
                    <span className={styles.drawerLoadingTag}>
                      Оновлення партій...
                    </span>
                  )}
                </div>
                <div className={styles.drawerLinesList}>
                  {currentSupplement.lines.map((line) => {
                    const prodKey = normalizeTextKey(line.product);
                    const stock = dataset.stockByProduct[prodKey];
                    const remainBuh = stock?.remain_buh || 0;
                    const remainSkl = stock?.remain_skl || 0;
                    const otherStock = stock?.available_stock || [];
                    const otherTotal = stock?.available_other_total || 0;
                    const detailItem = detailsByProductKey.get(prodKey);
                    const parties = detailItem?.parties || [];
                    const movedSum =
                      parties.length > 0
                        ? parties.reduce(
                            (acc, p) => acc + parseNumeric(p.moved_q),
                            0
                          )
                        : line.moved_qty;

                    const isCoveredOur = remainBuh >= line.qty_needed;
                    const isCoveredOther =
                      !isCoveredOur && otherTotal > 0;

                    return (
                      <div key={line.id} className={styles.drawerLineCard}>
                        <div className={styles.drawerLineHeader}>
                          <div className={styles.drawerLineName}>
                            <Package size={14} />
                            <span>{line.product}</span>
                          </div>
                          {isCoveredOur ? (
                            <span className={`${styles.statusPill} ${styles.pillSuccess}`}>
                              <CheckCircle2 size={12} /> В наявності
                            </span>
                          ) : isCoveredOther ? (
                            <span className={`${styles.statusPill} ${styles.pillInfo}`}>
                              <Warehouse size={12} /> На ін. складах
                            </span>
                          ) : (
                            <span className={`${styles.statusPill} ${styles.pillDanger}`}>
                              <AlertTriangle size={12} /> Дефіцит
                            </span>
                          )}
                        </div>

                        <div className={styles.drawerLineSub}>
                          <span>Підгрупа: {line.parent_element}</span>
                          <span>Потреба: <b>{formatQty(line.qty_needed)}</b></span>
                          <span>Переміщено: <b>{formatQty(movedSum)}</b></span>
                        </div>

                        <div className={styles.drawerLineStock}>
                          <span>
                            Наш склад (Бух / Скл):{" "}
                            <b>
                              {formatQty(remainBuh)} / {formatQty(remainSkl)}
                            </b>
                          </span>
                          <span>
                            Інші склади: <b>{formatQty(otherTotal)}</b>
                          </span>
                        </div>

                        {otherStock.length > 0 && (
                          <div className={styles.drawerOtherWarehouses}>
                            {otherStock.map((av, idx) => (
                              <button
                                key={`${av.division}-${av.warehouse}-${idx}`}
                                type="button"
                                className={styles.whChip}
                                style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                                title={`Копіювати склад: ${av.warehouse}`}
                                onClick={() => {
                                  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                                    navigator.clipboard.writeText(av.warehouse).then(() => {
                                      toast.success(`Склад скопійовано: ${av.warehouse}`);
                                    });
                                  }
                                }}
                              >
                                <span>
                                  {av.division} · {av.warehouse}: {formatQty(av.available)}
                                </span>
                                <Copy size={11} style={{ opacity: 0.7 }} />
                              </button>
                            ))}
                          </div>
                        )}

                        {parties.length > 0 && (
                          <div className={styles.drawerParties}>
                            <span className={styles.drawerPartiesLabel}>Партії:</span>
                            {parties.map((p, idx) => (
                              <span key={`${p.party}-${idx}`} className={styles.partyChip}>
                                {p.party}: {formatQty(p.moved_q)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
