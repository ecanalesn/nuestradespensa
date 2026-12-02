/**
 * Modo demo: una despensa de ejemplo que vive solo en memoria.
 * Sirve para probar la app sin cuenta; no usa Supabase y se pierde al salir.
 */
import { aliasKey } from './receipt';
import type { Data, Favorite, PriceNote, Product, Receipt, ReceiptLine } from './types';

export const DEMO_HID = 'demo';
const FLAG = 'demo';

export function isDemoActive() {
  try {
    return sessionStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

export function setDemoActive(on: boolean) {
  try {
    if (on) sessionStorage.setItem(FLAG, '1');
    else sessionStorage.removeItem(FLAG);
  } catch {}
}

/** Generador pseudoaleatorio con semilla: la demo sale igual cada vez */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const day = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

type Super = 'mercadona' | 'lidl' | 'dia';

interface Seed {
  name: string;
  /** texto con el que aparece en los tickets */
  ticket: string;
  family: string;
  super: Super;
  stock: number;
  min: number;
  pack?: number;
  size?: string;
  allergens?: string[];
  occasional?: boolean;
  /** precio del envase en cada supermercado (sin el ruido de cada compra) */
  prices: Partial<Record<Super, number>>;
}

const SEEDS: Seed[] = [
  { name: 'Leche semidesnatada', ticket: 'LECHE SEMI 6X1L', family: 'lacteos', super: 'mercadona', stock: 4, min: 2, pack: 6, size: '1 l', allergens: ['en:milk'], prices: { mercadona: 5.34, lidl: 5.1, dia: 5.7 } },
  { name: 'Yogur natural', ticket: 'YOGUR NATURAL 8U', family: 'lacteos', super: 'lidl', stock: 1, min: 2, pack: 8, size: '125 g', allergens: ['en:milk'], prices: { mercadona: 1.75, lidl: 1.59, dia: 1.89 } },
  { name: 'Huevos camperos', ticket: 'HUEVOS CAMPEROS 12U', family: 'lacteos', super: 'mercadona', stock: 6, min: 4, pack: 12, allergens: ['en:eggs'], prices: { mercadona: 3.1, lidl: 2.99, dia: 3.35 } },
  { name: 'Queso rallado', ticket: 'QUESO RALLADO 200G', family: 'lacteos', super: 'mercadona', stock: 0, min: 1, size: '200 g', allergens: ['en:milk'], prices: { mercadona: 1.85, dia: 2.05 } },
  { name: 'Macarrones', ticket: 'MACARRON 1KG', family: 'despensa', super: 'mercadona', stock: 2, min: 1, size: '1 kg', allergens: ['en:gluten'], prices: { mercadona: 1.3, lidl: 1.15, dia: 1.39 } },
  { name: 'Arroz redondo', ticket: 'ARROZ REDONDO 1KG', family: 'despensa', super: 'lidl', stock: 1, min: 1, size: '1 kg', prices: { mercadona: 1.45, lidl: 1.29 } },
  { name: 'Atún en aceite de oliva', ticket: 'ATUN AC.OLIVA 3X80G', family: 'despensa', super: 'mercadona', stock: 2, min: 3, pack: 3, size: '80 g', allergens: ['en:fish'], prices: { mercadona: 3.6, lidl: 3.29, dia: 3.95 } },
  { name: 'Tomate triturado', ticket: 'TOMATE TRITURADO 400G', family: 'despensa', super: 'dia', stock: 3, min: 2, size: '400 g', prices: { mercadona: 0.75, dia: 0.69 } },
  { name: 'Aceite de oliva virgen extra', ticket: 'AC.OLIVA V.EXTRA 1L', family: 'despensa', super: 'lidl', stock: 1, min: 1, size: '1 l', prices: { mercadona: 7.95, lidl: 7.49, dia: 8.25 } },
  { name: 'Galletas María', ticket: 'GALLETA MARIA 800G', family: 'despensa', super: 'mercadona', stock: 0, min: 1, size: '800 g', allergens: ['en:gluten'], prices: { mercadona: 1.6, dia: 1.75 } },
  { name: 'Plátanos', ticket: 'PLATANO CANARIAS', family: 'fruta', super: 'mercadona', stock: 5, min: 4, prices: { mercadona: 0.35, lidl: 0.33 } },
  { name: 'Tomates', ticket: 'TOMATE PERA 1KG', family: 'fruta', super: 'lidl', stock: 0, min: 1, size: '1 kg', prices: { mercadona: 2.2, lidl: 1.99, dia: 2.39 } },
  { name: 'Cebollas', ticket: 'CEBOLLA MALLA 2KG', family: 'fruta', super: 'dia', stock: 1, min: 1, size: '2 kg', prices: { mercadona: 2.5, dia: 2.29 } },
  { name: 'Pechuga de pollo', ticket: 'PECHUGA POLLO FILETE', family: 'carne', super: 'mercadona', stock: 1, min: 1, size: '500 g', prices: { mercadona: 4.25, lidl: 4.1 } },
  { name: 'Agua mineral', ticket: 'AGUA MINERAL 6X1,5L', family: 'bebidas', super: 'lidl', stock: 3, min: 2, pack: 6, size: '1,5 l', prices: { mercadona: 1.68, lidl: 1.5, dia: 1.8 } },
  { name: 'Café molido', ticket: 'CAFE MOLIDO NAT 250G', family: 'bebidas', super: 'mercadona', stock: 1, min: 1, size: '250 g', prices: { mercadona: 2.85, lidl: 2.65 } },
  { name: 'Detergente', ticket: 'DETERGENTE LIQ 40LAV', family: 'limpieza', super: 'dia', stock: 1, min: 1, prices: { mercadona: 6.5, dia: 5.95 } },
  { name: 'Papel higiénico', ticket: 'PAPEL HIGIENICO 12R', family: 'limpieza', super: 'mercadona', stock: 4, min: 2, pack: 12, prices: { mercadona: 4.5, lidl: 4.25 } },
  { name: 'Turrón de almendra', ticket: 'TURRON BLANDO 200G', family: 'despensa', super: 'mercadona', stock: 0, min: 0, size: '200 g', allergens: ['en:nuts'], occasional: true, prices: { mercadona: 2.95 } },
];

export function demoData(today = new Date()): Data {
  const rnd = seeded(42);
  const hid = DEMO_HID;
  const now = today.toISOString();

  const supers = [
    { key: 'mercadona' as Super, id: 'demo-s-mercadona', name: 'Mercadona', color: '#2f6650' },
    { key: 'lidl' as Super, id: 'demo-s-lidl', name: 'Lidl', color: '#0f5fa8' },
    { key: 'dia' as Super, id: 'demo-s-dia', name: 'Dia', color: '#c2410c' },
  ];
  const superId = (k: Super) => supers.find((s) => s.key === k)!.id;

  const families = [
    ['lacteos', 'Lácteos y huevos'],
    ['despensa', 'Despensa'],
    ['fruta', 'Fruta y verdura'],
    ['carne', 'Carne y pescado'],
    ['bebidas', 'Bebidas'],
    ['limpieza', 'Limpieza e higiene'],
  ].map(([key, name], i) => ({ key, id: 'demo-f-' + key, household_id: hid, name, sort_order: i }));
  const familyId = (k: string) => families.find((f) => f.key === k)!.id;

  const products: Product[] = SEEDS.map((s, i) => ({
    id: 'demo-p-' + i,
    household_id: hid,
    name: s.name,
    barcode: null,
    image_url: null,
    allergens: s.allergens ?? [],
    family_id: familyId(s.family),
    supermarket_id: superId(s.super),
    stock: s.stock,
    min_stock: s.min,
    occasional: s.occasional ?? false,
    on_list: s.occasional ?? false,
    in_cart: false,
    buy_qty: null,
    pack_units: s.pack ?? 1,
    size: s.size ?? null,
    created_at: now,
  }));

  // Una compra por semana durante unas 10 semanas, rotando supermercados
  const receipts: Receipt[] = [];
  const lines: ReceiptLine[] = [];
  const order: Super[] = ['mercadona', 'lidl', 'mercadona', 'dia'];
  for (let w = 0; w < 10; w++) {
    const date = new Date(today);
    date.setDate(date.getDate() - 3 - w * 7);
    const sup = order[w % order.length];
    const rid = `demo-r-${w}`;
    const bought = SEEDS.map((s, i) => ({ s, i })).filter(({ s }) => !s.occasional && s.prices[sup] && rnd() < 0.55);
    let total = 0;
    bought.forEach(({ s, i }, n) => {
      // los precios suben un poco con el tiempo y varían de una compra a otra
      const unit = round2(s.prices[sup]! * (1 - w * 0.004) * (0.97 + rnd() * 0.06));
      const qty = s.name === 'Plátanos' ? 5 + Math.floor(rnd() * 3) : rnd() < 0.2 ? 2 : 1;
      const lineTotal = round2(unit * qty);
      total += lineTotal;
      lines.push({
        id: `${rid}-l${n}`,
        receipt_id: rid,
        household_id: hid,
        product_id: products[i].id,
        description: s.ticket,
        quantity: qty,
        unit_price: unit,
        line_total: lineTotal,
        pack_units: null,
        size: null,
        family_id: products[i].family_id,
      });
    });
    receipts.push({
      id: rid,
      household_id: hid,
      supermarket_id: superId(sup),
      purchased_at: day(date),
      total: round2(total),
      source: w % 3 === 0 ? 'ocr' : 'claude',
      created_at: date.toISOString(),
    });
  }

  const aliases = SEEDS.map((s, i) => ({ household_id: hid, alias: aliasKey(s.ticket), product_id: products[i].id }));

  const favorites: Favorite[] = [
    { id: 'demo-fav-0', household_id: hid, supermarket_id: superId('lidl'), name: 'Pan de masa madre', note: 'Los jueves sale recién hecho', product_id: null, sort_order: 0, created_at: now },
    { id: 'demo-fav-1', household_id: hid, supermarket_id: superId('mercadona'), name: 'Queso rallado', note: null, product_id: products[3].id, sort_order: 1, created_at: now },
    { id: 'demo-fav-2', household_id: hid, supermarket_id: superId('dia'), name: 'Detergente', note: 'Mirar si está en oferta 3x2', product_id: products[16].id, sort_order: 2, created_at: now },
  ];

  const seen = new Date(today);
  seen.setDate(seen.getDate() - 5);
  const priceNotes: PriceNote[] = [
    { id: 'demo-n-0', household_id: hid, product_id: products[8].id, supermarket_id: superId('dia'), price: 7.99, pack_units: 1, size: '1 l', seen_at: day(seen), created_at: now },
    { id: 'demo-n-1', household_id: hid, product_id: products[15].id, supermarket_id: superId('dia'), price: 2.99, pack_units: 1, size: '250 g', seen_at: day(seen), created_at: now },
  ];

  return {
    households: [{ id: hid, name: 'Casa de demostración', join_code: 'DEMO24', avoid_allergens: ['en:nuts'], cycle_start_day: 26, created_at: now }],
    members: [{ household_id: hid, user_id: 'demo-user', display_name: 'Invitada', created_at: now }],
    supermarkets: supers.map((s, i) => ({ id: s.id, household_id: hid, name: s.name, color: s.color, sort_order: i })),
    families: families.map(({ key: _key, ...f }) => f),
    products,
    receipts,
    lines,
    aliases,
    favorites,
    priceNotes,
  };
}
