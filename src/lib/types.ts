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
  /** cantidad a comprar, en envases (si se fija a mano) */
  buy_qty: number | null;
  /** unidades que trae cada envase (pack de 6 = 6); el stock se cuenta en unidades */
  pack_units?: number;
  /** tamaño de cada unidad: «140 g», «1 l» (para comparar por kilo o litro) */
  size?: string | null;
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
  /** unidades que trae cada envase (pack de 3 = 3); null = se deduce del texto del ticket */
  pack_units?: number | null;
  /** tamaño de cada unidad («140 g»); null = se deduce del texto o del producto */
  size?: string | null;
  /** familia para el gasto: la del producto o, si no tiene (bolsa, producto borrado…), esta */
  family_id?: string | null;
}

export interface Alias {
  household_id: string;
  alias: string;
  product_id: string;
}

export interface Favorite {
  id: string;
  household_id: string;
  supermarket_id: string | null;
  name: string;
  note: string | null;
  /** producto de la despensa con el que se mete en la lista */
  product_id: string | null;
  sort_order: number;
  created_at?: string;
}

/** Precio visto en la tienda sin comprar */
export interface PriceNote {
  id: string;
  household_id: string;
  product_id: string;
  supermarket_id: string | null;
  /** precio del envase */
  price: number;
  pack_units: number;
  /** tamaño de cada unidad («205 g») */
  size?: string | null;
  seen_at: string; // AAAA-MM-DD
  created_at?: string;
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
  favorites: Favorite[];
  priceNotes: PriceNote[];
}
