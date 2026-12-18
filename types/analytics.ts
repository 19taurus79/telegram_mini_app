import type { AvailableStock, ClientAddress } from "./types";

export type PaymentStatus = "paid" | "credit_100" | "partial" | "unpaid";

export type AvailabilityFilter = "all" | "in_stock_or_other" | "deficit";

export type ItemAvailabilityStatus = "in_stock" | "other_warehouses" | "deficit";

export type SupplementAvailabilitySummary =
  | "in_stock"
  | "other_warehouses"
  | "partial_deficit"
  | "deficit";

export interface MovedParty {
  party: string;
  moved_q: number;
}

export interface AnalyticsOrderLine {
  id: string;
  contract_supplement: string;
  client: string;
  manager: string;
  division: string;
  line_of_business: string;
  parent_element: string;
  product: string;
  product_id: string | null;
  nomenclature: string;
  party_sign: string;
  buying_season: string;
  shipping_warehouse: string;
  document_status: string;
  delivery_status: string;
  period: string;
  qty_plan: number;
  qty_fact: number;
  qty_needed: number;
  moved_qty: number;
  parties?: MovedParty[];
  contract_type: string;
  loan_percentage: number;
  planned_amount: number;
  actual_payment_amount: number;
  payment_status: PaymentStatus;
}

export interface ProductStockInfo {
  product: string;
  product_id: string | null;
  line_of_business: string;
  parent_element: string;
  remain_buh: number;
  remain_skl: number;
  available_stock: AvailableStock[];
  available_other_total: number;
}

export interface AnalyticsDataset {
  fetchedAt: string;
  lines: AnalyticsOrderLine[];
  stockByProduct: Record<string, ProductStockInfo>;
  linesOfBusiness: string[];
  subgroupsByLob: Record<string, string[]>;
  allSubgroups: string[];
  warehouses: string[];
  contractTypes: string[];
  managers: string[];
  addressesByClient: Record<string, ClientAddress>;
  dataCoverage: {
    contractsTotal: number;
    orderLinesTotal: number;
    productsWithStockTotal: number;
    enrichedBatchesCount: number;
  };
}

export interface DashboardFilters {
  lineOfBusiness: string; // "ALL" or specific LoB
  availability: AvailabilityFilter;
  search: string;
  subgroup: string; // "ALL" or specific parent_element
  documentStatus: string; // "ALL" or specific document_status
  paymentStatus: "ALL" | PaymentStatus;
  contractType: string; // "ALL" or specific contract_type
  warehouse: string; // "ALL" or specific shipping/stock warehouse
  manager: string; // "ALL" or specific manager
  selectedProduct: string | null; // Product clicked on horizontal bar chart
}

export interface AggregatedProductMetric {
  product: string;
  product_id: string | null;
  line_of_business: string;
  parent_element: string;
  qty_needed: number;
  moved_qty: number;
  remain_buh: number;
  remain_skl: number;
  covered_by_our_stock: number;
  available_other_total: number;
  covered_by_other_stock: number;
  deficit_qty: number;
  availability: ItemAvailabilityStatus;
  available_stock: AvailableStock[];
  supplements_count: number;
  clients_count: number;
}

export interface AggregatedSupplementRow {
  contract_supplement: string;
  client: string;
  manager: string;
  line_of_business: string;
  shipping_warehouse: string;
  document_status: string;
  delivery_status: string;
  contract_type: string;
  contract_terms_label: string;
  loan_percentage: number;
  is_credit_100: boolean;
  planned_amount: number;
  actual_payment_amount: number;
  remaining_payment: number;
  prepayment_required_amount: number;
  prepayment_remaining_amount: number;
  payment_percent: number;
  payment_status: PaymentStatus;
  positions_count: number;
  total_qty_needed: number;
  total_qty_moved: number;
  moved_parties: MovedParty[];
  availability_summary: SupplementAvailabilitySummary;
  in_stock_positions: number;
  other_warehouse_positions: number;
  deficit_positions: number;
  other_warehouses_summary: AvailableStock[];
  lines: AnalyticsOrderLine[];
}

export interface GroupBreakdownItem {
  name: string;
  qty_needed: number;
  planned_amount: number;
  positions_count: number;
  in_stock_or_other_count: number;
  deficit_count: number;
}

export interface DashboardKPIs {
  activeSupplementsCount: number;
  uniqueClientsCount: number;
  totalPositionsCount: number;
  totalQtyNeeded: number;
  totalPlannedAmount: number;
  totalActualPaidAmount: number;
  remainingPaymentAmount: number;
  creditCoveredAmount: number;
  prepaymentRequiredAmount: number;
  prepaymentRemainingAmount: number;
  paymentPercent: number;
  inStockCount: number;
  otherWarehousesCount: number;
  availableOrOtherCount: number;
  deficitCount: number;
  volumeBreakdownByGroup: GroupBreakdownItem[];
  managerBreakdown: { name: string; count: number; planned_amount: number }[];
  contractTypeBreakdown: { name: string; count: number; planned_amount: number }[];
  availabilityBreakdownByGroup: GroupBreakdownItem[];
}

export interface DashboardComputedView {
  kpis: DashboardKPIs;
  products: AggregatedProductMetric[];
  supplements: AggregatedSupplementRow[];
  lobCounters: { name: string; supplementsCount: number; positionsCount: number; plannedAmount: number }[];
  availableSubgroups: string[];
  availableDocumentStatuses: string[];
  availableWarehouses: string[];
  availableContractTypes: string[];
  availableManagers: string[];
}

export type DrawerSelection =
  | { kind: "supplement"; contractSupplement: string }
  | { kind: "client"; clientName: string; activeLineOfBusiness?: string }
  | null;
