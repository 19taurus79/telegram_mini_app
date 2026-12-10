export type DeliveryPayloadParty = {
  party: string;
  moved_q: number;
  warehouse?: string;
};

export type DeliveryPayloadItem = {
  product: string;
  quantity: number;
  order_ref: string;
  parties: DeliveryPayloadParty[];
  weight: number;
  line_of_business?: string;
};

export type DeliveryOrder = {
  order: string;
  items: DeliveryPayloadItem[];
};

export type DeliveryPayload = {
  client: string | null;
  manager: string;
  address: string;
  contact: string;
  phone: string;
  date: string;
  comment: string;
  total_weight: number;
  latitude?: number;
  longitude?: number;
  is_custom_address: boolean;
  orders: DeliveryOrder[];
  status?: string;
  override_created_by?: number | null;
  actor_name?: string;
  target_warehouse?: string;
};
export type Product = {
  id: string;
  product: string;
  line_of_business: string;
  parent_element: string;
};
export type Remains = {
  id: string;
  line_of_business: string;
  warehouse: string;
  parent_element: string;
  nomenclature: string;
  party_sign: string;
  buying_season: string;
  nomenclature_series: string;
  mtn: string;
  origin_country: string;
  germination: string;
  crop_year: string;
  quantity_per_pallet: string;
  active_substance: string;
  certificate: string;
  certificate_start_date: string;
  certificate_end_date: string;
  buh: number;
  skl: number;
  storage: number;
  weight: string;
  product: string;
};
export type Client = {
  client: string;
  manager: string;
  id: number;
};
export type TotalOrder = {
  product_id: string;
  total_orders: number;
};
export type Order = {
  id: string;
  division: string;
  manager: string;
  company_group: string;
  client: string;
  contract_supplement: string;
  parent_element: string;
  manufacturer: string;
  active_ingredient: string;
  nomenclature: string;
  party_sign: string;
  buying_season: string;
  line_of_business: string;
  period: string;
  shipping_warehouse: string;
  document_status: string;
  delivery_status: string;
  shipping_address: string;
  transport: string;
  plan: number;
  fact: number;
  different: number;
  product: string;
  contract_type?: string;
  loan_percentage?: number;
  planned_amount?: number;
  actual_payment_amount?: number;
};
export type ContractDetails = {
  nomenclature: string;
  party_sign: string;
  buying_season: string;
  different: number;
  client: string;
  contract_supplement: string;
  manager: string;
  product: string;
};
export type Contract = {
  contract_supplement: string;
  line_of_business: string;
  document_status: string;
  delivery_status: string;
  shipping_warehouse?: string;
  manager?: string;
  contract_type?: string;
  loan_percentage?: number;
  planned_amount?: number;
  actual_payment_amount?: number;
  client?: string;
};
export type AvWarehouseDetail = {
  warehouse: string;
  available: number;
};
export type AvRemains = {
  id: string;
  nomenclature: string;
  party_sign: string;
  buying_season: string;
  division: string;
  line_of_business: string;
  available: number;
  product: string;
  warehouses?: AvWarehouseDetail[];
};
export type GroupRemains = {
  product_id: string;
  remains: number;
};
export type MergedData = {
  id: string;
  product: string;
  quantity: number;
  manager: string;
  order: string;
  client: string;
  product_id: string;
  total_orders: number;
  remains: number;
  [key: string]: unknown; // Позволяет добавлять любые другие поля
};

export type EnoughtRemains = {
  id: string;
  product: string;
  order_q: number;
  remain_q: number;
  enough: boolean;
};
export type MovedData = {
  id: string;
  product: string;
  contract: string;
  date: string;
  line_of_business: string;
  qt_order: string;
  qt_moved: string;
  party_sign: string;
  period: string;
  order: string;
  product_id: string;
  client: string;
  manager: string;
    party_sign_y: string;
};

export type PartyData = {
  crop_year: string;
  germination: string;
  mtn: string;
  origin_country: string;
  weight: string;
};

export type OrdersDetails = {
  id: string;
  nomenclature: string;
  party_sign: string;
  buying_season: string;
  different: number;
  client: string;
  contract_supplement: string;
  manager: string;
  product: string;
  orders_q: number;
  buh: number;
  skl: number;
  qok: string;
  line_of_business?: string;
  delivery_status?: string;
  parties: {
    party: string;
    moved_q: number;
  }[];
  has_draft?: boolean;
  contract_type?: string;
  loan_percentage?: number;
  planned_amount?: number;
  actual_payment_amount?: number;
  document_status?: string;
  orders_q_total?: number;
  orders_q_product_confirmed?: number;
  shipping_warehouse?: string;
};
export type TaskGoogle = {
  kind: string;
  id: string;
  etag: string;
  title: string;
  updated: string;
  selfLink: string;
  position: string;
  notes: string;
  status: string;
  due: string;
  links: [];
  webViewLink: string;
};
export type TaskInner = {
  id: string;
  task: string;
  task_creator: number;
  task_creator_name: string;
  task_id: string;
  task_status: number;
  task_who_changed_id: number;
  task_who_changed_name: string;
};
export type Event = {
  kind: string;
  etag: string;
  id: string;
  status: string;
  htmlLink: string;
  created: string;
  updated: string;
  summary: string;
  description: string;
  location: string;
  colorId: string;
  creator: {
    email: string;
  };
  organizer: {
    email: string;
    displayName: string;
    self: boolean;
  };
  start: {
    dateTime: string;
    timeZone: string;
  };
  end: {
    dateTime: string;
    timeZone: string;
  };
  iCalUID: string;
  sequence: number;
  reminders: {
    useDefault: boolean;
  };
  eventType: string;
};

export type TaskStatus = {
  id: string;
  task_id: string;
  task_creator: number | null;
  task_creator_name: string | null;
  task_status: number;
  task_who_changed_id: number | null;
  task_who_changed_name: string | null;
};
export type User = {
  telegram_id: number;
  username: string;
  first_name: string;
  last_name: string;
  is_allowed: boolean;
  is_guest?: boolean;
  registration_date: string;
  last_activity_date: string;
  is_admin: boolean;
  full_name_for_orders: string;
};

export type InnerEvent = {
  id: string;
  event_id: string;
  event_creator: number | null;
  event_creator_name: string | null;
  event_status: number;
  event_who_changed_id: number | null;
  event_who_changed_name: string | null;
  created_at: string;
  updated_at: string;
  start_event: string;
  event: string;
};
export type DateWithTimeZone = {
  dateTime: string;
  timeZone: string;
};
export type BiRemains = {
  remains_total: [
    {
      product: string;
      buh: number;
      skl: number;
    },
  ];
  remains_with_series: [
    {
      product: string;
      nomenclature_series: string;
      buh: number;
      skl: number;
    },
  ];
};
export type AvailableStock = {
  division: string;
  warehouse: string;
  available: number;
};

export type BiOrdersItem = {
  product: string;
  line_of_business: string;
  qty_needed: number;
  qty_remain: number;
  qty_missing: number;
  available_stock: AvailableStock[];
  orders: {
      moved_qty: string;
    manager: string;
    client: string;
    contract_supplement: string;
    period: string;
    document_status: string;
    delivery_status: string;
    product: string;
    qty: number;
    shipping_warehouse?: string;
    division?: string;
  }[];
  qty_needed_total?: number;
  qty_needed_selected?: number;
  qty_missing_total?: number;
  qty_missing_selected?: number;
  qty_moved_selected?: number;
  qty_remain_skl?: number;
};

export type BiOrders = {
  missing_but_available: BiOrdersItem[];
  missing_and_unavailable: BiOrdersItem[];
  internal_transfers?: BiOrdersItem[];
};

export interface MovedItem {
  'Заявка на відвантаження': string;
  Номенклатура: string;
  Заказано: number;
  Примечание_заказано: string;
  'Партія номенклатури': string;
  Перемещено: number;
  'Вид діяльності': string;
  'Ознака партії': string;
  'Сезон закупівлі': number;
  Товар: string;
  index: number;
}

export interface NoteItem {
  Договор: string;
  Количество_в_примечании: number;
  index: number;
}

export interface Leftover {
  product: string;
  note_text: string;
  total_ordered: number;
  total_moved: number;
  current_moved: MovedItem[];
  current_notes: NoteItem[];
}

export interface MatchingData {
  session_id: string;
  leftovers: {
    [key: string]: Leftover;
  };
}

export interface FiltersState {
  document_status: string[];
  delivery_status: string[];
  warehouse?: string[];
}

export type GeocodedAddress = {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    country?: string;
    state?: string;
    county?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    [key: string]: string | undefined;
  };
  [key: string]: any;
};
export type ClientAddress={
  "id": number,
  "manager": string,
  "client": string,
  "region": string,
  "area": string,
  "commune": string,
  "city": string,
  "address"?: string,
  "latitude": number,
  "longitude": number,
  "representative":string,
  "phone1": string,
  "phone2": string,
  // Дані авто та водія за замовчуванням для самовивозу
  "default_car_make"?: string | null,
  "default_car_number"?: string | null,
  "default_trailer_number"?: string | null,
  "default_driver"?: string | null,
  "default_car_max_weight"?: number | null,
  "default_car_own_weight"?: number | null,
  "default_car_length"?: number | null,
  "default_car_width"?: number | null,
  "default_car_height"?: number | null,
  "default_np_data"?: Record<string, unknown> | null,
}
export type DeliveryItemParty = {
  party: string;
  party_quantity: number;
  moved_q?: number;
  warehouse?: string;
};

export type DeliveryRequestItem = {
  id?: number;
  delivery?: number;
  order_ref?: string;
  product: string;
  quantity: number;
  parties: DeliveryItemParty[];
  line_of_business?: string;
  weight?: number;
  total_weight?: number;
};

export type DeliveryRequest = {
  id: number;
  client: string;
  manager: string;
  address: string;
  contact: string;
  phone: string;
  delivery_date: string;
  comment: string;
  total_weight: number;
  is_custom_address: boolean;
  latitude: number;
  longitude: number;
  created_by: number;
  status: string;
  created_at: string;
  items: DeliveryRequestItem[];
  is_accountant_sent?: boolean;
  accountant_sent_at?: string | null;
  accountant_name?: string | null;
  ttn?: string | null;
  target_warehouse?: string | null;
  previous_status?: string | null;
};

export type DeliveryUpdateItem = {
  product: string;
  quantity: number;
  orderRef: string;
  parties: {
    party: string;
    moved_q: number;
    warehouse?: string;
  }[];
  weight: number;
};

export type WeightCalculationItem = {
  product_id: string;
  nomenclature?: string;
  parties: {
    party: string;
    moved_q: number;
  }[];
};

// Коментар для заявки або товару
export type OrderComment = {
  id: string;
  comment_type: 'order' | 'product'; // тип: для всієї заявки або для товару
  order_ref: string; // посилання на contract_supplement
  product_id?: string; // якщо коментар для товару
  product_name?: string; // назва товару
  comment_text: string; // текст коментаря
  created_by: number;
  created_by_name: string;
  created_at: string;
};

// Payload для створення коментаря
export type CreateOrderCommentPayload = {
  comment_type: 'order' | 'product';
  order_ref: string;
  product_id?: string;
  product_name?: string;
  comment_text: string;
};

// ============= CHAT TYPES =============

// Повідомлення чату
export type ChatMessage = {
  id: string;
  order_ref: string;
  user_id: number; // telegram_id
  user_name: string; // full_name_for_orders
  message_text: string;
  created_at: string;
  updated_at: string;
  is_edited: boolean;
  reply_to_message_id?: string;
};

// Payload для створення повідомлення
export type CreateChatMessagePayload = {
  order_ref: string;
  message_text: string;
  reply_to_message_id?: string;
};

// Payload для оновлення повідомлення
export type UpdateChatMessagePayload = {
  message_text: string;
};

// Дані від Telegram Login Widget (onTelegramAuth callback)
export type TelegramWidgetUser = {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
};

export type ApiResponse = {
  status: string;
  message?: string;
  warnings?: string[];
  [key: string]: unknown;
};

// ============= DELIVERY CHAT TYPES (Web <-> Telegram) =============

export type DeliveryChatSource = 'web' | 'telegram' | 'system';

export type DeliveryChatEventType =
  | 'message'
  | 'delivery_created'
  | 'status_changed'
  | 'date_changed'
  | 'accountant_sent'
  | 'delivery_split';

export type DeliveryTelegramStatus = 'saved' | 'delivered_tg' | 'failed_tg' | 'not_applicable';

export type DeliveryChatMessage = {
  id: string;
  delivery_id: number;
  event_type: DeliveryChatEventType;
  source: DeliveryChatSource;
  author_telegram_id: number | null;
  author_name: string;
  author_role: string;
  message_text: string;
  reply_to_message_id?: string | null;
  telegram_delivery_status: DeliveryTelegramStatus;
  telegram_error?: string | null;
  is_edited: boolean;
  created_at: string;
  updated_at: string;
};

export type DeliveryChatThreadResponse = {
  delivery_id: number;
  manager_name?: string | null;
  manager_telegram_linked: boolean;
  manager_username?: string | null;
  messages: DeliveryChatMessage[];
};

export type DeliveryChatSummary = {
  delivery_id: number;
  total_count: number;
  unread_count: number;
  last_message_text?: string | null;
  last_message_author?: string | null;
  last_message_source?: DeliveryChatSource | null;
  last_message_at?: string | null;
};

export type DeliveryChatSummariesResponse = {
  summaries: Record<number, DeliveryChatSummary>;
};

export type CreateDeliveryChatMessagePayload = {
  message_text: string;
  reply_to_message_id?: string;
};

export type UpdateDeliveryChatMessagePayload = {
  message_text: string;
};


