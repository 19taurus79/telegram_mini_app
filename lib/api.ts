import {
  AvRemains,
  Client,
  Contract,
  ContractDetails,
  DeliveryPayload,
  GroupRemains,
  Order,
  OrdersDetails,
  PartyData,
  Product,
  DeliveryUpdateItem,
  Remains,
  WeightCalculationItem,
  ApiResponse,
  // TaskGoogle,
  TotalOrder,
  Event,
  User,
  TaskStatus,
  InnerEvent,
  TaskInner,
  TaskGoogle,
  BiRemains,
  BiOrders,
  FiltersState, MovedData, DeliveryRequest, DeliveryRequestItem, ClientAddress,
  OrderComment,
  CreateOrderCommentPayload,
  ChatMessage,
  CreateChatMessagePayload,
  UpdateChatMessagePayload,
  DeliveryChatMessage,
  DeliveryChatThreadResponse,
  DeliveryChatSummariesResponse,
  CreateDeliveryChatMessagePayload,
  UpdateDeliveryChatMessagePayload,
} from "@/types/types";
import axios from "axios";
import { useInitData } from "@/store/InitData";

const url = process.env.NEXT_PUBLIC_URL_API;
axios.defaults.baseURL = url;

// Global Axios interceptor to handle session expiration
if (typeof window !== "undefined") {
  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      const isDev = process.env.NEXT_PUBLIC_DEV === "true";
      if (
        !isDev &&
        error.response &&
        (error.response.status === 401 || error.response.status === 403)
      ) {
        console.warn("[Axios Interceptor] Unauthorized request detected.");

        // Clear local storage and cookies
        localStorage.removeItem("tg_init_data");
        localStorage.removeItem("tg_init_data_expires");
        localStorage.removeItem("telegram_init_data");
        document.cookie = "tg_init_data=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";

        const isMiniApp = Boolean(window.Telegram?.WebApp?.initData);
        if (isMiniApp) {
          // Inside Telegram Mini App: reload page to refresh session from parent container
          window.location.reload();
        } else {
          // Outside Mini App: trigger global session expired modal instead of redirecting
          useInitData.getState().setSessionExpired(true);
        }
      }
      return Promise.reject(error);
    }
  );
}

export const getRemainsById = async ({
  productId,
  initData,
}: {
  productId: string;
  initData: string;
}) => {
  const { data } = await axios.get<Remains[]>(`/data/remains/${productId}`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};

export const getRemainsByProduct = async ({
  product,
  initData,
}: {
  product: string;
  initData: string;
}) => {
  const { data } = await axios.get<Remains[]>(`/data/remains_by_product`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      product: product,
    },
  });
  return data;
};
export const getGroupRemainsById = async ({
  productId,
  initData,
}: {
  productId: string;
  initData: string;
}) => {
  const { data } = await axios.get<GroupRemains[]>(
    `/data/remains_group/${productId}`,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};
export const getAvRemainsById = async ({
  productId,
  initData,
}: {
  productId: string;
  initData: string;
}) => {
  const { data } = await axios.get<AvRemains[]>(`/data/av_stock/${productId}`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};

export const getProductOnWarehouse = async ({
  group,
  parentGroup,
  searchValue,
  initData,
  freeOnly,
  warehouses,
}: {
  group: string | null;
  parentGroup?: string | null;
  searchValue: string | null;
  initData: string;
  freeOnly?: boolean;
  warehouses?: string[];
}) => {
  const { data } = await axios.get<Product[]>("/data/product_on_warehouse", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      category: group,
      parent_category: parentGroup,
      name_part: searchValue,
      free_only: freeOnly || undefined,
      warehouses: warehouses && warehouses.length > 0 ? warehouses.join(",") : undefined,
    },
  });
  return data;
};

export const getWarehouses = async (initData: string) => {
  const { data } = await axios.get<string[]>("/data/remains/warehouses", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};


export const exportRemainsToExcel = async ({
  group,
  parentGroup,
  searchValue,
  initData,
  freeOnly,
  columns,
  warehouses,
}: {
  group: string | null;
  parentGroup?: string | null;
  searchValue: string | null;
  initData: string;
  freeOnly?: boolean;
  columns?: string[];
  warehouses?: string[];
}) => {
  const response = await axios.get(`/data/product_on_warehouse/export`, {
    headers: {
      "X-Telegram-Init-Data": initData,
    },
    params: {
      category: group,
      parent_category: parentGroup,
      name_part: searchValue,
      free_only: freeOnly || undefined,
      columns: columns && columns.length > 0 ? columns.join(",") : undefined,
      warehouses: warehouses && warehouses.length > 0 ? warehouses.join(",") : undefined,
    },
    responseType: 'blob',
  });
  
  const blob = new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'remains.xlsx');
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const getOrders = async ({
  client,
  initData,
}: {
  client: string;
  initData: string;
}) => {
  const { data } = await axios.get<Order[]>(`/data/orders`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      client: client,
    },
  });
  return data;
};

export const getClients = async ({
  searchValue,
  initData,
}: {
  searchValue: string | null;
  initData: string;
}) => {
  const { data } = await axios.get<Client[]>("/data/clients", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      name_part: searchValue,
    },
  });
  return data;
};

export const getContracts = async ({
  client,
  initData,
}: {
  client: number;
  initData: string;
}) => {
  const { data } = await axios.get<Contract[]>(`/data/contracts`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      client: client,
    },
  });
  return data;
};

export const getAllContracts = async (initData: string): Promise<Contract[]> => {
  const { data } = await axios.get<Contract[]>("/data/all_contracts", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};

export const getContractDetails = async ({
  contract,
  initData,
}: {
  contract: string;
  initData: string;
}) => {
  const { data } = await axios.get<ContractDetails[]>(
    `/data/contract_detail/${contract}`,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
      params: {
        contract: contract,
      },
    }
  );
  return data;
};

export const sendDeliveryData = async (
  payload: DeliveryPayload,
  initData: string
) => {
  const { data } = await axios.post<ApiResponse>(
    "/delivery/send",
    payload,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );

  return data;
};

export interface DeliveryExtraUpdateFields {
  address?: string;
  contact?: string;
  phone?: string;
  comment?: string;
  latitude?: number;
  longitude?: number;
}

export const updateDeliveryData = async (
  deliveryId: string,
  status: string,
  items: DeliveryUpdateItem[],
  totalWeight: number,
  initData: string,
  actorName: string = "",
  ttn?: string,
  extraFields?: DeliveryExtraUpdateFields
) => {
  const { data } = await axios.post<ApiResponse>(
    "/delivery/update",
    {
       delivery_id: deliveryId,
       status: status,
       total_weight: totalWeight, 
       items: items,
       actor_name: actorName,
       ttn: ttn,
       ...extraFields
    },
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );

  return data;
};

export interface SplitItemPayload {
  product: string;
  transfer_quantity: number;
  order_ref?: string;
}

export interface SplitDeliveryResponse {
  status: string;
  new_delivery_id: number;
  original_deleted: boolean;
  warnings: string[];
}

export const splitDelivery = async (
  deliveryId: number,
  items: SplitItemPayload[],
  actorName: string,
  initData: string
): Promise<SplitDeliveryResponse> => {
  const { data } = await axios.post<SplitDeliveryResponse>(
    "/delivery/split",
    {
      delivery_id: deliveryId,
      items,
      actor_name: actorName,
    },
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const validateTTN = async (ttn: string, initData: string) => {
  const { data } = await axios.get<ApiResponse>(
    `/nova-poshta/validate_ttn?ttn=${ttn}`,
    {
      headers: {
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export interface Accountant {
  id: string;
  name: string;
  email: string;
  telegram_id: number | null;
  telegram_username: string;
  phone?: string;
  is_default: boolean;
}

export interface AccountantOrderItem {
  product: string;
  nomenclature?: string;
  quantity: number;
  weight?: number;
  parties?: { party: string; moved_q: number; warehouse?: string }[];
  line_of_business?: string;
}

export interface AccountantOrder {
  order_ref: string;
  client: string;
  manager?: string;
  address?: string;
  comment?: string;
  items: AccountantOrderItem[];
}

export interface SendToAccountantPayload {
  delivery_id: number;
  delivery_ids?: number[];
  accountant_id?: string;
  channels: string[];
  comment?: string;
  orders?: AccountantOrder[];
  items?: DeliveryUpdateItem[];
  ttn?: string;
}

export interface SendToAccountantResponse {
  status: string;
  accountant: Accountant;
  is_accountant_sent?: boolean;
  accountant_sent_at?: string;
  accountant_name?: string;
  delivery_ids?: number[];
  telegram: { success: boolean; skipped?: boolean; error?: string };
  email: { success: boolean; skipped?: boolean; error?: string };
  mailto_url: string;
  warnings?: string[];
  printable_html?: string;
  sheet_token?: string;
  sheet_url?: string;
}

export interface AccountantSheetParty {
  party: string;
  moved_q: number;
  warehouse?: string;
}

export interface AccountantSheetItem {
  key?: string;
  product: string;
  nomenclature?: string;
  quantity: number;
  weight?: number;
  line_of_business?: string;
  parties: AccountantSheetParty[];
}

export interface AccountantSheetOrder {
  order_ref: string;
  client: string;
  manager?: string;
  address?: string;
  comment?: string;
  items: AccountantSheetItem[];
}

export interface AccountantSheetData {
  token: string;
  delivery_ids: number[];
  status: "sent" | "in_progress" | "completed" | "question";
  delivery_type?: string;
  delivery_date?: string;
  ttn?: string;
  accountant_name?: string;
  sent_at?: string;
  updated_at?: string;
  updated_after_sent?: boolean;
  completed_at?: string;
  comment?: string;
  question_text?: string;
  checked_keys?: string[];
  orders: AccountantSheetOrder[];
}

export interface LatestAccountantSheetSummary {
  has_sheet: boolean;
  token?: string;
  sheet_url?: string;
  status?: "sent" | "in_progress" | "completed" | "question";
  accountant_name?: string;
  sent_at?: string | null;
  completed_at?: string | null;
  question_text?: string;
  checked_count?: number;
  total_count?: number;
}

export const getLatestAccountantSheetForDelivery = async (
  deliveryId: number | string,
  initData: string
) => {
  const { data } = await axios.get<LatestAccountantSheetSummary>(
    `/delivery/${encodeURIComponent(String(deliveryId))}/accountant-sheet`,
    {
      headers: {
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const getAccountantSheet = async (token: string) => {
  const { data } = await axios.get<AccountantSheetData>(
    `/accountant-sheet/${encodeURIComponent(token)}`
  );
  return data;
};

export const saveAccountantSheetProgress = async (
  token: string,
  checkedKeys: string[]
) => {
  const { data } = await axios.post<{ status: string; checked_keys: string[] }>(
    `/accountant-sheet/${encodeURIComponent(token)}/progress`,
    { checked_keys: checkedKeys }
  );
  return data;
};

export const completeAccountantSheet = async (
  token: string,
  payload?: { note?: string; checked_keys?: string[] }
) => {
  const { data } = await axios.post<{
    status: string;
    completed_at?: string;
    notified?: boolean;
    message?: string;
  }>(
    `/accountant-sheet/${encodeURIComponent(token)}/complete`,
    payload || {}
  );
  return data;
};

export const reportAccountantSheetQuestion = async (
  token: string,
  message: string
) => {
  const { data } = await axios.post<{
    status: string;
    notified?: boolean;
    message?: string;
  }>(
    `/accountant-sheet/${encodeURIComponent(token)}/question`,
    { message }
  );
  return data;
};

export const getAccountants = async (initData: string) => {
  const { data } = await axios.get<{ status: string; accountants: Accountant[] }>(
    "/accountants",
    {
      headers: {
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const getAccountantForManager = async (manager: string, initData: string) => {
  const { data } = await axios.get<{ status: string; accountant: Accountant | null }>(
    `/accountants/for-manager?manager=${encodeURIComponent(manager)}`,
    {
      headers: {
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const sendDeliveryToAccountant = async (
  payload: SendToAccountantPayload,
  initData: string
) => {
  const { data } = await axios.post<SendToAccountantResponse>(
    "/delivery/send-to-accountant",
    payload,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export interface MarkAccountantSentPayload {
  delivery_id: number;
  delivery_ids?: number[];
  accountant_id?: string;
  comment?: string;
  orders?: AccountantOrder[];
  items?: DeliveryUpdateItem[];
  ttn?: string;
}

export const markDeliveryAccountantSent = async (
  payload: MarkAccountantSentPayload,
  initData: string
) => {
  return sendDeliveryToAccountant(
    {
      ...payload,
      channels: ["manual"],
    },
    initData
  );
};

export const unmarkDeliveryAccountantSent = async (
  payload: { delivery_id: number; delivery_ids?: number[] },
  initData: string
) => {
  return sendDeliveryToAccountant(
    {
      ...payload,
      channels: ["unmark"],
    },
    initData
  );
};


export const changeDeliveryDate = async (
  deliveryId: string,
  newDate: string,
  initData: string
) => {
  const { data } = await axios.post<{ status: string; message: string }>(
    "/delivery/change_date",
    {
      delivery_id: deliveryId,
      new_date: newDate,
    },
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );

  return data;
};

export interface DeliveryDetailsResponse {
  delivery: DeliveryRequest;
  default_np_data?: Record<string, unknown> | null;
  client_address?: ClientAddress | null;
}

export const getDeliveryById = async (
  id: string | number,
  initData: string
): Promise<DeliveryDetailsResponse> => {
  const { data } = await axios.get<DeliveryDetailsResponse>(
    `/delivery/get/${id}`,
    {
      headers: {
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const requestNPDetailsFromManager = async (
  deliveryId: number,
  comment?: string,
  initData: string = ""
) => {
  const { data } = await axios.post<{ status: string; message: string }>(
    "/delivery/request_np_details",
    {
      delivery_id: deliveryId,
      comment: comment || null,
    },
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const requestDeliveryDetailsFromManager = async (
  deliveryId: number,
  comment?: string,
  previousStatus?: string,
  initData: string = ""
) => {
  const { data } = await axios.post<{
    status: string;
    message: string;
    telegram_sent?: boolean;
    telegram_error?: string | null;
    manager_tg_id?: number | null;
  }>(
    "/delivery/request_delivery_details",
    {
      delivery_id: deliveryId,
      comment: comment || null,
      previous_status: previousStatus || null,
    },
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const batchUpdateDeliveries = async (
  deliveryIds: number[],
  status: string | null,
  newDate: string | null,
  initData: string,
  ttnMap?: Record<string | number, string>,
  commonTtn?: string
) => {
  const payload: {
    delivery_ids: number[];
    status: string | null;
    new_date: string | null;
    ttn_map?: Record<string, string>;
    common_ttn?: string;
  } = {
    delivery_ids: deliveryIds,
    status: status,
    new_date: newDate,
  };

  if (ttnMap && Object.keys(ttnMap).length > 0) {
    const stringKeyMap: Record<string, string> = {};
    for (const [k, v] of Object.entries(ttnMap)) {
      if (v) stringKeyMap[String(k)] = String(v).trim();
    }
    payload.ttn_map = stringKeyMap;
  }

  if (commonTtn && commonTtn.trim()) {
    payload.common_ttn = commonTtn.trim();
  }

  const { data } = await axios.post<{ status: string; message: string }>(
    "/delivery/batch_update",
    payload,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );

  return data;
};

export const deleteDeliveryData = async (deliveryId: string, initData: string) => {
  const { data } = await axios.delete<{ status: string }>(
    "/delivery/delete",
    {
      data: { delivery_id: deliveryId },
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const getTotalSumOrderByProduct = async ({
  product,
  initData,
}: {
  product: string;
  initData: string;
}) => {
  const { data } = await axios.get<TotalOrder[]>(
    `/data/sum_order_by_product`,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
      params: {
        product: product,
      },
    }
  );
  return data;
};

export const getOrdersTiersByProduct = async ({
  product,
  initData,
}: {
  product: string;
  initData: string;
}) => {
  const { data } = await axios.get<{
    product_id: string;
    orders_q: number;
    orders_q_product_confirmed: number;
    orders_q_total: number;
  }>(`/data/sum_orders_tiers_by_product`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: { product },
  });
  return data;
};

export const getOrdersByProduct = async ({
  product,
  initData,
}: {
  product: string;
  initData: string;
}) => {
  const { data } = await axios.get<Order[]>(
    `/data/order_by_product`,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
      params: {
        product: product,
      },
    }
  );
  return data;
};

export const getProductDetailsById = async ({
  product,
  initData,
}: {
  product: string;
  initData: string;
}) => {
  const { data } = await axios.get<Product>(`/data/product/${product}`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      product: product,
    },
  });
  return data;
};
export const getAllProduct = async ({
  group,
  searchValue,
  initData,
}: {
  group: string | null;
  searchValue: string | null;
  initData: string;
}) => {
  const { data } = await axios.get<Product[]>("/data/products", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      category: group,
      name_part: searchValue,
    },
  });
  return data;
};

export const getAllProductByGuide = async ({
                                      group,
                                      parentGroup,
                                      searchValue,
                                      initData,
                                    }: {
  group: string | null;
  parentGroup?: string | null;
  searchValue: string | null;
  initData: string;
}) => {
  const { data } = await axios.get<Product[]>("/data/all_products", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      category: group,
      parent_category: parentGroup,
      name_part: searchValue,
    },
  });
  return data;
};

export const getCategoryTree = async (initData: string) => {
  const { data } = await axios.get<{line_of_business: string, parent_element: string}[]>("/data/categories_tree", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};

export const getPartyData = async ({
  party,
  id,
  initData,
}: {
  party?: string;
  id?: string;
  initData: string;
}) => {
  // console.log("party", party);
  const { data } = await axios.get<PartyData[]>(`/data/party_data`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      party: party,
      id: id,
    },
  });
  return data;
};

export const getIdRemainsByParty = async ({
  party,
  initData,
}: {
  party: string;
  initData: string;
}) => {
  const { data } = await axios.get(`/data/id_in_remains`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
    params: {
      party: party,
    },
  });
  return data;
};

export const getOrdersDetailsById = async ({
  orderId,
  initData,
}: {
  orderId: string | string[];
  initData: string;
}) => {
  const isBatch = Array.isArray(orderId);
  const config = {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  };

  if (isBatch) {
    const { data } = await axios.post<OrdersDetails[]>(
      "/data/details_for_orders/batch",
      orderId,
      config
    );
    return data;
  } else {
    const { data } = await axios.get<OrdersDetails[]>(
      `/data/details_for_orders/${orderId}`,
      config
    );
    return data;
  }
};

export const getMovedDataByProduct = async ({
  productId,
  initData,
}: {
  productId: string;
  initData: string;
}) => {
  const { data } = await axios.get<MovedData[]>(
    `/data/moved_products`,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
      params: {
        product_id: productId,
      },
    }
  );
  return data;
};

export const getAllTasks = async (initData: string) => {
  const { data } = await axios.get<TaskInner[]>("/data/get_all_tasks", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};

export const getEvents = async () => {
  const { data } = await axios.get<Event[]>("/data/calendar_events");
  return data;
};

export const getEventById = async (eventId: string) => {
  const { data } = await axios.get<Event>(`/data/calendar_event_by_id`, {
    params: {
      id: eventId,
    },
  });
  return data;
};

export const getEventByUser = async (initData: string) => {
  const { data } = await axios.get<InnerEvent[]>(
    "/data/calendar_events_by_user",
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const getTaskById = async (taskId: string) => {
  const { data } = await axios.get<TaskGoogle>(`/data/get_task/`, {
    params: {
      task_id: taskId,
    },
  });
  return data;
};

export const getDeliveryByTask = async (taskId: string) => {
  const { data } = await axios.get<{
    found: boolean;
    order_ref?: string;
    message?: string;
    delivery?: {
      id: number;
      client: string;
      manager: string;
      address: string;
      contact: string;
      phone: string;
      delivery_date: string | null;
      comment: string;
      total_weight: number;
      status: string;
    };
    items?: {
      id: number;
      delivery: number;
      order_ref: string;
      product: string;
      quantity: number;
      party: string | null;
      party_quantity: number | null;
    }[];
  }>(`/data/get_delivery_by_task`, {
    params: {
      task_id: taskId,
    },
  });
  return data;
};

export const getDeliveryByEvent = async (eventId: string) => {
  const { data } = await axios.get<{
    found: boolean;
    message?: string;
    delivery?: {
      id: number;
      client: string;
      manager: string;
      address: string;
      contact: string;
      phone: string;
      delivery_date: string | null;
      comment: string;
      total_weight: number;
      status: string;
    };
    items?: {
      id: number;
      delivery: number;
      order_ref: string;
      product: string;
      quantity: number;
      party: string | null;
      party_quantity: number | null;
    }[];
  }>(`/data/get_delivery_by_event`, {
    params: {
      event_id: eventId,
    },
  });
  return data;
};

export const checkTaskInProgress = async (taskId: string, initData: string) => {
  const { data } = await axios.patch(
    `/data/task_in_progress`,
    {
      tasks_status: 1,
    },
    {
      params: {
        task_id: taskId,
      },
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );

  return data;
};

export const checkEventInProgress = async (
  eventId: string,
  initData: string
) => {
  const { data } = await axios.patch(
    `/data/event_in_progress`,
    {
      events_status: 1,
    },
    {
      params: {
        event_id: eventId,
      },
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );

  return data;
};
export const checkTaskCompleted = async (taskId: string, initData: string, solution: string) => {
  const { data } = await axios.patch(
    `/data/task_completed`,
    {
      tasks_status: 2,
      solution,
    },
    {
      params: {
        task_id: taskId,
      },
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );

  return data;
};

export const checkEventCompleted = async (
  eventId: string,
  initData: string
) => {
  const { data } = await axios.patch(
    `/data/event_completed`,
    {
      events_status: 2,
    },
    {
      params: {
        event_id: eventId,
      },
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );

  return data;
};
export const chengedEventDate = async (
  eventId: string,
  initData: string,
  date: string
) => {
  const { data } = await axios.patch(
    `/data/event_changed_date`,
    {
      new_date: date,
    },
    {
      params: {
        event_id: eventId,
      },
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );

  return data;
};

export const getTaskStatus = async (task_id: string) => {
  const { data } = await axios.get<TaskStatus>("/data/get_task_status", {
    params: {
      task_id: task_id,
    },
  });
  if (!data) {
    return {
      id: "",
      task_id: task_id,
      task_status: 0,
      task_creator: null,
      task_creator_name: null,
      task_who_changed_id: null,
      task_who_changed_name: null,
    };
  }
  return data;
};

export const getUserByinitData = async (initData: string) => {
  const { data } = await axios.get<User>("/get_user", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};

export const loginWithTelegramWidget = async (
  user: import("@/types/types").TelegramWidgetUser
): Promise<{ init_data: string }> => {
  const { data } = await axios.post<{ init_data: string }>(
    "/auth/login-widget",
    user
  );
  return data;
};

export const generateLoginToken = async (): Promise<{
  token: string;
  deep_link: string;
  web_link: string;
  expires_in: number;
}> => {
  const { data } = await axios.post("/auth/generate-login-token");
  return data;
};

export const checkLoginToken = async (
  token: string
): Promise<{
  status: "pending" | "confirmed" | "expired" | "not_found" | "forbidden";
  init_data?: string;
}> => {
  const { data } = await axios.get(`/auth/check-login-token/${token}`);
  return data;
};

export const createTask = async (
  initData: string,
  title: string,
  note: string,
  date?: string,
  idempotencyKey?: string
) => {
  const payload: {
    title: string;
    note: string;
    date?: string;
    idempotency_key?: string;
  } = {
    title,
    note,
  };
  if (date) {
    payload.date = date;
  }
  if (idempotencyKey) {
    payload.idempotency_key = idempotencyKey;
  }
  const { data } = await axios.post<TaskInner>(
    "/data/add_task",
    payload,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

const DEFAULT_WAREHOUSES: string[] = [
  "Коротич",
  "Балаклія",
  "Лубни",
  "Полтава",
  "Пирятин",
  "Миргород",
  "Дніпро",
  "Кропивницький",
  "Київ",
  "Вінниця",
  "Черкаси",
  "Житомир",
  "Біла Церква",
  "Умань",
  "Одеса",
  "Миколаїв",
  "Хмельницький",
  "Тернопіль",
  "Львів",
  "Рівне",
  "Луцьк",
  "Чернівці",
  "Івано-Франківськ",
];

export const getDeliveryWarehouses = async (initData?: string): Promise<string[]> => {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (initData) {
      headers["X-Telegram-Init-Data"] = initData;
    }
    const { data } = await axios.get<string[] | { warehouses?: string[] }>("/data/delivery/warehouses", {
      headers,
    });
    if (Array.isArray(data)) {
      return data;
    }
    if (data && Array.isArray(data.warehouses)) {
      return data.warehouses;
    }
    return DEFAULT_WAREHOUSES;
  } catch {
    return DEFAULT_WAREHOUSES;
  }
};

export const getRemainsForBi = async () => {
  const { data } = await axios.get<BiRemains>("/api/remains");
  return data;
};

export const getAddressByClient = async (client: string)=>{
  const { data }=await axios.get<ClientAddress[]>(`/get_address_by_client/${client}`);
  return data;
};

export const dataForOrderByProduct = async (filters?: FiltersState) => {
  const params = new URLSearchParams();

  if (filters?.document_status && filters.document_status.length > 0) {
    filters.document_status.forEach((status: string) => {
      params.append("document_status", status);
    });
  }

  if (filters?.delivery_status && filters.delivery_status.length > 0) {
    filters.delivery_status.forEach((status: string) => {
      params.append("order_status", status);
    });
  }

  if (filters?.warehouse && filters.warehouse.length > 0) {
    filters.warehouse.forEach((status: string) => {
      params.append("shipping_warehouse", status);
    });
  }

  const { data } = await axios.get<BiOrders>("/api/combined", {
    params,
  });

  return data;
};

export const createClientAddress = async ({
  clientData,
  initData,
}: {
  clientData: {
    client: string;
    manager: string;
    representative: string;
    phone1: string;
    phone2?: string;
    address: string;
    latitude: number;
    longitude: number;
    default_car_make?: string;
    default_car_number?: string;
    default_trailer_number?: string;
    default_driver?: string;
    default_car_max_weight?: number;
    default_car_own_weight?: number;
    default_car_length?: number;
    default_car_width?: number;
    default_car_height?: number;
  };
  initData: string;
}) => {
  const { data } = await axios.post(
    `/add_address_for_client`,
    clientData,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const updateClientAddress = async ({
  id,
  clientData,
  initData,
}: {
  id: number;
  clientData: {
    client: string;
    manager: string;
    representative: string;
    phone1: string;
    phone2?: string;
    address?: string;
    latitude: number;
    longitude: number;
    default_car_make?: string;
    default_car_number?: string;
    default_trailer_number?: string;
    default_driver?: string;
    default_car_max_weight?: number;
    default_car_own_weight?: number;
    default_car_length?: number;
    default_car_width?: number;
    default_car_height?: number;
    default_np_data?: Record<string, unknown> | null;
  };
  initData: string;
}) => {
  const { data } = await axios.put(
    `/update_address_for_client/${id}`,
    clientData,
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const fetchVehicleInfo = async (carNumber: string) => {
  const { data } = await axios.get<{
    status: string;
    source: string;
    make: string;
    number: string;
    max_weight: number | null;
    own_weight: number | null;
    length: number | null;
    width: number | null;
    height: number | null;
  }>(`/api/vehicle-info/${encodeURIComponent(carNumber)}`);
  return data;
};

export interface GetDeliveriesParams {
  mode?: 'active' | 'history' | 'analytics_light' | 'all';
  status?: string;
  date_from?: string;
  date_to?: string;
  manager?: string;
  limit?: number;
  offset?: number;
}

export const getDeliveries = async (initData: string, params?: GetDeliveriesParams) => {
  const { data } = await axios.get<DeliveryRequest[]>("/delivery/get_data_for_delivery", {
    params,
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};

export const getDeliveryItems = async (deliveryId: number | string, initData: string) => {
  const { data } = await axios.get<DeliveryRequestItem[]>(`/delivery/${deliveryId}/items`, {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};

const parseWeight = (weightStr: string | number | null | undefined): number => {
  if (typeof weightStr === "number") return weightStr;
  if (!weightStr || typeof weightStr !== "string") return 0;
  const cleaned = weightStr.replace(/[^0-9.,]/g, "").replace(",", ".");
  return parseFloat(cleaned) || 0;
};

export const getWeightForProduct = async ({
  item,
  initData,
}: { item: WeightCalculationItem,
  initData: string;
}) => {
  let calculatedWeight = 0;
  let lineOfBusiness = "";

  try {
    
    try {
        if (item.product_id && item.product_id !== 'undefined') {
            const productDetails = await getProductDetailsById({ product: item.product_id, initData });
            if (productDetails) {
                lineOfBusiness = productDetails.line_of_business;
            }
        }
    } catch (e) {
        console.warn("Could not fetch product details for weight calc", e);
    }

    const isSeed = ["Насіння", "Власне виробництво насіння"].includes(
      lineOfBusiness
    );

    const firstSpecificParty = item.parties?.find((p) => p.party);
    
    if (firstSpecificParty) {
      const partyData = await getPartyData({
        party: firstSpecificParty.party,
        initData,
      });
      if (partyData && partyData.length > 0) {
        calculatedWeight = parseWeight(partyData[0].weight);
        if (calculatedWeight > 0) return calculatedWeight;
      }
    }

    const isValidProductId = item.product_id && item.product_id !== 'undefined' && item.product_id !== 'null';

    if (isSeed && isValidProductId) {
      const remains = await getRemainsById({ productId: item.product_id, initData });
      if (remains && remains.length > 0) {
        const weights = remains
          .map((r) => parseWeight(r.weight))
          .filter((w) => w > 0);
        
        if (weights.length > 0) {
           const sum = weights.reduce((a, b) => a + b, 0);
           calculatedWeight = sum / weights.length;
           if (calculatedWeight > 0) return calculatedWeight;
        }
      }
    } else if (isValidProductId) {
       const remains = await getRemainsById({ productId: item.product_id, initData });
       if (remains && remains.length > 0) {
         const validRemain = remains.find(r => parseWeight(r.weight) > 0);
         if (validRemain) {
           calculatedWeight = parseWeight(validRemain.weight);
           if (calculatedWeight > 0) return calculatedWeight;
         }
       }
    }
  } catch (error) {
    console.error("Error calculating weight:", error);
  }

  if (calculatedWeight === 0) {
    const lobWeightMap: Record<string, number> = {
      "Власне виробництво насіння": 1.0,
      "ЗЗР": 1.2,
      "Міндобрива (основні)": 1000.0,
    };

    if (lineOfBusiness in lobWeightMap) {
      calculatedWeight = lobWeightMap[lineOfBusiness];
    } else if (lineOfBusiness === "Насіння") {
      const nom = item.nomenclature || "";
      if (nom.includes("(1500К)")) calculatedWeight = 8.0;
      else if (nom.includes("(150К)")) calculatedWeight = 10.0;
      else if (nom.includes("(50К)")) calculatedWeight = 15.0;
      else if (nom.includes("(80К)")) calculatedWeight = 20.0;
      else calculatedWeight = 1.0;
    } else {
      calculatedWeight = 1.0;
    }
  }

  return calculatedWeight;
};

export const getTelegramIdByEventId = async (id: string) => {
  try {
    const { data } = await axios.get(`/delivery/get_telegram_id_from_delivery_by_id/${id}`);
    return data;
  } catch (error) {
    console.warn("Could not fetch telegram_id for event:", id, error);
    return null;
  }
};

export const sendTelegramMessage = async (
  telegramId: string,
  text: string,
  initData: string
) => {
  const { data } = await axios.post(
    "/send_telegram_message_by_event",
    {
      chat_id: telegramId,
      text: text,
    },
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

// ============================================
// Order Comments API
// ============================================

// Створення коментаря для заявки або товару
export const createOrderComment = async (
  payload: CreateOrderCommentPayload,
  initData: string
) => {
  const { data } = await axios.post<OrderComment>(
    '/orders/comments/create',
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
    }
  );
  return data;
};

// Кеш для дедуплікації одночасних запитів
const commentsPromiseCache = new Map<string, Promise<OrderComment[]>>();

// Отримання коментарів для заявки
export const getOrderComments = async (
  orderRef: string | string[],
  productId?: string,
  initData?: string
) => {
  const isBatch = Array.isArray(orderRef);
  const cacheKey = `${isBatch ? orderRef.join(",") : orderRef}_${initData || ''}`;
  
  if (commentsPromiseCache.has(cacheKey)) {
    return commentsPromiseCache.get(cacheKey)!;
  }

  const config = {
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-Init-Data': initData || '',
    },
  };

  // Використовуємо POST для масивів (батчинг), щоб уникнути лімітів довжини URL
  const promise = isBatch 
    ? axios.post<OrderComment[]>('/orders/comments/list', orderRef, config).then(res => res.data)
    : axios.get<OrderComment[]>('/orders/comments/list', { ...config, params: { order_ref: orderRef } }).then(res => res.data);

  promise.finally(() => {
    setTimeout(() => commentsPromiseCache.delete(cacheKey), 2000); 
  });

  commentsPromiseCache.set(cacheKey, promise);
  return promise;
};

// Оновлення коментаря
export const updateOrderComment = async (
  commentId: string,
  commentText: string,
  initData: string
) => {
  const { data } = await axios.put<OrderComment>(
    `/orders/comments/${commentId}`,
    { comment_text: commentText },
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
    }
  );
  return data;
};

// Видалення коментаря
export const deleteOrderComment = async (
  commentId: string,
  initData: string
) => {
  await axios.delete(
    `/orders/comments/${commentId}`,
    {
      headers: {
        'X-Telegram-Init-Data': initData,
      },
    }
  );
};

// ============= CHAT API =============

// Отримання повідомлень чату для заявки
export const getChatMessages = async (
  orderRef: string,
  initData: string
): Promise<ChatMessage[]> => {
  const { data } = await axios.get<ChatMessage[]>(
    `/orders/${orderRef}/chat/messages`,
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
    }
  );
  return data;
};

// Створення повідомлення в чаті
export const createChatMessage = async (
  payload: CreateChatMessagePayload,
  initData: string
): Promise<ChatMessage> => {
  const { data } = await axios.post<ChatMessage>(
    `/orders/${payload.order_ref}/chat/messages`,
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
    }
  );
  return data;
};

// Редагування повідомлення
export const updateChatMessage = async (
  orderRef: string,
  messageId: string,
  payload: UpdateChatMessagePayload,
  initData: string
): Promise<ChatMessage> => {
  const { data } = await axios.put<ChatMessage>(
    `/orders/${orderRef}/chat/messages/${messageId}`,
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
    }
  );
  return data;
};

// Видалення повідомлення
export const deleteChatMessage = async (
  orderRef: string,
  messageId: string,
  initData: string
): Promise<void> => {
  await axios.delete(
    `/orders/${orderRef}/chat/messages/${messageId}`,
    {
      headers: {
        'X-Telegram-Init-Data': initData,
      },
    }
  );
};

// Відправка Telegram сповіщення про нове повідомлення
export const sendChatNotification = async (
  orderRef: string,
  messageId: string,
  initData: string
): Promise<void> => {
  await axios.post(
    `/orders/${orderRef}/chat/messages/${messageId}/notify`,
    {},
    {
      headers: {
        'X-Telegram-Init-Data': initData,
      },
    }
  );
};

// ============= DELIVERY CHAT API (Web <-> Telegram) =============

export const getDeliveryChatMessages = async (
  deliveryId: number | string,
  initData: string
): Promise<DeliveryChatThreadResponse> => {
  const { data } = await axios.get<DeliveryChatThreadResponse>(
    `/deliveries/${deliveryId}/chat/messages`,
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
    }
  );
  return data;
};

export const createDeliveryChatMessage = async (
  deliveryId: number | string,
  payload: CreateDeliveryChatMessagePayload,
  initData: string
): Promise<DeliveryChatMessage> => {
  const { data } = await axios.post<DeliveryChatMessage>(
    `/deliveries/${deliveryId}/chat/messages`,
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
    }
  );
  return data;
};

export const updateDeliveryChatMessage = async (
  deliveryId: number | string,
  messageId: string,
  payload: UpdateDeliveryChatMessagePayload,
  initData: string
): Promise<DeliveryChatMessage> => {
  const { data } = await axios.put<DeliveryChatMessage>(
    `/deliveries/${deliveryId}/chat/messages/${messageId}`,
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
    }
  );
  return data;
};

export const deleteDeliveryChatMessage = async (
  deliveryId: number | string,
  messageId: string,
  initData: string
): Promise<void> => {
  await axios.delete(`/deliveries/${deliveryId}/chat/messages/${messageId}`, {
    headers: {
      'X-Telegram-Init-Data': initData,
    },
  });
};

export const markDeliveryChatRead = async (
  deliveryId: number | string,
  initData: string
): Promise<void> => {
  await axios.post(
    `/deliveries/${deliveryId}/chat/read`,
    {},
    {
      headers: {
        'X-Telegram-Init-Data': initData,
      },
    }
  );
};

export const getDeliveryChatSummaries = async (
  deliveryIds: number[],
  initData: string
): Promise<DeliveryChatSummariesResponse> => {
  const idsParam = deliveryIds.join(',');
  const { data } = await axios.get<DeliveryChatSummariesResponse>(
    `/deliveries/chat/summaries`,
    {
      params: idsParam ? { ids: idsParam } : undefined,
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
    }
  );
  return data;
};

// --- Nova Poshta API ---

export interface NPCity {
  present: string;
  main_description: string;
  area: string;
  region: string;
  settlement_ref: string;
  ref: string;
}

export interface NPWarehouse {
  description: string;
  ref: string;
  number: string;
  type_ref: string;
  post_machine: boolean;
}

export interface NPStreet {
  ref: string;
  description: string;
  street_type: string;
  present?: string;
}

export interface NPCounterparty {
  Description: string;
  Ref: string;
  EDRPOU: string;
}

export interface NPResponse<T> {
  success: boolean;
  data: T;
  errors?: string[];
}

export const getNPCities = async (q: string, initData: string): Promise<NPResponse<NPCity[]>> => {
  const { data } = await axios.get<NPResponse<NPCity[]>>(`/nova-poshta/cities`, {
    params: { q },
    headers: { 'X-Telegram-Init-Data': initData }
  });
  return data;
};

export const getNPWarehouses = async (cityRef: string, initData: string, q?: string, typeRef?: string): Promise<NPResponse<NPWarehouse[]>> => {
  const { data } = await axios.get<NPResponse<NPWarehouse[]>>(`/nova-poshta/warehouses`, {
    params: { city_ref: cityRef, q, type_ref: typeRef },
    headers: { 'X-Telegram-Init-Data': initData }
  });
  return data;
};

export const getNPStreets = async (cityRef: string, q: string, initData: string): Promise<NPResponse<NPStreet[]>> => {
  const { data } = await axios.get<NPResponse<NPStreet[]>>(`/nova-poshta/streets`, {
    params: { city_ref: cityRef, q },
    headers: { 'X-Telegram-Init-Data': initData }
  });
  return data;
};

export const getNPCounterparty = async (edrpou: string, initData: string): Promise<NPResponse<NPCounterparty[]>> => {
  const { data } = await axios.get<NPResponse<NPCounterparty[]>>(`/nova-poshta/counterparty`, {
    params: { edrpou },
    headers: { 'X-Telegram-Init-Data': initData }
  });
  return data;
};

// --- LoB Mapping Endpoints ---

export const getUnmappedLobs = async (initData: string): Promise<string[]> => {
  const { data } = await axios.get<string[]>("/delivery/unmapped_lobs", {
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData,
    },
  });
  return data;
};

export const mapLobs = async ({
  mappings,
  initData,
}: {
  mappings: Record<string, string>;
  initData: string;
}): Promise<{ message: string; updated_products: number }> => {
  const { data } = await axios.post(
    "/delivery/map_lobs",
    { mappings },
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const getAllOrdersAndAddresses = async (
  initData?: string
): Promise<[Order[], ClientAddress[]]> => {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (initData) {
    headers["X-Telegram-Init-Data"] = initData;
  }
  const { data } = await axios.get<unknown>("/get_all_orders_and_address", {
    headers,
  });

  if (Array.isArray(data) && data.length >= 2) {
    const orders = Array.isArray(data[0]) ? (data[0] as Order[]) : [];
    const addresses = Array.isArray(data[1]) ? (data[1] as ClientAddress[]) : [];
    return [orders, addresses];
  }

  if (data && typeof data === "object") {
    const obj = data as { orders?: Order[]; addresses?: ClientAddress[] };
    return [
      Array.isArray(obj.orders) ? obj.orders : [],
      Array.isArray(obj.addresses) ? obj.addresses : [],
    ];
  }

  return [[], []];
};

export interface RequestUpdateResponse {
  success: boolean;
  message: string;
}

export const requestDataUpdate = async (initData: string): Promise<RequestUpdateResponse> => {
  const { data } = await axios.post<RequestUpdateResponse>(
    "/request_update",
    {},
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export interface NotificationPreferenceItem {
  notification_type: string;
  label: string;
  description: string;
  is_enabled: boolean;
  muted_until: string | null;
}

export interface NotificationPreferencesResponse {
  preferences: NotificationPreferenceItem[];
  disabled: NotificationPreferenceItem[];
  disabled_count: number;
}

export const getNotificationPreferences = async (
  initData: string
): Promise<NotificationPreferencesResponse> => {
  const { data } = await axios.get<NotificationPreferencesResponse>(
    "/notifications/preferences",
    {
      headers: {
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export const updateNotificationPreference = async (
  initData: string,
  notificationType: string,
  isEnabled: boolean
): Promise<NotificationPreferencesResponse> => {
  const { data } = await axios.put<NotificationPreferencesResponse>(
    "/notifications/preferences",
    {
      notification_type: notificationType,
      is_enabled: isEnabled,
    },
    {
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
    }
  );
  return data;
};

export default axios;
