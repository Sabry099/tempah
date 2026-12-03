export type Shop = {
  id: string;
  owner_id: string;
  slug: string;
  name: string;
  tagline: string | null;
  whatsapp: string | null;
  pickup_info: string | null;
  payment_info: string | null;
  accepting_orders: boolean;
  /** "HH:MM:SS": orders for a date must be placed before this time the day before. null = same-day OK */
  order_cutoff: string | null;
  created_at: string;
};

export type MenuItem = {
  id: string;
  shop_id: string;
  name: string;
  description: string | null;
  unit: string | null;
  price_cents: number;
  /** max quantity across all orders for one day; null = unlimited */
  daily_limit: number | null;
  available: boolean;
  sort_order: number;
};

export type OrderStatus = "new" | "confirmed" | "ready" | "completed" | "cancelled";

export type OrderItem = {
  id?: string;
  name: string;
  unit: string | null;
  qty: number;
  unit_price_cents: number;
  line_no?: number;
};

export type Order = {
  id: string;
  shop_id: string;
  order_no: number;
  customer_name: string;
  customer_phone: string;
  fulfil_date: string;
  fulfil_time: string | null;
  fulfil_method: "pickup" | "delivery";
  address: string | null;
  notes: string | null;
  status: OrderStatus;
  paid: boolean;
  total_cents: number;
  created_at: string;
  order_items: OrderItem[];
};

export type PublicOrder = Omit<Order, "shop_id" | "customer_phone" | "order_items"> & {
  items: OrderItem[];
  shop: Pick<Shop, "name" | "slug" | "whatsapp" | "pickup_info" | "payment_info">;
};
