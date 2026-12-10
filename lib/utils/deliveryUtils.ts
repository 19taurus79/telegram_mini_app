export interface DeliveryLike {
  id?: number | string;
  status?: string | null;
  address?: string | null;
  ttn?: string | null;
  target_warehouse?: string | null;
  comment?: string | null;
  is_accountant_sent?: boolean;
  accountant_sent_at?: string | null;
  accountant_name?: string | null;
  previous_status?: string | null;
  [key: string]: unknown;
}

export const isNPDelivery = (d: DeliveryLike | null | undefined): boolean => {
  if (!d) return false;
  const statusLower = (d.status || "").toLowerCase();
  const addressLower = (d.address || "").toLowerCase();
  return (
    statusLower.includes("нова пошт") ||
    statusLower.includes("нп") ||
    statusLower === "потрібні дані нп" ||
    addressLower.includes("нова пошт") ||
    addressLower.includes("відділення") ||
    addressLower.includes("поштомат") ||
    Boolean(d.ttn && String(d.ttn).trim() !== "")
  );
};

export const isCODelivery = (d: DeliveryLike | null | undefined): boolean => {
  if (!d) return false;
  if (d.isCO === true) return true;
  const statusLower = (d.status || "").toLowerCase();
  return statusLower.includes("цо") || statusLower.includes("центральн");
};

export const isWarehouseDelivery = (d: DeliveryLike | null | undefined): boolean => {
  if (!d) return false;
  const statusLower = (d.status || "").toLowerCase();
  const addressLower = (d.address || "").toLowerCase();
  const commentLower = (typeof d.comment === "string" ? d.comment : "").toLowerCase();
  return (
    statusLower.includes("доставка на склад") ||
    statusLower.includes("склад") ||
    Boolean(d.target_warehouse) ||
    addressLower.startsWith("склад:") ||
    addressLower === "на розсуд логіста" ||
    commentLower.startsWith("доставка на склад:")
  );
};

export const isAwaitingDeliveryDetails = (d: DeliveryLike | null | undefined): boolean => {
  if (!d) return false;
  const statusLower = (d.status || "").trim().toLowerCase();
  return statusLower === "потрібні дані доставки" || statusLower === "потрібні дані нп";
};

export const isPickupDelivery = (d: DeliveryLike | null | undefined): boolean => {
  if (!d) return false;
  if (isNPDelivery(d) || isWarehouseDelivery(d)) return false;
  const statusLower = (d.status || "").toLowerCase();
  const addressLower = (d.address || "").toLowerCase();
  const commentLower = (typeof d.comment === "string" ? d.comment : "").toLowerCase();
  return (
    statusLower.includes("самовив") ||
    addressLower.includes("самовив") ||
    commentLower.startsWith("самовивіз")
  );
};

/**
 * Удаляет технические префиксы самовывоза (и служебные заметки логиста при запросе данных),
 * сохраняя пользовательский комментарий менеджера.
 */
export const stripPickupCommentPrefix = (comment: string | null | undefined): string => {
  if (!comment) return "";
  let cleaned = comment.trim();

  // 1. Формат с ТТН: "САМОВИВІЗ (ТТН, ...). ... Адреса: ..." до двойного переноса или конца строки
  cleaned = cleaned.replace(
    /^САМОВИВІЗ\s*\([^)]*\)[^\n]*(?:\n\n|\n|$)/i,
    ""
  );

  // 2. Обычный формат: "САМОВИВІЗ." / "САМОВИВІЗ:" / "САМОВИВІЗ "
  cleaned = cleaned.replace(/^САМОВИВІЗ[.:!\s-]*/i, "");

  // 3. Служебные строки запроса от логиста ("[Логіст]: ..." или "[Логіст ...]: ...")
  cleaned = cleaned
    .split("\n")
    .filter((line) => !/^\s*\[Логіст[^\]]*\]:/i.test(line))
    .join("\n");

  return cleaned.trim();
};

/**
 * Определяет целевой статус после заполнения данных обычной доставки:
 * сохраняет "В роботі", если заявка уже была в работе до запроса; иначе — "Створено".
 */
export const resolveRestoredDeliveryStatus = (
  previousOrCurrentStatus: string | null | undefined
): string => {
  const lower = (previousOrCurrentStatus || "").trim().toLowerCase();
  if (lower === "в роботі" || lower === "inprogress") {
    return "В роботі";
  }
  return "Створено";
};

export interface DeliveryUpdatePartyPayload {
  party: string;
  moved_q: number;
  warehouse?: string;
}

export interface DeliveryUpdateItemPayload {
  product: string;
  nomenclature: string;
  quantity: number;
  manager: string;
  client: string;
  orderRef: string;
  weight: number;
  parties: DeliveryUpdatePartyPayload[];
  line_of_business?: string;
}

/**
 * Нормализует позиции доставки в формат, ожидаемый POST /delivery/update.
 */
export const buildCleanDeliveryUpdateItems = (
  items: ReadonlyArray<Record<string, unknown>> | undefined,
  fallbackManager: string = "",
  fallbackClient: string = ""
): DeliveryUpdateItemPayload[] => {
  if (!Array.isArray(items)) return [];

  return items.map((item) => {
    const rawParties: unknown[] = Array.isArray(item.parties) ? item.parties : [];
    const parties: DeliveryUpdatePartyPayload[] = rawParties.map((partyEntry: unknown) => {
      const p = (partyEntry && typeof partyEntry === "object"
        ? partyEntry
        : {}) as Record<string, unknown>;
      const wh = typeof p.warehouse === "string" && p.warehouse ? p.warehouse : undefined;
      return {
        party: String(p.party || ""),
        moved_q: Number(p.party_quantity ?? p.moved_q ?? 0),
        warehouse: wh,
      };
    });

    const productName = String(item.product || "");
    return {
      product: productName,
      nomenclature: String(item.nomenclature || productName),
      quantity: Number(item.quantity) || 0,
      manager: String(item.manager || fallbackManager || ""),
      client: String(item.client || fallbackClient || ""),
      orderRef: String(item.order_ref || item.order || item.orderRef || ""),
      weight: Number(item.total_weight ?? item.weight ?? 0),
      parties,
      line_of_business: item.line_of_business ? String(item.line_of_business) : undefined,
    };
  });
};

