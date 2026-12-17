import type {
  DashboardComputedView,
  DashboardFilters,
} from "@/types/analytics";

function escapeHtml(text: string): string {
  return text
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

function formatNum(value: number): string {
  return new Intl.NumberFormat("uk-UA", {
    maximumFractionDigits: 2,
  }).format(value);
}

export function buildStandaloneHtmlReport(
  view: DashboardComputedView,
  filters: DashboardFilters,
  fetchedAt: string
): string {
  const dateLabel = new Date(fetchedAt).toLocaleString("uk-UA");
  const lobLabel =
    filters.lineOfBusiness === "ALL" ? "Усі напрямки" : filters.lineOfBusiness;

  const payload = {
    kpis: view.kpis,
    products: view.products.map((p) => ({
      product: p.product,
      lob: p.line_of_business,
      subgroup: p.parent_element,
      qty_needed: p.qty_needed,
      remain_buh: p.remain_buh,
      available_other_total: p.available_other_total,
      deficit_qty: p.deficit_qty,
      availability: p.availability,
    })),
    supplements: view.supplements.map((s) => ({
      contract_supplement: s.contract_supplement,
      client: s.client,
      manager: s.manager,
      lob: s.line_of_business,
      warehouse: s.shipping_warehouse,
      contract_type: s.contract_type,
      contract_terms_label: s.contract_terms_label,
      planned_amount: s.planned_amount,
      actual_payment_amount: s.actual_payment_amount,
      remaining_payment: s.remaining_payment,
      payment_percent: s.payment_percent,
      payment_status: s.payment_status,
      positions_count: s.positions_count,
      total_qty_needed: s.total_qty_needed,
      availability_summary: s.availability_summary,
      lines: s.lines.map((l) => ({
        product: l.product,
        parent_element: l.parent_element,
        qty_needed: l.qty_needed,
        moved_qty: l.moved_qty,
      })),
    })),
  };

  const safeJson = JSON.stringify(payload).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="uk">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Аналітика заявок — ${escapeHtml(lobLabel)}</title>
<style>
  :root {
    --bg: #0f172a;
    --card: #1e293b;
    --border: rgba(148, 163, 184, 0.2);
    --text: #f8fafc;
    --muted: #94a3b8;
    --accent: #10b981;
    --warn: #f59e0b;
    --danger: #ef4444;
    --info: #38bdf8;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 24px;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 20px;
  }
  .title { font-size: 22px; font-weight: 700; margin: 0; }
  .meta { font-size: 13px; color: var(--muted); }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 14px;
    margin-bottom: 20px;
  }
  .card {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 16px;
  }
  .kpi-label { font-size: 12px; text-transform: uppercase; color: var(--muted); letter-spacing: 0.04em; }
  .kpi-value { font-size: 24px; font-weight: 700; margin: 6px 0; }
  .kpi-sub { font-size: 12px; color: var(--muted); line-height: 1.5; }
  .progress { height: 6px; background: rgba(255,255,255,0.08); border-radius: 999px; overflow: hidden; margin: 8px 0; }
  .progress > div { height: 100%; background: var(--accent); }
  .section-title { font-size: 16px; font-weight: 700; margin: 0 0 12px 0; }
  .search-input {
    width: 100%;
    max-width: 420px;
    padding: 10px 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: rgba(15, 23, 42, 0.7);
    color: var(--text);
    margin-bottom: 14px;
  }
  .chart-scroll { max-height: 400px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
  .bar-row { display: grid; grid-template-columns: minmax(220px, 1.4fr) 1fr 140px; gap: 12px; align-items: center; font-size: 13px; padding: 6px 8px; border-radius: 8px; background: rgba(255,255,255,0.02); }
  .bar-track { height: 12px; background: rgba(255,255,255,0.08); border-radius: 999px; overflow: hidden; display: flex; }
  .seg-our { background: var(--accent); }
  .seg-other { background: var(--info); }
  .seg-def { background: var(--danger); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 10px 12px; border-bottom: 1px solid var(--border); text-align: left; }
  th { color: var(--muted); font-size: 11px; text-transform: uppercase; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  .b-paid { background: rgba(16,185,129,0.16); color: #34d399; }
  .b-credit { background: rgba(56,189,248,0.16); color: #38bdf8; }
  .b-partial { background: rgba(245,158,11,0.16); color: #fbbf24; }
  .b-unpaid { background: rgba(239,68,68,0.16); color: #f87171; }
  @media (max-width: 768px) {
    .bar-row { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">Аналітика заявок, потреб та оплат</h1>
      <div class="meta">Напрямок: <b>${escapeHtml(lobLabel)}</b> · Актуально на: ${escapeHtml(dateLabel)}</div>
    </div>
    <div class="meta">Автономний HTML-звіт (дані з API проєкту)</div>
  </div>

  <div class="kpi-grid">
    <div class="card">
      <div class="kpi-label">Активні доповнення</div>
      <div class="kpi-value">${view.kpis.activeSupplementsCount}</div>
      <div class="kpi-sub">Клієнтів: ${view.kpis.uniqueClientsCount} · Позицій: ${view.kpis.totalPositionsCount}</div>
    </div>
    <div class="card">
      <div class="kpi-label">Обсяг / потреба</div>
      <div class="kpi-value">${formatNum(view.kpis.totalQtyNeeded)}</div>
      <div class="kpi-sub">${view.kpis.volumeBreakdownByGroup
        .slice(0, 5)
        .map((g) => `${escapeHtml(g.name)}: ${formatNum(g.qty_needed)}`)
        .join(" · ") || "Немає позицій"}</div>
    </div>
    <div class="card">
      <div class="kpi-label">Планова сума</div>
      <div class="kpi-value">${formatMoney(view.kpis.totalPlannedAmount)} ₴</div>
      <div class="kpi-sub">${view.kpis.contractTypeBreakdown
        .slice(0, 3)
        .map((c) => `${escapeHtml(c.name)}: ${formatMoney(c.planned_amount)} ₴`)
        .join(" · ")}</div>
    </div>
    <div class="card">
      <div class="kpi-label">Фактично оплачено</div>
      <div class="kpi-value">${formatMoney(view.kpis.totalActualPaidAmount)} ₴ (${view.kpis.paymentPercent.toFixed(1)}%)</div>
      <div class="progress"><div style="width:${view.kpis.paymentPercent.toFixed(1)}%"></div></div>
      <div class="kpi-sub">Залишок до оплати: ${formatMoney(view.kpis.remainingPaymentAmount)} ₴</div>
    </div>
    <div class="card">
      <div class="kpi-label">Наявність і дефіцит позицій</div>
      <div class="kpi-value">${view.kpis.totalPositionsCount} поз.</div>
      <div class="kpi-sub">В наявності / ін. склади: ${view.kpis.availableOrOtherCount} · Дефіцит: ${view.kpis.deficitCount}</div>
    </div>
  </div>

  <div class="card" style="margin-bottom:20px;">
    <h2 class="section-title">Потреба за позиціями</h2>
    <div class="chart-scroll" id="chartContainer"></div>
  </div>

  <div class="card">
    <h2 class="section-title">Реєстр доповнень (ТЕ-...)</h2>
    <input class="search-input" id="searchInput" type="text" placeholder="Пошук за ТЕ-..., клієнтом, менеджером або номенклатурою..." />
    <table>
      <thead>
        <tr>
          <th>Доповнення</th>
          <th>Клієнт / Менеджер</th>
          <th>Напрямок / Склад</th>
          <th>Позиції / Потреба</th>
          <th>План / Факт / Залишок</th>
        </tr>
      </thead>
      <tbody id="tableBody"></tbody>
    </table>
  </div>

  <script id="report-data" type="application/json">${safeJson}</script>
  <script>
    (function() {
      var data = JSON.parse(document.getElementById("report-data").textContent);
      var maxNeed = Math.max.apply(null, data.products.map(function(p){ return p.qty_needed; }).concat([1]));
      var chartEl = document.getElementById("chartContainer");
      data.products.forEach(function(p) {
        var row = document.createElement("div");
        row.className = "bar-row";
        var ourPct = Math.min(100, (Math.min(p.qty_needed, p.remain_buh) / maxNeed) * 100);
        var missOur = Math.max(0, p.qty_needed - p.remain_buh);
        var otherPct = Math.min(100 - ourPct, (Math.min(missOur, p.available_other_total) / maxNeed) * 100);
        var defPct = Math.min(100 - ourPct - otherPct, (p.deficit_qty / maxNeed) * 100);
        row.innerHTML =
          "<div>" + escapeStr(p.product) + "</div>" +
          "<div class='bar-track'><div class='seg-our' style='width:" + ourPct + "%'></div><div class='seg-other' style='width:" + otherPct + "%'></div><div class='seg-def' style='width:" + defPct + "%'></div></div>" +
          "<div style='text-align:right'><b>" + p.qty_needed.toFixed(2) + "</b> (зал: " + p.remain_buh.toFixed(2) + ")</div>";
        chartEl.appendChild(row);
      });

      function escapeStr(s) {
        return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
      }
      function fmtMoney(v) {
        return Math.round(v || 0).toLocaleString("uk-UA");
      }
      function renderTable(q) {
        var tbody = document.getElementById("tableBody");
        tbody.innerHTML = "";
        var query = (q || "").trim().toLowerCase();
        var filtered = data.supplements.filter(function(s) {
          if (!query) return true;
          var text = [s.contract_supplement, s.client, s.manager, s.lob, s.warehouse].concat(s.lines.map(function(l){ return l.product; })).join(" ").toLowerCase();
          return text.indexOf(query) !== -1;
        });
        filtered.forEach(function(s) {
          var tr = document.createElement("tr");
          var badgeClass = s.payment_status === "paid" ? "b-paid" : (s.payment_status === "credit_100" ? "b-credit" : (s.payment_status === "partial" ? "b-partial" : "b-unpaid"));
          var badgeText = s.payment_status === "paid" ? ("Оплачено (" + s.payment_percent.toFixed(0) + "%)") : (s.payment_status === "credit_100" ? "Кредит 100%" : (s.payment_status === "partial" ? ("Частково (" + s.payment_percent.toFixed(0) + "%)") : "Не оплачено (0%)"));
          tr.innerHTML =
            "<td><b>" + escapeStr(s.contract_supplement) + "</b><br><span class='badge " + badgeClass + "'>" + badgeText + "</span></td>" +
            "<td>" + escapeStr(s.client) + "<br><span class='meta'>" + escapeStr(s.manager) + "</span></td>" +
            "<td>" + escapeStr(s.lob) + "<br><span class='meta'>" + escapeStr(s.warehouse) + "</span></td>" +
            "<td>" + s.positions_count + " поз. · <b>" + s.total_qty_needed.toFixed(2) + "</b></td>" +
            "<td>" + fmtMoney(s.planned_amount) + " ₴ / " + fmtMoney(s.actual_payment_amount) + " ₴<br><span class='meta'>Зал: " + fmtMoney(s.remaining_payment) + " ₴ (" + s.payment_percent.toFixed(0) + "%) · " + escapeStr(s.contract_terms_label || s.contract_type) + "</span></td>";
          tbody.appendChild(tr);
        });
      }
      document.getElementById("searchInput").addEventListener("input", function(e) {
        renderTable(e.target.value);
      });
      renderTable("");
    })();
  </script>
</body>
</html>`;
}

export function downloadStandaloneHtml(
  view: DashboardComputedView,
  filters: DashboardFilters,
  fetchedAt: string
): void {
  const html = buildStandaloneHtmlReport(view, filters, fetchedAt);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const datePart = new Date().toISOString().slice(0, 10);
  const link = document.createElement("a");
  link.href = url;
  link.download = `analytics-dashboard-${datePart}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
