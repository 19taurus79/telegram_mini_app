import * as XLSX from "xlsx";
import { normalizeTextKey, parseNumeric } from "@/lib/analyticsDashboard";
import type {
  AnalyticsDataset,
  DashboardComputedView,
  DashboardFilters,
  PaymentStatus,
} from "@/types/analytics";

export type PrintOrientation = "landscape" | "portrait";

export interface ExportPrintOptions {
  includeKpis: boolean;
  includeProductsSummary: boolean;
  includeExpandedRegistry: boolean;
  orientation: PrintOrientation;
}

export const DEFAULT_EXPORT_OPTIONS: ExportPrintOptions = {
  includeKpis: true,
  includeProductsSummary: true,
  includeExpandedRegistry: true,
  orientation: "landscape",
};

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

function formatPaymentStatusLabel(status: PaymentStatus, pct: number): string {
  if (status === "paid") return `Оплачено (${pct.toFixed(0)}%)`;
  if (status === "credit_100") return "Кредит 100%";
  if (status === "partial") return `Частково (${pct.toFixed(0)}%)`;
  return "Не оплачено (0%)";
}

function formatAvailabilityLabel(
  status: "in_stock" | "other_warehouses" | "deficit"
): string {
  if (status === "in_stock") return "В наявності";
  if (status === "other_warehouses") return "На ін. складах";
  return "Дефіцит";
}

export function buildFilterSummaryItems(filters: DashboardFilters): {
  label: string;
  value: string;
}[] {
  const items: { label: string; value: string }[] = [];

  items.push({
    label: "Вид діяльності",
    value:
      filters.lineOfBusiness === "ALL"
        ? "Усі напрямки"
        : filters.lineOfBusiness,
  });

  if (filters.availability !== "all") {
    items.push({
      label: "Наявність",
      value:
        filters.availability === "in_stock_or_other"
          ? "Є в наявності / на ін. складах"
          : "Немає в наявності / дефіцит",
    });
  }

  if (filters.subgroup !== "ALL") {
    items.push({ label: "Культура / підгрупа", value: filters.subgroup });
  }
  if (filters.documentStatus !== "ALL") {
    items.push({ label: "Статус документа", value: filters.documentStatus });
  }
  if (filters.paymentStatus !== "ALL") {
    const map: Record<PaymentStatus, string> = {
      paid: "Оплачено грошима",
      credit_100: "Кредит 100%",
      partial: "Частково",
      unpaid: "Не оплачено",
    };
    items.push({
      label: "Статус оплат",
      value: map[filters.paymentStatus],
    });
  }
  if (filters.contractType !== "ALL") {
    items.push({ label: "Тип договору", value: filters.contractType });
  }
  if (filters.warehouse !== "ALL") {
    items.push({ label: "Склад", value: filters.warehouse });
  }
  if (filters.manager !== "ALL") {
    items.push({ label: "Менеджер", value: filters.manager });
  }
  if (filters.search.trim()) {
    items.push({ label: "Пошук", value: filters.search.trim() });
  }
  if (filters.selectedProduct) {
    items.push({ label: "Позиція (графік)", value: filters.selectedProduct });
  }

  return items;
}

function autoFitColumns(rows: Record<string, unknown>[]): XLSX.ColInfo[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    let maxLen = key.length;
    rows.forEach((row) => {
      const val = row[key];
      const str = val === null || val === undefined ? "" : String(val);
      const firstLine = str.split("\n")[0] || "";
      if (firstLine.length > maxLen) {
        maxLen = firstLine.length;
      }
    });
    return { wch: Math.min(54, Math.max(12, maxLen + 3)) };
  });
}

export function exportAnalyticsToExcel(
  view: DashboardComputedView,
  dataset: AnalyticsDataset,
  filters: DashboardFilters,
  fetchedAt: string,
  options: ExportPrintOptions
): void {
  const wb = XLSX.utils.book_new();
  const dateLabel = new Date(fetchedAt).toLocaleString("uk-UA");
  const filterItems = buildFilterSummaryItems(filters);

  // Sheet 1: Summary & Active Filters
  const summaryRows: Record<string, unknown>[] = [
    { Параметр: "Звіт", Значення: "Аналітика заявок, потреб, залишків та оплат" },
    { Параметр: "Дата актуальності даних", Значення: dateLabel },
    { Параметр: "", Значення: "" },
    { Параметр: "--- АКТИВНІ ФІЛЬТРИ ---", Значення: "" },
    ...filterItems.map((f) => ({ Параметр: f.label, Значення: f.value })),
  ];

  if (options.includeKpis) {
    summaryRows.push(
      { Параметр: "", Значення: "" },
      { Параметр: "--- КЛЮЧОВІ ПОКАЗНИКИ (KPI) ---", Значення: "" },
      { Параметр: "Активні доповнення (ТЕ-...)", Значення: view.kpis.activeSupplementsCount },
      { Параметр: "Унікальних клієнтів", Значення: view.kpis.uniqueClientsCount },
      { Параметр: "Унікальних позицій", Значення: view.kpis.totalPositionsCount },
      { Параметр: "Загальний обсяг / потреба", Значення: Math.round(view.kpis.totalQtyNeeded * 100) / 100 },
      { Параметр: "Планова сума (₴)", Значення: Math.round(view.kpis.totalPlannedAmount) },
      { Параметр: "Фактично оплачено (₴)", Значення: Math.round(view.kpis.totalActualPaidAmount) },
      { Параметр: "Виконання оплат (%)", Значення: Number(view.kpis.paymentPercent.toFixed(1)) },
      { Параметр: "Залишок до оплати (₴)", Значення: Math.round(view.kpis.remainingPaymentAmount) },
      { Параметр: "Покрито кредитом (₴)", Значення: Math.round(view.kpis.creditCoveredAmount) },
      { Параметр: "До сплати по передоплаті (₴)", Значення: Math.round(view.kpis.prepaymentRemainingAmount) },
      { Параметр: "Позицій в наявності (наш склад)", Значення: view.kpis.inStockCount },
      { Параметр: "Позицій на інших складах", Значення: view.kpis.otherWarehousesCount },
      { Параметр: "Позицій в дефіциті", Значення: view.kpis.deficitCount }
    );
  }

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary["!cols"] = autoFitColumns(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, "Зведення та фільтри");

  // Sheet 2 & 3: Supplements + Expanded Positions
  if (options.includeExpandedRegistry) {
    const supplementRows = view.supplements.map((s) => ({
      "№ ТЕ": s.contract_supplement,
      Клієнт: s.client,
      Менеджер: s.manager,
      Напрямок: s.line_of_business,
      "Склад відвантаження": s.shipping_warehouse,
      "Статус документа": s.document_status,
      "До постачання": s.delivery_status,
      "Кількість позицій": s.positions_count,
      Потреба: Math.round(s.total_qty_needed * 100) / 100,
      Наявність:
        s.availability_summary === "in_stock"
          ? "В наявності"
          : s.availability_summary === "other_warehouses"
          ? `На ін. складах (${s.other_warehouses_summary.length})`
          : s.availability_summary === "partial_deficit"
          ? `Частково дефіцит (${s.deficit_positions}/${s.positions_count})`
          : "Дефіцит",
      "Склади-донори (ін. склади)":
        s.other_warehouses_summary
          .map((w) => `${w.division} · ${w.warehouse}: ${formatQty(w.available)}`)
          .join("; ") || "—",
      "План (₴)": Math.round(s.planned_amount),
      "Факт оплати (₴)": Math.round(s.actual_payment_amount),
      "% оплати": Number(s.payment_percent.toFixed(1)),
      "Залишок до оплати (₴)": Math.round(s.remaining_payment),
      "Статус оплати": formatPaymentStatusLabel(s.payment_status, s.payment_percent),
      "Умови договору": s.contract_terms_label,
    }));

    const wsSupplements = XLSX.utils.json_to_sheet(
      supplementRows.length > 0
        ? supplementRows
        : [{ Повідомлення: "Доповнень за обраними фільтрами немає" }]
    );
    wsSupplements["!cols"] = autoFitColumns(supplementRows);
    XLSX.utils.book_append_sheet(wb, wsSupplements, "Доповнення (ТЕ)");

    // Expanded rows: one row per supplement × nomenclature line
    const productStatusMap = new Map(
      view.products.map((p) => [normalizeTextKey(p.product), p])
    );

    const detailedRows = view.supplements.flatMap((s) =>
      s.lines.map((line) => {
        const prodKey = normalizeTextKey(line.product);
        const stockInfo = dataset.stockByProduct[prodKey];
        const prodMetric = productStatusMap.get(prodKey);
        const remainBuh = stockInfo?.remain_buh || 0;
        const remainSkl = stockInfo?.remain_skl || 0;
        const otherTotal = stockInfo?.available_other_total || 0;
        const missingOur = Math.max(0, line.qty_needed - remainBuh);
        const lineStatus: "in_stock" | "other_warehouses" | "deficit" =
          prodMetric?.availability ||
          (missingOur <= 0
            ? "in_stock"
            : otherTotal > 0
            ? "other_warehouses"
            : "deficit");

        const otherDetails =
          (stockInfo?.available_stock || [])
            .filter((av) => parseNumeric(av.available) > 0)
            .map(
              (av) =>
                `${av.division} · ${av.warehouse}: ${formatQty(av.available)}`
            )
            .join("; ") || "—";

        return {
          "№ ТЕ": s.contract_supplement,
          Клієнт: s.client,
          Менеджер: s.manager,
          Напрямок: line.line_of_business,
          "Підгрупа / Культура": line.parent_element,
          Номенклатура: line.product,
          Потреба: Math.round(line.qty_needed * 100) / 100,
          Переміщено: Math.round(line.moved_qty * 100) / 100,
          "Наш склад (Бух)": Math.round(remainBuh * 100) / 100,
          "Наш склад (Скл)": Math.round(remainSkl * 100) / 100,
          "Інші склади (всього)": Math.round(otherTotal * 100) / 100,
          Дефіцит: Math.round(Math.max(0, missingOur - otherTotal) * 100) / 100,
          "Статус наявності": formatAvailabilityLabel(lineStatus),
          "Де на інших складах": otherDetails,
          "Умови договору": s.contract_terms_label,
          "План ТЕ (₴)": Math.round(s.planned_amount),
          "Оплачено ТЕ (₴)": Math.round(s.actual_payment_amount),
        };
      })
    );

    const wsDetailed = XLSX.utils.json_to_sheet(
      detailedRows.length > 0
        ? detailedRows
        : [{ Повідомлення: "Позицій за обраними фільтрами немає" }]
    );
    wsDetailed["!cols"] = autoFitColumns(detailedRows);
    XLSX.utils.book_append_sheet(wb, wsDetailed, "Деталізація позицій");
  }

  // Sheet 4: Aggregated Products Summary
  if (options.includeProductsSummary) {
    const productRows = view.products.map((p) => ({
      Номенклатура: p.product,
      Напрямок: p.line_of_business,
      "Підгрупа / Культура": p.parent_element,
      "К-сть доповнень": p.supplements_count,
      "К-сть клієнтів": p.clients_count,
      "Потреба всього": Math.round(p.qty_needed * 100) / 100,
      "Наш склад (Бух)": Math.round(p.remain_buh * 100) / 100,
      "Наш склад (Скл)": Math.round(p.remain_skl * 100) / 100,
      "Інші склади (всього)": Math.round(p.available_other_total * 100) / 100,
      Дефіцит: Math.round(p.deficit_qty * 100) / 100,
      Статус: formatAvailabilityLabel(p.availability),
      "Розподіл по інших складах":
        p.available_stock
          .filter((av) => parseNumeric(av.available) > 0)
          .map(
            (av) =>
              `${av.division} · ${av.warehouse}: ${formatQty(av.available)}`
          )
          .join("; ") || "—",
    }));

    const wsProducts = XLSX.utils.json_to_sheet(
      productRows.length > 0
        ? productRows
        : [{ Повідомлення: "Позицій за обраними фільтрами немає" }]
    );
    wsProducts["!cols"] = autoFitColumns(productRows);
    XLSX.utils.book_append_sheet(wb, wsProducts, "Потреба по номенклатурі");
  }

  const datePart = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `eridon-analytics-${datePart}.xlsx`);
}

export function buildPrintableAnalyticsHtml(
  view: DashboardComputedView,
  dataset: AnalyticsDataset,
  filters: DashboardFilters,
  fetchedAt: string,
  options: ExportPrintOptions
): string {
  const dateLabel = new Date(fetchedAt).toLocaleString("uk-UA");
  const filterItems = buildFilterSummaryItems(filters);

  const kpiHtml = options.includeKpis
    ? `
    <section class="section">
      <h2>1. Ключові показники (KPI)</h2>
      <div class="kpi-grid">
        <div class="kpi-box">
          <div class="kpi-label">Активні доповнення</div>
          <div class="kpi-val">${view.kpis.activeSupplementsCount}</div>
          <div class="kpi-sub">Клієнтів: ${view.kpis.uniqueClientsCount} · Позицій: ${view.kpis.totalPositionsCount}</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Обсяг / потреба</div>
          <div class="kpi-val">${formatQty(view.kpis.totalQtyNeeded)}</div>
          <div class="kpi-sub">${
            view.kpis.volumeBreakdownByGroup
              .slice(0, 4)
              .map((g) => `${escapeHtml(g.name)}: ${formatQty(g.qty_needed)}`)
              .join(" · ") || "—"
          }</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Планова сума</div>
          <div class="kpi-val">${formatMoney(view.kpis.totalPlannedAmount)} ₴</div>
          <div class="kpi-sub">${
            view.kpis.contractTypeBreakdown
              .slice(0, 3)
              .map((c) => `${escapeHtml(c.name)} (${c.count}): ${formatMoney(c.planned_amount)} ₴`)
              .join("<br>") || "—"
          }</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Фактично оплачено</div>
          <div class="kpi-val">${formatMoney(view.kpis.totalActualPaidAmount)} ₴ (${view.kpis.paymentPercent.toFixed(1)}%)</div>
          <div class="kpi-sub">Залишок: ${formatMoney(view.kpis.remainingPaymentAmount)} ₴${
            view.kpis.creditCoveredAmount > 0
              ? `<br>Кредитом: ${formatMoney(view.kpis.creditCoveredAmount)} ₴ · Передопл.: ${formatMoney(view.kpis.prepaymentRemainingAmount)} ₴`
              : ""
          }</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Наявність і дефіцит</div>
          <div class="kpi-val">${view.kpis.totalPositionsCount} поз.</div>
          <div class="kpi-sub">В наявності: ${view.kpis.inStockCount} · Ін. склади: ${view.kpis.otherWarehousesCount} · Дефіцит: ${view.kpis.deficitCount}</div>
        </div>
      </div>
    </section>`
    : "";

  const productsHtml = options.includeProductsSummary
    ? `
    <section class="section">
      <h2>${options.includeKpis ? "2." : "1."} Зведення по позиціях та складах (${view.products.length})</h2>
      <table>
        <thead>
          <tr>
            <th>Номенклатура</th>
            <th>Напрямок / Підгрупа</th>
            <th class="num">К-сть доповнень</th>
            <th class="num">Потреба</th>
            <th class="num">Наш (Бух)</th>
            <th class="num">Ін. склади</th>
            <th class="num">Дефіцит</th>
            <th>Де є на інших складах</th>
          </tr>
        </thead>
        <tbody>
          ${
            view.products.length === 0
              ? `<tr><td colspan="8" class="empty">Позицій немає</td></tr>`
              : view.products
                  .map((p) => {
                    const whText = p.available_stock
                      .filter((av) => parseNumeric(av.available) > 0)
                      .map(
                        (av) =>
                          `${escapeHtml(av.division)} · ${escapeHtml(
                            av.warehouse
                          )}: <b>${formatQty(av.available)}</b>`
                      )
                      .join("<br>");
                    return `
                    <tr>
                      <td><b>${escapeHtml(p.product)}</b></td>
                      <td>${escapeHtml(p.line_of_business)}<br><span class="muted">${escapeHtml(
                      p.parent_element
                    )}</span></td>
                      <td class="num">${p.supplements_count}</td>
                      <td class="num"><b>${formatQty(p.qty_needed)}</b></td>
                      <td class="num">${formatQty(p.remain_buh)}</td>
                      <td class="num">${formatQty(p.available_other_total)}</td>
                      <td class="num">${
                        p.deficit_qty > 0
                          ? `<span class="danger">${formatQty(p.deficit_qty)}</span>`
                          : "0"
                      }</td>
                      <td>${whText || '<span class="muted">—</span>'}</td>
                    </tr>`;
                  })
                  .join("")
          }
        </tbody>
      </table>
    </section>`
    : "";

  const registryHtml = options.includeExpandedRegistry
    ? `
    <section class="section">
      <h2>Розгорнутий реєстр доповнень (${view.supplements.length})</h2>
      ${
        view.supplements.length === 0
          ? `<div class="empty">Доповнень за обраними фільтрами немає</div>`
          : view.supplements
              .map((s) => {
                const linesRows = s.lines
                  .map((line) => {
                    const stockInfo =
                      dataset.stockByProduct[normalizeTextKey(line.product)];
                    const remainBuh = stockInfo?.remain_buh || 0;
                    const otherTotal = stockInfo?.available_other_total || 0;
                    const missingOur = Math.max(0, line.qty_needed - remainBuh);
                    const deficit = Math.max(0, missingOur - otherTotal);
                    const whDetails = (stockInfo?.available_stock || [])
                      .filter((av) => parseNumeric(av.available) > 0)
                      .map(
                        (av) =>
                          `${escapeHtml(av.division)} · ${escapeHtml(
                            av.warehouse
                          )}: <b>${formatQty(av.available)}</b>`
                      )
                      .join("<br>");
                    return `
                      <tr>
                        <td><b>${escapeHtml(line.product)}</b><br><span class="muted">${escapeHtml(
                      line.parent_element
                    )}</span></td>
                        <td class="num"><b>${formatQty(line.qty_needed)}</b></td>
                        <td class="num">${formatQty(line.moved_qty)}</td>
                        <td class="num">${formatQty(remainBuh)}</td>
                        <td class="num">${formatQty(otherTotal)}</td>
                        <td class="num">${
                          deficit > 0
                            ? `<span class="danger">${formatQty(deficit)}</span>`
                            : "0"
                        }</td>
                        <td>${whDetails || '<span class="muted">—</span>'}</td>
                      </tr>`;
                  })
                  .join("");

                return `
                  <div class="supp-block">
                    <div class="supp-header">
                      <div>
                        <span class="supp-code">${escapeHtml(s.contract_supplement)}</span>
                        <span class="supp-client"> · ${escapeHtml(s.client)}</span>
                        <div class="muted">Менеджер: ${escapeHtml(
                          s.manager
                        )} · Напрямок: ${escapeHtml(
                  s.line_of_business
                )} · Склад: ${escapeHtml(s.shipping_warehouse)} · Статус: ${escapeHtml(
                  s.document_status
                )} (${escapeHtml(s.delivery_status)})</div>
                      </div>
                      <div class="supp-fin">
                        <div><b>План: ${formatMoney(s.planned_amount)} ₴</b> · Оплачено: ${formatMoney(
                  s.actual_payment_amount
                )} ₴ (${s.payment_percent.toFixed(0)}%)</div>
                        <div class="muted">Залишок: ${formatMoney(
                          s.remaining_payment
                        )} ₴ · ${escapeHtml(s.contract_terms_label)} · <b>${escapeHtml(
                  formatPaymentStatusLabel(s.payment_status, s.payment_percent)
                )}</b></div>
                      </div>
                    </div>
                    <table class="inner-table">
                      <thead>
                        <tr>
                          <th>Номенклатура</th>
                          <th class="num">Потреба</th>
                          <th class="num">Переміщ.</th>
                          <th class="num">Наш (Бух)</th>
                          <th class="num">Ін. склади</th>
                          <th class="num">Дефіцит</th>
                          <th>Склади-донори</th>
                        </tr>
                      </thead>
                      <tbody>${linesRows}</tbody>
                    </table>
                  </div>`;
              })
              .join("")
      }
    </section>`
    : "";

  return `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8" />
  <title>Друк / PDF — Аналітика заявок</title>
  <style>
    @page {
      size: A4 ${options.orientation};
      margin: 10mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      background: #ffffff;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.35;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 14px;
      margin-bottom: 14px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
    }
    .toolbar-actions { display: flex; gap: 8px; }
    .btn {
      padding: 7px 14px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
    }
    .btn-primary {
      background: #059669;
      border-color: #059669;
      color: #ffffff;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
    .doc-header {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 8px;
      margin-bottom: 12px;
    }
    .doc-title { font-size: 17px; font-weight: 800; margin: 0 0 4px 0; }
    .doc-meta { font-size: 11px; color: #475569; }
    .filters-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
      margin-top: 6px;
      padding: 6px 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      font-size: 10.5px;
    }
    .section { margin-bottom: 16px; }
    .section h2 { font-size: 13px; font-weight: 800; margin: 0 0 8px 0; color: #0f172a; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 8px;
    }
    .kpi-box {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px;
      background: #f8fafc;
      break-inside: avoid;
    }
    .kpi-label { font-size: 9.5px; text-transform: uppercase; color: #475569; font-weight: 700; }
    .kpi-val { font-size: 14px; font-weight: 800; margin: 3px 0; }
    .kpi-sub { font-size: 9.5px; color: #334155; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 5px 6px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #f1f5f9;
      font-size: 9.5px;
      text-transform: uppercase;
      color: #334155;
      font-weight: 700;
    }
    .num { text-align: right; white-space: nowrap; }
    .muted { color: #64748b; font-size: 9.5px; }
    .danger { color: #dc2626; font-weight: 700; }
    .empty { text-align: center; color: #64748b; padding: 14px; }
    .supp-block {
      border: 1px solid #94a3b8;
      border-radius: 8px;
      margin-bottom: 10px;
      overflow: hidden;
      break-inside: avoid;
    }
    .supp-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      padding: 7px 10px;
      background: #f1f5f9;
      border-bottom: 1px solid #cbd5e1;
    }
    .supp-code { font-size: 12px; font-weight: 800; color: #059669; }
    .supp-client { font-size: 11.5px; font-weight: 700; }
    .supp-fin { text-align: right; font-size: 10.5px; flex-shrink: 0; }
    .inner-table th, .inner-table td { border-left: none; border-right: none; }
    .inner-table tr:last-child td { border-bottom: none; }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <div><b>Попередній перегляд друку / PDF</b> · Для збереження у PDF оберіть «Зберегти як PDF» у діалозі друку</div>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-primary" onclick="window.print()">Друкувати / Зберегти в PDF</button>
      <button type="button" class="btn" onclick="window.close()">Закрити</button>
    </div>
  </div>

  <header class="doc-header">
    <h1 class="doc-title">Аналітика заявок, потреб, залишків та оплат</h1>
    <div class="doc-meta">Дані актуальні на: <b>${escapeHtml(dateLabel)}</b> · Доповнень у вибірці: <b>${view.kpis.activeSupplementsCount}</b> · Позицій: <b>${view.kpis.totalPositionsCount}</b></div>
    <div class="filters-strip">
      ${filterItems
        .map(
          (f) =>
            `<span><b>${escapeHtml(f.label)}:</b> ${escapeHtml(f.value)}</span>`
        )
        .join("")}
    </div>
  </header>

  ${kpiHtml}
  ${productsHtml}
  ${registryHtml}
</body>
</html>`;
}

export function openPrintOrPdfDialog(
  view: DashboardComputedView,
  dataset: AnalyticsDataset,
  filters: DashboardFilters,
  fetchedAt: string,
  options: ExportPrintOptions
): void {
  const html = buildPrintableAnalyticsHtml(
    view,
    dataset,
    filters,
    fetchedAt,
    options
  );

  const win = window.open("", "_blank");
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
    }, 250);
    return;
  }

  // Fallback via hidden iframe if popup was blocked
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        iframe.remove();
      }, 1000);
    }, 250);
  } else {
    iframe.remove();
  }
}
