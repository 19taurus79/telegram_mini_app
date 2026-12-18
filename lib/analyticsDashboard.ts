import {
  dataForOrderByProduct,
  getAllContracts,
  getAllOrdersAndAddresses,
  getAllProductByGuide,
  getCategoryTree,
  getOrdersDetailsById,
  getRemainsForBi,
  getWarehouses,
} from "@/lib/api";
import type {
  AggregatedProductMetric,
  AggregatedSupplementRow,
  AnalyticsDataset,
  AnalyticsOrderLine,
  AvailabilityFilter,
  DashboardComputedView,
  DashboardFilters,
  GroupBreakdownItem,
  ItemAvailabilityStatus,
  MovedParty,
  PaymentStatus,
  ProductStockInfo,
  SupplementAvailabilitySummary,
} from "@/types/analytics";
import type {
  AvailableStock,
  BiOrders,
  BiRemains,
  ClientAddress,
  Contract,
  Order,
  OrdersDetails,
  Product,
} from "@/types/types";

const LOB_PRIORITY = [
  "Насіння",
  "Власне виробництво насіння",
  "ЗЗР",
  "Міндобрива (основні)",
  "Позакореневi добрива",
  "Демо-продукція",
];

const UNKNOWN_LOB = "Без напрямку";
const UNKNOWN_SUBGROUP = "Без підгрупи";
const DETAILS_BATCH_SIZE = 100;

export function normalizeTextKey(value?: string | null): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value?: string | null): boolean {
  return UUID_REGEX.test((value || "").trim());
}

export function cleanText(value?: string | null, fallback = ""): string {
  const trimmed = (value || "").trim();
  return trimmed || fallback;
}

export function parseNumeric(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === "string") {
    const normalized = value.replace(/\s+/g, "").replace(",", ".");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function formatContractTerms(
  contractType: string,
  loanPercentage: number
): string {
  const pct = Math.max(0, Math.min(100, Math.round(loanPercentage * 10) / 10));
  if (pct >= 100) {
    return "Кредит 100%";
  }
  if (pct > 0) {
    const prepayPct = Math.round((100 - pct) * 10) / 10;
    return `Кредит ${pct}% · Передоплата ${prepayPct}%`;
  }
  const cleanType = cleanText(contractType);
  if (!cleanType || cleanType === "Не вказано") {
    return "Не вказано";
  }
  if (cleanType.toLowerCase().includes("передоплат")) {
    return "Передоплата 100%";
  }
  return cleanType;
}

export function computePaymentStatus(
  plannedAmount: number,
  actualPaymentAmount: number,
  loanPercentage: number
): PaymentStatus {
  if (plannedAmount > 0 && actualPaymentAmount >= plannedAmount * 0.9) {
    return "paid";
  }
  if (loanPercentage >= 100) {
    return "credit_100";
  }
  if (actualPaymentAmount > 0) {
    return "partial";
  }
  return "unpaid";
}

export function sortLinesOfBusiness(lobs: Iterable<string>): string[] {
  const unique = Array.from(new Set(Array.from(lobs).map((l) => cleanText(l)).filter(Boolean)));
  return unique.sort((a, b) => {
    const idxA = LOB_PRIORITY.indexOf(a);
    const idxB = LOB_PRIORITY.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b, "uk");
  });
}

function buildProductNameFromDetail(detail: OrdersDetails): string {
  if (detail.product && detail.product.trim() && !isUuid(detail.product)) {
    return detail.product.trim();
  }
  return [detail.nomenclature, detail.party_sign, detail.buying_season]
    .map((p) => (p || "").trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * Unwraps array responses safely in case an endpoint returns a paginated wrapper.
 */
function unwrapArrayResponse<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) {
    return raw as T[];
  }
  if (raw && typeof raw === "object") {
    const obj = raw as { items?: unknown; results?: unknown; data?: unknown };
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.results)) return obj.results as T[];
    if (Array.isArray(obj.data)) return obj.data as T[];
  }
  return [];
}

/**
 * Loads all dashboard data directly from the project's backend APIs without hidden limits.
 */
export async function fetchUniversalAnalyticsDataset(
  initData: string
): Promise<AnalyticsDataset> {
  const [
    contractsRes,
    ordersAndAddressesRes,
    combinedRes,
    remainsRes,
    categoriesRes,
    productsRes,
    warehousesRes,
  ] = await Promise.allSettled([
    getAllContracts(initData),
    getAllOrdersAndAddresses(initData),
    dataForOrderByProduct(),
    getRemainsForBi(),
    getCategoryTree(initData),
    getAllProductByGuide({
      group: null,
      parentGroup: null,
      searchValue: null,
      initData,
    }),
    getWarehouses(initData),
  ]);

  const contracts: Contract[] =
    contractsRes.status === "fulfilled"
      ? unwrapArrayResponse<Contract>(contractsRes.value)
      : [];

  const [rawOrders, rawAddresses]: [Order[], ClientAddress[]] =
    ordersAndAddressesRes.status === "fulfilled"
      ? ordersAndAddressesRes.value
      : [[], []];

  const combined: BiOrders =
    combinedRes.status === "fulfilled" && combinedRes.value
      ? combinedRes.value
      : { missing_but_available: [], missing_and_unavailable: [], internal_transfers: [] };

  const remains: BiRemains | null =
    remainsRes.status === "fulfilled" && remainsRes.value
      ? remainsRes.value
      : null;

  const categories =
    categoriesRes.status === "fulfilled"
      ? unwrapArrayResponse<{ line_of_business: string; parent_element: string }>(
          categoriesRes.value
        )
      : [];

  const allProducts: Product[] =
    productsRes.status === "fulfilled"
      ? unwrapArrayResponse<Product>(productsRes.value)
      : [];

  const warehouseNames: string[] =
    warehousesRes.status === "fulfilled"
      ? unwrapArrayResponse<string>(warehousesRes.value)
      : [];

  // Map contracts by contract_supplement for accurate financial & metadata lookup
  const contractsBySupplement = new Map<string, Contract>();
  contracts.forEach((c) => {
    const key = normalizeTextKey(c.contract_supplement);
    if (key) {
      contractsBySupplement.set(key, c);
    }
  });

  // Map catalog products by normalized product name and by UUID
  const catalogByProductKey = new Map<string, Product>();
  const catalogById = new Map<string, Product>();
  allProducts.forEach((p) => {
    const key = normalizeTextKey(p.product);
    if (key && !catalogByProductKey.has(key)) {
      catalogByProductKey.set(key, p);
    }
    if (p.id) {
      catalogById.set(p.id.trim().toLowerCase(), p);
    }
  });

  // Map addresses by normalized client name
  const addressesByClient: Record<string, ClientAddress> = {};
  rawAddresses.forEach((addr) => {
    const key = normalizeTextKey(addr.client);
    if (key && !addressesByClient[key]) {
      addressesByClient[key] = addr;
    }
  });

  // Map moved_qty and available_stock from /api/combined
  const combinedItems = [
    ...(combined.missing_but_available || []),
    ...(combined.missing_and_unavailable || []),
    ...(combined.internal_transfers || []),
  ];

  const movedQtyByOrderProduct = new Map<string, number>();
  const combinedStockByProduct = new Map<
    string,
    {
      product: string;
      line_of_business: string;
      qty_remain: number;
      available_stock: AvailableStock[];
    }
  >();

  combinedItems.forEach((item) => {
    const prodKey = normalizeTextKey(item.product);
    if (prodKey && !combinedStockByProduct.has(prodKey)) {
      combinedStockByProduct.set(prodKey, {
        product: cleanText(item.product),
        line_of_business: cleanText(item.line_of_business),
        qty_remain: parseNumeric(item.qty_remain),
        available_stock: Array.isArray(item.available_stock) ? item.available_stock : [],
      });
    }
    (item.orders || []).forEach((ord) => {
      const pairKey = `${normalizeTextKey(ord.contract_supplement)}::${normalizeTextKey(
        ord.product || item.product
      )}`;
      const moved = parseNumeric(ord.moved_qty);
      if (moved > 0) {
        movedQtyByOrderProduct.set(pairKey, (movedQtyByOrderProduct.get(pairKey) || 0) + moved);
      }
    });
  });

  // Build unified stockByProduct dictionary using /api/remains + /api/combined + catalog
  const stockByProduct: Record<string, ProductStockInfo> = {};

  const ensureStockEntry = (productName: string, lobHint = "", subgroupHint = ""): ProductStockInfo => {
    const key = normalizeTextKey(productName);
    const catalog = catalogByProductKey.get(key);
    if (!stockByProduct[key]) {
      stockByProduct[key] = {
        product: cleanText(productName),
        product_id: catalog?.id || null,
        line_of_business: cleanText(lobHint || catalog?.line_of_business, UNKNOWN_LOB),
        parent_element: cleanText(subgroupHint || catalog?.parent_element, UNKNOWN_SUBGROUP),
        remain_buh: 0,
        remain_skl: 0,
        available_stock: [],
        available_other_total: 0,
      };
    } else {
      if (!stockByProduct[key].product_id && catalog?.id) {
        stockByProduct[key].product_id = catalog.id;
      }
      if (stockByProduct[key].line_of_business === UNKNOWN_LOB && (lobHint || catalog?.line_of_business)) {
        stockByProduct[key].line_of_business = cleanText(lobHint || catalog?.line_of_business, UNKNOWN_LOB);
      }
      if (stockByProduct[key].parent_element === UNKNOWN_SUBGROUP && (subgroupHint || catalog?.parent_element)) {
        stockByProduct[key].parent_element = cleanText(subgroupHint || catalog?.parent_element, UNKNOWN_SUBGROUP);
      }
    }
    return stockByProduct[key];
  };

  (remains?.remains_total || []).forEach((rem) => {
    if (!rem.product) return;
    const entry = ensureStockEntry(rem.product);
    entry.remain_buh = parseNumeric(rem.buh);
    entry.remain_skl = parseNumeric(rem.skl);
  });

  combinedStockByProduct.forEach((comb) => {
    if (!comb.product) return;
    const entry = ensureStockEntry(comb.product, comb.line_of_business);
    if (entry.remain_buh === 0 && comb.qty_remain > 0) {
      entry.remain_buh = comb.qty_remain;
    }
    if (comb.available_stock.length > 0) {
      entry.available_stock = comb.available_stock;
      entry.available_other_total = comb.available_stock.reduce(
        (sum, s) => sum + Math.max(0, parseNumeric(s.available)),
        0
      );
    }
  });

  // Track which supplements already have rows from /get_all_orders_and_address
  const coveredSupplements = new Set<string>();
  const lines: AnalyticsOrderLine[] = [];

  rawOrders.forEach((ord, index) => {
    const supplement = cleanText(ord.contract_supplement);
    const rawProduct = cleanText(ord.product);
    const rawIsUuid = isUuid(rawProduct);
    const catalogByUuid = rawIsUuid
      ? catalogById.get(rawProduct.toLowerCase())
      : undefined;
    const builtName = [ord.nomenclature, ord.party_sign, ord.buying_season]
      .map((p) => cleanText(p))
      .filter(Boolean)
      .join(" ");
    const nomName = cleanText(ord.nomenclature);

    const candidateNames = [
      catalogByUuid?.product ? cleanText(catalogByUuid.product) : "",
      builtName,
      nomName,
      rawIsUuid ? "" : rawProduct,
    ].filter(Boolean);

    const matchedStockName = candidateNames.find(
      (name) => Boolean(stockByProduct[normalizeTextKey(name)])
    );
    const productName = matchedStockName || candidateNames[0] || rawProduct;
    if (!supplement || !productName) return;

    const suppKey = normalizeTextKey(supplement);
    coveredSupplements.add(suppKey);

    const contract = contractsBySupplement.get(suppKey);
    const prodKey = normalizeTextKey(productName);
    const catalog = catalogByUuid || catalogByProductKey.get(prodKey);

    const qtyDifferent = parseNumeric(ord.different);
    const qtyPlan = parseNumeric(ord.plan);
    const qtyFact = parseNumeric(ord.fact);
    const qtyNeeded = qtyDifferent > 0 ? qtyDifferent : Math.max(0, qtyPlan - qtyFact);
    if (qtyNeeded <= 0) return;

    const lineOfBusiness = cleanText(
      ord.line_of_business || contract?.line_of_business || catalog?.line_of_business,
      UNKNOWN_LOB
    );
    const parentElement = cleanText(
      ord.parent_element || catalog?.parent_element,
      UNKNOWN_SUBGROUP
    );

    ensureStockEntry(productName, lineOfBusiness, parentElement);

    const plannedAmount = parseNumeric(contract?.planned_amount ?? ord.planned_amount);
    const actualPaymentAmount = parseNumeric(
      contract?.actual_payment_amount ?? ord.actual_payment_amount
    );
    const loanPercentage = parseNumeric(contract?.loan_percentage ?? ord.loan_percentage);
    const contractType = cleanText(contract?.contract_type ?? ord.contract_type, "Не вказано");
    const movedQty = movedQtyByOrderProduct.get(`${suppKey}::${prodKey}`) || 0;

    lines.push({
      id: `${supplement}::${prodKey}::${ord.id || index}`,
      contract_supplement: supplement,
      client: cleanText(ord.client || contract?.client, "Невідомий клієнт"),
      manager: cleanText(ord.manager || contract?.manager, "Не вказано"),
      division: cleanText(ord.division),
      line_of_business: lineOfBusiness,
      parent_element: parentElement,
      product: productName,
      product_id: catalog?.id || (rawIsUuid ? rawProduct : null),
      nomenclature: cleanText(ord.nomenclature, productName),
      party_sign: cleanText(ord.party_sign),
      buying_season: cleanText(ord.buying_season),
      shipping_warehouse: cleanText(ord.shipping_warehouse || contract?.shipping_warehouse, "Не вказано"),
      document_status: cleanText(ord.document_status || contract?.document_status, "—"),
      delivery_status: cleanText(ord.delivery_status || contract?.delivery_status, "—"),
      period: cleanText(ord.period),
      qty_plan: qtyPlan,
      qty_fact: qtyFact,
      qty_needed: qtyNeeded,
      moved_qty: movedQty,
      contract_type: contractType,
      loan_percentage: loanPercentage,
      planned_amount: plannedAmount,
      actual_payment_amount: actualPaymentAmount,
      payment_status: computePaymentStatus(plannedAmount, actualPaymentAmount, loanPercentage),
    });
  });

  // Check if any contracts from /data/all_contracts were missing in /get_all_orders_and_address
  const missingSupplements = contracts
    .map((c) => cleanText(c.contract_supplement))
    .filter((supp) => supp && !coveredSupplements.has(normalizeTextKey(supp)));

  let enrichedBatchesCount = 0;

  // Fetch missing supplement details in batches of 100 so no records are dropped
  if (missingSupplements.length > 0 && initData) {
    for (let i = 0; i < missingSupplements.length; i += DETAILS_BATCH_SIZE) {
      const batch = missingSupplements.slice(i, i + DETAILS_BATCH_SIZE);
      enrichedBatchesCount += 1;
      try {
        const batchDetails = await getOrdersDetailsById({ orderId: batch, initData });
        batchDetails.forEach((det, idx) => {
          const supplement = cleanText(det.contract_supplement);
          const productName = buildProductNameFromDetail(det);
          if (!supplement || !productName) return;

          const suppKey = normalizeTextKey(supplement);
          coveredSupplements.add(suppKey);
          const contract = contractsBySupplement.get(suppKey);
          const prodKey = normalizeTextKey(productName);
          const catalog = catalogByProductKey.get(prodKey);

          const qtyNeeded = parseNumeric(det.different);
          if (qtyNeeded <= 0) return;

          const lineOfBusiness = cleanText(
            det.line_of_business || contract?.line_of_business || catalog?.line_of_business,
            UNKNOWN_LOB
          );
          const parentElement = cleanText(catalog?.parent_element, UNKNOWN_SUBGROUP);

          const stockEntry = ensureStockEntry(productName, lineOfBusiness, parentElement);
          if (stockEntry.remain_buh === 0 && parseNumeric(det.buh) > 0) {
            stockEntry.remain_buh = parseNumeric(det.buh);
          }
          if (stockEntry.remain_skl === 0 && parseNumeric(det.skl) > 0) {
            stockEntry.remain_skl = parseNumeric(det.skl);
          }

          const plannedAmount = parseNumeric(contract?.planned_amount ?? det.planned_amount);
          const actualPaymentAmount = parseNumeric(
            contract?.actual_payment_amount ?? det.actual_payment_amount
          );
          const loanPercentage = parseNumeric(contract?.loan_percentage ?? det.loan_percentage);
          const contractType = cleanText(contract?.contract_type ?? det.contract_type, "Не вказано");
          const movedParties: MovedParty[] = (det.parties || [])
            .map((p) => ({
              party: cleanText(p.party),
              moved_q: parseNumeric(p.moved_q),
            }))
            .filter((p) => Boolean(p.party) && p.moved_q > 0);
          const partiesMoved = movedParties.reduce((sum, p) => sum + p.moved_q, 0);

          lines.push({
            id: `${supplement}::${prodKey}::batch-${i}-${idx}`,
            contract_supplement: supplement,
            client: cleanText(det.client || contract?.client, "Невідомий клієнт"),
            manager: cleanText(det.manager || contract?.manager, "Не вказано"),
            division: "",
            line_of_business: lineOfBusiness,
            parent_element: parentElement,
            product: productName,
            product_id: catalog?.id || null,
            nomenclature: cleanText(det.nomenclature, productName),
            party_sign: cleanText(det.party_sign),
            buying_season: cleanText(det.buying_season),
            shipping_warehouse: cleanText(
              det.shipping_warehouse || contract?.shipping_warehouse,
              "Не вказано"
            ),
            document_status: cleanText(det.document_status || contract?.document_status, "—"),
            delivery_status: cleanText(det.delivery_status || contract?.delivery_status, "—"),
            period: "",
            qty_plan: qtyNeeded,
            qty_fact: 0,
            qty_needed: qtyNeeded,
            moved_qty: partiesMoved,
            parties: movedParties,
            contract_type: contractType,
            loan_percentage: loanPercentage,
            planned_amount: plannedAmount,
            actual_payment_amount: actualPaymentAmount,
            payment_status: computePaymentStatus(
              plannedAmount,
              actualPaymentAmount,
              loanPercentage
            ),
          });
        });
      } catch (err) {
        console.warn("Batch fetch /data/details_for_orders/batch failed:", err);
      }
    }
  }

  // Enrich lines that have moved_qty > 0 but no party breakdown yet
  const movedSuppsWithoutParties = Array.from(
    new Set(
      lines
        .filter((l) => l.moved_qty > 0 && (!l.parties || l.parties.length === 0))
        .map((l) => l.contract_supplement)
        .filter(Boolean)
    )
  );
  if (movedSuppsWithoutParties.length > 0 && initData) {
    const partiesBySuppProd = new Map<string, MovedParty[]>();
    for (let i = 0; i < movedSuppsWithoutParties.length; i += DETAILS_BATCH_SIZE) {
      const batch = movedSuppsWithoutParties.slice(i, i + DETAILS_BATCH_SIZE);
      try {
        const batchDetails = await getOrdersDetailsById({ orderId: batch, initData });
        batchDetails.forEach((det) => {
          const suppKey = normalizeTextKey(det.contract_supplement);
          const prodKey = normalizeTextKey(buildProductNameFromDetail(det));
          if (!suppKey || !prodKey) return;
          const movedParties: MovedParty[] = (det.parties || [])
            .map((p) => ({
              party: cleanText(p.party),
              moved_q: parseNumeric(p.moved_q),
            }))
            .filter((p) => Boolean(p.party) && p.moved_q > 0);
          if (movedParties.length > 0) {
            partiesBySuppProd.set(`${suppKey}::${prodKey}`, movedParties);
          }
        });
      } catch (err) {
        console.warn("Batch fetch moved parties failed:", err);
      }
    }
    if (partiesBySuppProd.size > 0) {
      lines.forEach((line) => {
        if (line.moved_qty > 0 && (!line.parties || line.parties.length === 0)) {
          const key = `${normalizeTextKey(line.contract_supplement)}::${normalizeTextKey(line.product)}`;
          const found = partiesBySuppProd.get(key);
          if (found) {
            line.parties = found;
          }
        }
      });
    }
  }

  // Fallback: if /get_all_orders_and_address and batch details both returned empty, populate from /api/combined
  if (lines.length === 0 && combinedItems.length > 0) {
    combinedItems.forEach((item) => {
      const prodName = cleanText(item.product);
      const prodKey = normalizeTextKey(prodName);
      const catalog = catalogByProductKey.get(prodKey);
      const lob = cleanText(item.line_of_business || catalog?.line_of_business, UNKNOWN_LOB);
      const parent = cleanText(catalog?.parent_element, UNKNOWN_SUBGROUP);

      (item.orders || []).forEach((ord, idx) => {
        const supplement = cleanText(ord.contract_supplement);
        const qtyNeeded = parseNumeric(ord.qty);
        if (!supplement || qtyNeeded <= 0) return;

        const suppKey = normalizeTextKey(supplement);
        const contract = contractsBySupplement.get(suppKey);
        const plannedAmount = parseNumeric(contract?.planned_amount);
        const actualPaymentAmount = parseNumeric(contract?.actual_payment_amount);
        const loanPercentage = parseNumeric(contract?.loan_percentage);
        const contractType = cleanText(contract?.contract_type, "Не вказано");

        lines.push({
          id: `${supplement}::${prodKey}::comb-${idx}`,
          contract_supplement: supplement,
          client: cleanText(ord.client || contract?.client, "Невідомий клієнт"),
          manager: cleanText(ord.manager || contract?.manager, "Не вказано"),
          division: cleanText(ord.division),
          line_of_business: lob,
          parent_element: parent,
          product: prodName,
          product_id: catalog?.id || null,
          nomenclature: prodName,
          party_sign: "",
          buying_season: "",
          shipping_warehouse: cleanText(
            ord.shipping_warehouse || contract?.shipping_warehouse,
            "Не вказано"
          ),
          document_status: cleanText(ord.document_status || contract?.document_status, "—"),
          delivery_status: cleanText(ord.delivery_status || contract?.delivery_status, "—"),
          period: cleanText(ord.period),
          qty_plan: qtyNeeded,
          qty_fact: 0,
          qty_needed: qtyNeeded,
          moved_qty: parseNumeric(ord.moved_qty),
          contract_type: contractType,
          loan_percentage: loanPercentage,
          planned_amount: plannedAmount,
          actual_payment_amount: actualPaymentAmount,
          payment_status: computePaymentStatus(
            plannedAmount,
            actualPaymentAmount,
            loanPercentage
          ),
        });
      });
    });
  }

  // Build dynamic dictionaries across actual data + category tree
  const lobSet = new Set<string>();
  const subgroupsByLobMap = new Map<string, Set<string>>();
  const allSubgroupsSet = new Set<string>();
  const warehousesSet = new Set<string>(warehouseNames.map((w) => cleanText(w)).filter(Boolean));
  const contractTypesSet = new Set<string>();
  const managersSet = new Set<string>();

  categories.forEach((cat) => {
    const lob = cleanText(cat.line_of_business);
    const sub = cleanText(cat.parent_element);
    if (lob) {
      lobSet.add(lob);
      if (!subgroupsByLobMap.has(lob)) {
        subgroupsByLobMap.set(lob, new Set());
      }
      if (sub) {
        subgroupsByLobMap.get(lob)!.add(sub);
        allSubgroupsSet.add(sub);
      }
    }
  });

  lines.forEach((line) => {
    if (line.line_of_business && line.line_of_business !== UNKNOWN_LOB) {
      lobSet.add(line.line_of_business);
      if (!subgroupsByLobMap.has(line.line_of_business)) {
        subgroupsByLobMap.set(line.line_of_business, new Set());
      }
      if (line.parent_element && line.parent_element !== UNKNOWN_SUBGROUP) {
        subgroupsByLobMap.get(line.line_of_business)!.add(line.parent_element);
      }
    }
    if (line.parent_element && line.parent_element !== UNKNOWN_SUBGROUP) {
      allSubgroupsSet.add(line.parent_element);
    }
    if (line.shipping_warehouse && line.shipping_warehouse !== "Не вказано") {
      warehousesSet.add(line.shipping_warehouse);
    }
    if (line.contract_type && line.contract_type !== "Не вказано") {
      contractTypesSet.add(line.contract_type);
    }
    if (line.manager && line.manager !== "Не вказано") {
      managersSet.add(line.manager);
    }
  });

  Object.values(stockByProduct).forEach((s) => {
    s.available_stock.forEach((av) => {
      const wh = cleanText(av.warehouse);
      if (wh) warehousesSet.add(wh);
    });
  });

  const subgroupsByLob: Record<string, string[]> = {};
  subgroupsByLobMap.forEach((subs, lob) => {
    subgroupsByLob[lob] = Array.from(subs).sort((a, b) => a.localeCompare(b, "uk"));
  });

  return {
    fetchedAt: new Date().toISOString(),
    lines,
    stockByProduct,
    linesOfBusiness: sortLinesOfBusiness(lobSet),
    subgroupsByLob,
    allSubgroups: Array.from(allSubgroupsSet).sort((a, b) => a.localeCompare(b, "uk")),
    warehouses: Array.from(warehousesSet).sort((a, b) => a.localeCompare(b, "uk")),
    contractTypes: Array.from(contractTypesSet).sort((a, b) => a.localeCompare(b, "uk")),
    managers: Array.from(managersSet).sort((a, b) => a.localeCompare(b, "uk")),
    addressesByClient,
    dataCoverage: {
      contractsTotal: contracts.length,
      orderLinesTotal: lines.length,
      productsWithStockTotal: Object.keys(stockByProduct).length,
      enrichedBatchesCount,
    },
  };
}

export const INITIAL_FILTERS: DashboardFilters = {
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

function matchesAvailabilityFilter(
  status: ItemAvailabilityStatus,
  filter: AvailabilityFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "in_stock_or_other") {
    return status === "in_stock" || status === "other_warehouses";
  }
  return status === "deficit";
}

function getLineBreakdownKey(line: AnalyticsOrderLine, selectedLob: string): string {
  if (selectedLob === "ALL") {
    return line.line_of_business || UNKNOWN_LOB;
  }
  return line.parent_element || UNKNOWN_SUBGROUP;
}

/**
 * Computes consistent KPIs, product aggregations, supplement rows, and filter options
 * from the loaded dataset and active filters.
 */
export function computeDashboardView(
  dataset: AnalyticsDataset,
  filters: DashboardFilters
): DashboardComputedView {
  const searchQuery = normalizeTextKey(filters.search);

  // 1. Apply non-LOB filters first to compute accurate LoB tab counters
  const linesMatchingSecondaryExceptLob = dataset.lines.filter((line) => {
    if (filters.documentStatus !== "ALL" && line.document_status !== filters.documentStatus) {
      return false;
    }
    if (filters.paymentStatus !== "ALL" && line.payment_status !== filters.paymentStatus) {
      return false;
    }
    if (filters.contractType !== "ALL" && line.contract_type !== filters.contractType) {
      return false;
    }
    if (filters.manager !== "ALL" && line.manager !== filters.manager) {
      return false;
    }
    if (filters.warehouse !== "ALL") {
      const stock = dataset.stockByProduct[normalizeTextKey(line.product)];
      const matchesShippingWh = line.shipping_warehouse === filters.warehouse;
      const matchesStockWh =
        stock?.available_stock.some(
          (s) => s.warehouse === filters.warehouse && parseNumeric(s.available) > 0
        ) ?? false;
      if (!matchesShippingWh && !matchesStockWh) {
        return false;
      }
    }
    if (searchQuery) {
      const haystack = [
        line.product,
        line.nomenclature,
        line.client,
        line.contract_supplement,
        line.manager,
        line.parent_element,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(searchQuery)) {
        return false;
      }
    }
    return true;
  });

  // Compute LoB counters
  const lobCounterMap = new Map<
    string,
    { supplements: Set<string>; positions: Set<string>; plannedBySupp: Map<string, number> }
  >();
  dataset.linesOfBusiness.forEach((lob) => {
    lobCounterMap.set(lob, {
      supplements: new Set(),
      positions: new Set(),
      plannedBySupp: new Map(),
    });
  });

  linesMatchingSecondaryExceptLob.forEach((line) => {
    if (!lobCounterMap.has(line.line_of_business)) {
      lobCounterMap.set(line.line_of_business, {
        supplements: new Set(),
        positions: new Set(),
        plannedBySupp: new Map(),
      });
    }
    const bucket = lobCounterMap.get(line.line_of_business)!;
    bucket.supplements.add(line.contract_supplement);
    bucket.positions.add(normalizeTextKey(line.product));
    if (!bucket.plannedBySupp.has(line.contract_supplement)) {
      bucket.plannedBySupp.set(line.contract_supplement, line.planned_amount);
    }
  });

  const lobCounters = sortLinesOfBusiness(lobCounterMap.keys()).map((name) => {
    const bucket = lobCounterMap.get(name)!;
    let plannedAmount = 0;
    bucket.plannedBySupp.forEach((val) => {
      plannedAmount += val;
    });
    return {
      name,
      supplementsCount: bucket.supplements.size,
      positionsCount: bucket.positions.size,
      plannedAmount,
    };
  });

  // 2. Apply LoB filter + subgroup filter
  const linesInLob = linesMatchingSecondaryExceptLob.filter((line) => {
    if (filters.lineOfBusiness !== "ALL" && line.line_of_business !== filters.lineOfBusiness) {
      return false;
    }
    return true;
  });

  // Compute dynamic dropdown options scoped to the selected LoB (and full dataset for stability)
  const subgroupsSet = new Set<string>();
  const documentStatusesSet = new Set<string>();
  const warehousesSet = new Set<string>();
  const contractTypesSet = new Set<string>();
  const managersSet = new Set<string>();

  dataset.lines.forEach((line) => {
    if (filters.lineOfBusiness !== "ALL" && line.line_of_business !== filters.lineOfBusiness) {
      return;
    }
    if (line.parent_element && line.parent_element !== UNKNOWN_SUBGROUP) {
      subgroupsSet.add(line.parent_element);
    }
    if (line.document_status && line.document_status !== "—") {
      documentStatusesSet.add(line.document_status);
    }
    if (line.shipping_warehouse && line.shipping_warehouse !== "Не вказано") {
      warehousesSet.add(line.shipping_warehouse);
    }
    if (line.contract_type && line.contract_type !== "Не вказано") {
      contractTypesSet.add(line.contract_type);
    }
    if (line.manager && line.manager !== "Не вказано") {
      managersSet.add(line.manager);
    }
    const stock = dataset.stockByProduct[normalizeTextKey(line.product)];
    stock?.available_stock.forEach((av) => {
      if (av.warehouse && parseNumeric(av.available) > 0) {
        warehousesSet.add(av.warehouse);
      }
    });
  });

  const linesAfterSubgroup = linesInLob.filter((line) => {
    if (filters.subgroup !== "ALL" && line.parent_element !== filters.subgroup) {
      return false;
    }
    return true;
  });

  // 3. Aggregate products on linesAfterSubgroup to determine each product's exact availability status
  const baseProductMap = new Map<
    string,
    {
      product: string;
      product_id: string | null;
      line_of_business: string;
      parent_element: string;
      qty_needed: number;
      moved_qty: number;
      supplements: Set<string>;
      clients: Set<string>;
    }
  >();

  linesAfterSubgroup.forEach((line) => {
    const key = normalizeTextKey(line.product);
    if (!baseProductMap.has(key)) {
      baseProductMap.set(key, {
        product: line.product,
        product_id: line.product_id,
        line_of_business: line.line_of_business,
        parent_element: line.parent_element,
        qty_needed: 0,
        moved_qty: 0,
        supplements: new Set(),
        clients: new Set(),
      });
    }
    const agg = baseProductMap.get(key)!;
    agg.qty_needed += line.qty_needed;
    agg.moved_qty += line.moved_qty;
    agg.supplements.add(line.contract_supplement);
    agg.clients.add(line.client);
  });

  const productAvailabilityMap = new Map<string, ItemAvailabilityStatus>();
  const aggregatedProductsAll: AggregatedProductMetric[] = [];

  baseProductMap.forEach((agg, key) => {
    const stock = dataset.stockByProduct[key];
    const remainBuh = stock?.remain_buh || 0;
    const remainSkl = stock?.remain_skl || 0;
    const availableStockList = stock?.available_stock || [];
    const availableOtherTotal = stock?.available_other_total || 0;

    const coveredByOur = Math.min(agg.qty_needed, remainBuh);
    const missingOur = Math.max(0, agg.qty_needed - remainBuh);
    const coveredByOther = Math.min(missingOur, availableOtherTotal);
    const deficitQty = Math.max(0, missingOur - availableOtherTotal);

    let availability: ItemAvailabilityStatus = "in_stock";
    if (missingOur <= 0) {
      availability = "in_stock";
    } else if (availableOtherTotal > 0) {
      availability = "other_warehouses";
    } else {
      availability = "deficit";
    }

    productAvailabilityMap.set(key, availability);

    aggregatedProductsAll.push({
      product: agg.product,
      product_id: agg.product_id,
      line_of_business: agg.line_of_business,
      parent_element: agg.parent_element,
      qty_needed: agg.qty_needed,
      moved_qty: agg.moved_qty,
      remain_buh: remainBuh,
      remain_skl: remainSkl,
      covered_by_our_stock: coveredByOur,
      available_other_total: availableOtherTotal,
      covered_by_other_stock: coveredByOther,
      deficit_qty: deficitQty,
      availability,
      available_stock: availableStockList,
      supplements_count: agg.supplements.size,
      clients_count: agg.clients.size,
    });
  });

  // 4. Filter by availability switch & clicked chart product
  const finalLines = linesAfterSubgroup.filter((line) => {
    const prodKey = normalizeTextKey(line.product);
    const status = productAvailabilityMap.get(prodKey) || "deficit";
    if (!matchesAvailabilityFilter(status, filters.availability)) {
      return false;
    }
    if (
      filters.selectedProduct &&
      normalizeTextKey(filters.selectedProduct) !== prodKey
    ) {
      return false;
    }
    return true;
  });

  const visibleProducts = aggregatedProductsAll
    .filter((p) => {
      if (!matchesAvailabilityFilter(p.availability, filters.availability)) {
        return false;
      }
      if (
        filters.selectedProduct &&
        normalizeTextKey(filters.selectedProduct) !== normalizeTextKey(p.product)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.qty_needed - a.qty_needed);

  // 5. Aggregate supplements (one row = one contract_supplement)
  const supplementMap = new Map<string, AnalyticsOrderLine[]>();
  finalLines.forEach((line) => {
    const key = normalizeTextKey(line.contract_supplement);
    if (!supplementMap.has(key)) {
      supplementMap.set(key, []);
    }
    supplementMap.get(key)!.push(line);
  });

  const supplements: AggregatedSupplementRow[] = [];
  const uniqueClientsSet = new Set<string>();
  const contractTypeMap = new Map<string, { count: number; planned_amount: number }>();
  const managerMap = new Map<string, { count: number; planned_amount: number }>();

  let totalPlannedAmount = 0;
  let totalActualPaidAmount = 0;
  let totalRemainingAmount = 0;
  let totalCreditCoveredAmount = 0;
  let totalPrepaymentRequiredAmount = 0;
  let totalPrepaymentRemainingAmount = 0;

  supplementMap.forEach((suppLines) => {
    const first = suppLines[0];
    uniqueClientsSet.add(first.client);

    const planned = first.planned_amount;
    const paid = first.actual_payment_amount;
    const loanPct = Math.max(0, Math.min(100, first.loan_percentage));
    const isCredit100 = loanPct >= 100;
    const remaining = Math.max(0, planned - paid);
    const creditCovered = planned * (loanPct / 100);
    const prepayRequired = Math.max(0, planned - creditCovered);
    const prepayRemaining = Math.max(0, prepayRequired - paid);
    const paymentPercent = planned > 0 ? Math.min(100, (paid / planned) * 100) : 0;

    totalPlannedAmount += planned;
    totalActualPaidAmount += paid;
    totalRemainingAmount += remaining;
    totalCreditCoveredAmount += creditCovered;
    totalPrepaymentRequiredAmount += prepayRequired;
    totalPrepaymentRemainingAmount += prepayRemaining;

    const ct = first.contract_type || "Не вказано";
    const termsLabel = formatContractTerms(ct, loanPct);
    const ctBucket = contractTypeMap.get(termsLabel) || { count: 0, planned_amount: 0 };
    ctBucket.count += 1;
    ctBucket.planned_amount += planned;
    contractTypeMap.set(termsLabel, ctBucket);

    const mgr = first.manager || "Не вказано";
    const mgrBucket = managerMap.get(mgr) || { count: 0, planned_amount: 0 };
    mgrBucket.count += 1;
    mgrBucket.planned_amount += planned;
    managerMap.set(mgr, mgrBucket);

    let inStockPos = 0;
    let otherWhPos = 0;
    let deficitPos = 0;
    let totalQtyNeeded = 0;
    let totalQtyMoved = 0;

    const lobSetInSupp = new Set<string>();
    const otherWhMap = new Map<string, AvailableStock>();
    const movedPartiesMap = new Map<string, number>();

    suppLines.forEach((line) => {
      totalQtyNeeded += line.qty_needed;
      totalQtyMoved += line.moved_qty;
      (line.parties || []).forEach((p) => {
        if (p.party && p.moved_q > 0) {
          movedPartiesMap.set(p.party, (movedPartiesMap.get(p.party) || 0) + p.moved_q);
        }
      });
      lobSetInSupp.add(line.line_of_business);
      const prodKey = normalizeTextKey(line.product);
      const st = productAvailabilityMap.get(prodKey) || "deficit";
      if (st === "in_stock") inStockPos += 1;
      else if (st === "other_warehouses") otherWhPos += 1;
      else deficitPos += 1;

      const stockInfo = dataset.stockByProduct[prodKey];
      (stockInfo?.available_stock || []).forEach((av) => {
        const availQty = parseNumeric(av.available);
        if (availQty <= 0) return;
        const whKey = `${cleanText(av.division)}::${cleanText(av.warehouse)}`;
        const existing = otherWhMap.get(whKey);
        if (existing) {
          existing.available += availQty;
        } else {
          otherWhMap.set(whKey, {
            division: cleanText(av.division, "Інший підрозділ"),
            warehouse: cleanText(av.warehouse, "Склад"),
            available: availQty,
          });
        }
      });
    });

    const otherWarehousesSummary = Array.from(otherWhMap.values()).sort(
      (a, b) => b.available - a.available
    );

    let availabilitySummary: SupplementAvailabilitySummary = "in_stock";
    if (deficitPos === suppLines.length) {
      availabilitySummary = "deficit";
    } else if (deficitPos > 0) {
      availabilitySummary = "partial_deficit";
    } else if (otherWhPos > 0) {
      availabilitySummary = "other_warehouses";
    }

    const movedPartiesSummary: MovedParty[] = Array.from(movedPartiesMap.entries())
      .map(([party, moved_q]) => ({ party, moved_q }))
      .sort((a, b) => b.moved_q - a.moved_q);

    supplements.push({
      contract_supplement: first.contract_supplement,
      client: first.client,
      manager: first.manager,
      line_of_business: Array.from(lobSetInSupp).join(", "),
      shipping_warehouse: first.shipping_warehouse,
      document_status: first.document_status,
      delivery_status: first.delivery_status,
      contract_type: ct,
      contract_terms_label: termsLabel,
      loan_percentage: loanPct,
      is_credit_100: isCredit100,
      planned_amount: planned,
      actual_payment_amount: paid,
      remaining_payment: remaining,
      prepayment_required_amount: prepayRequired,
      prepayment_remaining_amount: prepayRemaining,
      payment_percent: paymentPercent,
      payment_status: first.payment_status,
      positions_count: suppLines.length,
      total_qty_needed: totalQtyNeeded,
      total_qty_moved: totalQtyMoved,
      moved_parties: movedPartiesSummary,
      availability_summary: availabilitySummary,
      in_stock_positions: inStockPos,
      other_warehouse_positions: otherWhPos,
      deficit_positions: deficitPos,
      other_warehouses_summary: otherWarehousesSummary,
      lines: suppLines,
    });
  });

  supplements.sort((a, b) => b.planned_amount - a.planned_amount || b.total_qty_needed - a.total_qty_needed);

  // 6. Compute strictly consistent KPI breakdowns (hide zero rows)
  const volumeGroupMap = new Map<string, GroupBreakdownItem>();
  finalLines.forEach((line) => {
    const groupKey = getLineBreakdownKey(line, filters.lineOfBusiness);
    const current = volumeGroupMap.get(groupKey) || {
      name: groupKey,
      qty_needed: 0,
      planned_amount: 0,
      positions_count: 0,
      in_stock_or_other_count: 0,
      deficit_count: 0,
    };
    current.qty_needed += line.qty_needed;
    volumeGroupMap.set(groupKey, current);
  });

  // Populate position counts in group breakdown from visibleProducts so sums === totalPositionsCount
  const availabilityGroupMap = new Map<string, GroupBreakdownItem>();
  let inStockCount = 0;
  let otherWarehousesCount = 0;
  let deficitCount = 0;

  visibleProducts.forEach((prod) => {
    if (prod.availability === "in_stock") inStockCount += 1;
    else if (prod.availability === "other_warehouses") otherWarehousesCount += 1;
    else deficitCount += 1;

    const groupKey =
      filters.lineOfBusiness === "ALL"
        ? prod.line_of_business || UNKNOWN_LOB
        : prod.parent_element || UNKNOWN_SUBGROUP;

    const current = availabilityGroupMap.get(groupKey) || {
      name: groupKey,
      qty_needed: 0,
      planned_amount: 0,
      positions_count: 0,
      in_stock_or_other_count: 0,
      deficit_count: 0,
    };
    current.qty_needed += prod.qty_needed;
    current.positions_count += 1;
    if (prod.availability === "deficit") {
      current.deficit_count += 1;
    } else {
      current.in_stock_or_other_count += 1;
    }
    availabilityGroupMap.set(groupKey, current);
  });

  const volumeBreakdownByGroup = Array.from(volumeGroupMap.values())
    .filter((item) => item.qty_needed > 0)
    .sort((a, b) => b.qty_needed - a.qty_needed);

  const availabilityBreakdownByGroup = Array.from(availabilityGroupMap.values())
    .filter((item) => item.positions_count > 0)
    .sort((a, b) => b.positions_count - a.positions_count);

  const contractTypeBreakdown = Array.from(contractTypeMap.entries())
    .map(([name, val]) => ({
      name,
      count: val.count,
      planned_amount: val.planned_amount,
    }))
    .filter((item) => item.count > 0 && item.planned_amount >= 0)
    .sort((a, b) => b.planned_amount - a.planned_amount);

  const managerBreakdown = Array.from(managerMap.entries())
    .map(([name, val]) => ({
      name,
      count: val.count,
      planned_amount: val.planned_amount,
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || b.planned_amount - a.planned_amount);

  const totalQtyNeeded = visibleProducts.reduce((sum, p) => sum + p.qty_needed, 0);
  const paymentPercent =
    totalPlannedAmount > 0 ? Math.min(100, (totalActualPaidAmount / totalPlannedAmount) * 100) : 0;

  return {
    kpis: {
      activeSupplementsCount: supplements.length,
      uniqueClientsCount: uniqueClientsSet.size,
      totalPositionsCount: visibleProducts.length,
      totalQtyNeeded,
      totalPlannedAmount,
      totalActualPaidAmount,
      remainingPaymentAmount: totalRemainingAmount,
      creditCoveredAmount: totalCreditCoveredAmount,
      prepaymentRequiredAmount: totalPrepaymentRequiredAmount,
      prepaymentRemainingAmount: totalPrepaymentRemainingAmount,
      paymentPercent,
      inStockCount,
      otherWarehousesCount,
      availableOrOtherCount: inStockCount + otherWarehousesCount,
      deficitCount,
      volumeBreakdownByGroup,
      managerBreakdown,
      contractTypeBreakdown,
      availabilityBreakdownByGroup,
    },
    products: visibleProducts,
    supplements,
    lobCounters,
    availableSubgroups: Array.from(subgroupsSet).sort((a, b) => a.localeCompare(b, "uk")),
    availableDocumentStatuses: Array.from(documentStatusesSet).sort((a, b) =>
      a.localeCompare(b, "uk")
    ),
    availableWarehouses: Array.from(warehousesSet).sort((a, b) => a.localeCompare(b, "uk")),
    availableContractTypes: Array.from(contractTypesSet).sort((a, b) => a.localeCompare(b, "uk")),
    availableManagers: Array.from(managersSet).sort((a, b) => a.localeCompare(b, "uk")),
  };
}
