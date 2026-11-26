export interface Household {
  id: string;
  name: string;
  join_code: string;
  avoid_allergens: string[];
  /** día del mes en que empieza el ciclo de compra (1 = mes natural) */
  cycle_start_day?: number;
  created_at?: string;
}

export interface Member {
  household_id: string;
  user_id: string;
  display_name: string;
  created_at?: string;
}

export interface Supermarket {
  id: string;
  household_id: string;
  name: string;
  color: string;
  sort_order: number;
}

export interface Family {
  id: string;
  household_id: string;
  name: string;
  sort_order: number;
}

export interface Product {
  id: string;
  household_id: string;
  name: string;
  barcode: string | null;
  image_url: string | null;
  allergens: string[];
  family_id: string | null;
  supermarket_id: string | null;
  stock: number;
  min_stock: number;
  occasional: boolean;
  on_list: boolean;
  in_cart: boolean;
  buy_qty: number | null;
  created_at?: string;
}

export type ReceiptSource = 'claude' | 'ocr' | 'manual';

export interface Receipt {
  id: string;
  household_id: string;
  supermarket_id: string | null;
  purchased_at: string; // AAAA-MM-DD
  total: number;
  source: ReceiptSource;
  created_at?: string;
}

export interface ReceiptLine {
  id: string;
  receipt_id: string;
  household_id: string;
  product_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface Alias {
  household_id: string;
  alias: string;
  product_id: string;
}

export interface Data {
  households: Household[];
  members: Member[];
  supermarkets: Supermarket[];
  families: Family[];
  products: Product[];
  receipts: Receipt[];
  lines: ReceiptLine[];
  aliases: Alias[];
}
