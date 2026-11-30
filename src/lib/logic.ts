import type { Family, PriceNote, Product, Receipt, ReceiptLine, Supermarket } from './types';
import { daysBetween, eur, normalize } from './format';

// ---------- lista de la compra ----------

export const isLow = (p: Product) => !p.occasional && p.stock < p.min_stock;
export const needsBuying = (p: Product) => p.on_list || isLow(p);

/** Unidades por envase del producto (1 si se compra suelto) */
export const productPack = (p: Pick<Product, 'pack_units'>) => (p.pack_units && p.pack_units > 0 ? p.pack_units : 1);
/** Mínimo por defecto: un pack pasa a la lista cuando queda 1; lo suelto, al llegar a 0 */
export const defaultMin = (pack: number) => (pack > 1 ? 2 : 1);

/** Envases que hay que comprar */
export const buyQty = (p: Product) =>
  p.buy_qty ?? (p.occasional ? 1 : Math.max(1, Math.ceil((p.min_stock - p.stock) / productPack(p))));

/** «2 packs de 6» / «1» */
export const buyLabel = (p: Product) => {
  const n = buyQty(p);
  const pack = productPack(p);
  return pack > 1 ? `${n} ${n === 1 ? 'pack' : 'packs'} de ${pack}` : `×${n}`;
};

/** Cuándo pasa a la lista: «cuando quede 1», «al llegar a 0» */
export function restockRule(p: Product) {
  const left = p.min_stock - 1;
  if (!Number.isInteger(p.min_stock) || left < 0) return `mínimo ${p.min_stock}`;
  if (left === 0) return 'a la lista al llegar a 0';
  return `a la lista cuando ${left === 1 ? 'quede 1' : `queden ${left}`}`;
}

// ---------- orden ----------

export const bySort = <T extends { sort_order: number; name: string }>(a: T, b: T) =>
  a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'es');

export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'es');

/** Agrupa por familia respetando el orden de las familias; "Sin familia" al final */
export function groupByFamily<T extends { family_id: string | null }>(items: T[], families: Family[]) {
  const ordered = [...families].sort(bySort);
  const groups: { id: string; name: string; items: T[] }[] = ordered.map((f) => ({ id: f.id, name: f.name, items: [] }));
  const none = { id: 'none', name: 'Sin familia', items: [] as T[] };
  const idx = new Map(groups.map((g) => [g.id, g]));
  for (const it of items) (it.family_id && idx.get(it.family_id) ? idx.get(it.family_id)! : none).items.push(it);
  return [...groups, none].filter((g) => g.items.length);
}

/** Parecido entre dos nombres (0 a 1), tolerante a abreviaturas de ticket */
export function nameScore(a: string, b: string) {
  const ta = normalize(a).split(' ').filter((t) => t.length >= 3 && !/^\d/.test(t));
  const tb = normalize(b).split(' ').filter((t) => t.length >= 3 && !/^\d/.test(t));
  if (!ta.length || !tb.length) return 0;
  let hits = 0;
  for (const t of ta) if (tb.some((x) => x.startsWith(t) || t.startsWith(x))) hits++;
  return hits / Math.min(ta.length, tb.length);
}

export function matchesSearch(name: string, q: string) {
  const nq = normalize(q);
  if (!nq) return true;
  const nn = normalize(name);
  return nq.split(' ').every((t) => nn.includes(t));
}

// ---------- envases ----------

/**
 * Unidades que trae cada envase según el texto del ticket:
 * «TOMATE FRITO 3U», «6 ud. Leche», «Yogur 4x110 g», «MINI BURGO X 6», «pack de 4». Si no lo dice, 1.
 */
export function detectPack(text: string) {
  const t = normalize(text);
  const m =
    t.match(/\b(\d{1,2}) ?x ?\d+ ?(?:g|gr|grs|kg|ml|cl|l|lt)\b/) ??
    t.match(/\b(\d{1,2}) ?(?:u|ud|uds|unid|unids|unidades)\b/) ??
    t.match(/\bpack (?:de )?(\d{1,2})\b/) ??
    t.match(/\b(\d{1,2}) ?pack\b/) ??
    t.match(/\bx ?(\d{1,2})\b/);
  const n = m ? Number(m[1]) : 1;
  return n >= 2 && n <= 48 ? n : 1;
}

/** Unidades por envase de una línea: la indicada a mano o, si no, la que se deduce del texto */
export const linePack = (l: { description: string; pack_units?: number | null }) =>
  l.pack_units && l.pack_units > 0 ? l.pack_units : detectPack(l.description);

// ---------- tamaños ----------

export interface Size {
  /** cantidad de cada unidad, en gramos o mililitros */
  qty: number;
  kind: 'g' | 'ml';
}

const UNIT_RE = '(kg|kilos?|g|gr|grs|gramos|l|lt|litros?|ml|cl)';
const toSize = (n: number, u: string): Size | null => {
  if (!(n > 0)) return null;
  if (/^k/.test(u)) return { qty: n * 1000, kind: 'g' };
  if (/^g/.test(u)) return { qty: n, kind: 'g' };
  if (u === 'ml') return { qty: n, kind: 'ml' };
  if (u === 'cl') return { qty: n * 10, kind: 'ml' };
  return { qty: n * 1000, kind: 'ml' };
};

/**
 * Tamaño de cada unidad según el texto: «Tomate frito SOLÍS lata 140 g» → 140 g, «Yogur 4x110 g» → 110 g,
 * «Agua 1,5 l» → 1500 ml, «33cl» → 330 ml. null si no lo dice.
 */
export function detectSize(text: string | null | undefined): Size | null {
  if (!text) return null;
  const t = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d),(\d)/g, '$1.$2');
  const multi = t.match(new RegExp(`\\b\\d{1,2} ?x ?(\\d+(?:\\.\\d+)?) ?${UNIT_RE}\\b`));
  if (multi) return toSize(Number(multi[1]), multi[2]);
  // «protein 22g» o «azúcar 5 g» no son el tamaño
  const all = [...t.matchAll(new RegExp(`(\\d+(?:\\.\\d+)?) ?${UNIT_RE}\\b`, 'g'))].filter(
    (m) => !/(protein\w*|proteina\w*|azucar\w*|grasa\w*) ?$/.test(t.slice(0, m.index)),
  );
  const last = all[all.length - 1];
  return last ? toSize(Number(last[1]), last[2]) : null;
}

/** «140 g», «1 l», «330 ml» */
export function fmtSize(s: Size) {
  if (s.kind === 'g') return s.qty >= 1000 ? `${+(s.qty / 1000).toFixed(3)} kg` : `${+s.qty.toFixed(1)} g`;
  return s.qty >= 1000 ? `${+(s.qty / 1000).toFixed(3)} l` : `${+s.qty.toFixed(1)} ml`;
}

/** Tamaño de cada unidad de un producto (campo «tamaño» o, si no, el que diga su nombre) */
export const productSize = (p: Pick<Product, 'size' | 'name'>) => detectSize(p.size) ?? detectSize(p.name);

// ---------- precios ----------

/** Cómo se comparan los precios de un producto: por kilo, por litro o por unidad */
export type Metric = 'kg' | 'l' | 'ud';

export interface PricePoint {
  date: string;
  supermarketId: string | null;
  /** lo que se compara: precio por kg, por litro o por unidad según metric */
  unit: number;
  metric: Metric;
  /** cuánto trae el envase en esa medida (kg, litros o unidades) */
  amount: number;
  /** precio pagado por envase */
  paid: number;
  /** unidades por envase */
  pack: number;
  /** ticket del que sale; null si es un precio anotado en la tienda */
  receiptId: string | null;
  /** línea de ticket de la que sale */
  lineId: string | null;
}

export interface PriceScale {
  /** por cuánto multiplicar el precio comparado para enseñarlo */
  factor: number;
  /** '' (precio del envase), '/kg', '/l' o '/ud' */
  suffix: '' | '/kg' | '/l' | '/ud';
  metric: Metric;
}

/**
 * Cómo enseñar los precios de un producto. Si todas las compras son del mismo envase, lo que se paga por él;
 * si hay envases de distinto tamaño, por kilo o litro (si se sabe el tamaño) o por unidad.
 */
export function priceScale(points?: PricePoint[]): PriceScale {
  const pts = points ?? [];
  const metric: Metric = pts[0]?.metric ?? 'ud';
  const amounts = new Set(pts.map((p) => Math.round(p.amount * 10000)));
  if (amounts.size === 1) return { factor: pts[0].amount, suffix: '', metric };
  return { factor: 1, suffix: metric === 'kg' ? '/kg' : metric === 'l' ? '/l' : '/ud', metric };
}

export const fmtPrice = (price: number, s: PriceScale) => `${eur(price * s.factor)}${s.suffix}`;

export interface SuperStat {
  supermarketId: string | null;
  last: number;
  lastDate: string;
  avg: number;
  min: number;
  count: number;
}

interface RawPoint {
  date: string;
  supermarketId: string | null;
  paid: number;
  pack: number;
  size: Size | null;
  receiptId: string | null;
  lineId: string | null;
}

/**
 * Puntos de precio por producto (tickets y precios anotados), ordenados por fecha.
 * Si de todos se sabe el tamaño (gramos o ml), se comparan por kilo o litro; si no, por unidad.
 */
export function buildPriceIndex(receipts: Receipt[], lines: ReceiptLine[], notes: PriceNote[] = [], products: Product[] = []) {
  const rById = new Map(receipts.map((r) => [r.id, r]));
  const pById = new Map(products.map((p) => [p.id, p]));
  const fallback = (productId: string) => {
    const p = pById.get(productId);
    return p ? productSize(p) : null;
  };
  const raw = new Map<string, RawPoint[]>();
  const push = (id: string, pt: RawPoint) => raw.set(id, [...(raw.get(id) ?? []), pt]);

  for (const l of lines) {
    if (!l.product_id || l.unit_price <= 0) continue;
    const r = rById.get(l.receipt_id);
    if (!r) continue;
    // lo que va al peso («Pechuga… kg», 0,652 kg) tiene el precio por kilo
    const byWeight = !Number.isInteger(l.quantity) && /\bkg\b/i.test(l.description) && !detectSize(l.description);
    const size = byWeight ? { qty: 1000, kind: 'g' as const } : (detectSize(l.size) ?? detectSize(l.description) ?? fallback(l.product_id));
    push(l.product_id, {
      date: r.purchased_at,
      supermarketId: r.supermarket_id,
      paid: l.unit_price,
      pack: byWeight ? 1 : linePack(l),
      size,
      receiptId: r.id,
      lineId: l.id,
    });
  }
  for (const n of notes) {
    if (!n.product_id || n.price <= 0) continue;
    push(n.product_id, {
      date: n.seen_at,
      supermarketId: n.supermarket_id,
      paid: n.price,
      pack: n.pack_units > 0 ? n.pack_units : 1,
      size: detectSize(n.size) ?? fallback(n.product_id),
      receiptId: null,
      lineId: null,
    });
  }

  const idx = new Map<string, PricePoint[]>();
  for (const [id, pts] of raw) {
    const kind = pts[0].size?.kind;
    const metric: Metric = kind && pts.every((p) => p.size?.kind === kind) ? (kind === 'g' ? 'kg' : 'l') : 'ud';
    const arr = pts.map((p): PricePoint => {
      const amount = metric === 'ud' ? p.pack : (p.pack * p.size!.qty) / 1000;
      return {
        date: p.date,
        supermarketId: p.supermarketId,
        unit: p.paid / amount,
        metric,
        amount,
        paid: p.paid,
        pack: p.pack,
        receiptId: p.receiptId,
        lineId: p.lineId,
      };
    });
    arr.sort((a, b) => a.date.localeCompare(b.date));
    idx.set(id, arr);
  }
  return idx;
}

export function superStats(points: PricePoint[] | undefined): SuperStat[] {
  if (!points?.length) return [];
  const m = new Map<string, PricePoint[]>();
  for (const p of points) {
    const k = p.supermarketId ?? '';
    m.set(k, [...(m.get(k) ?? []), p]);
  }
  return [...m.entries()]
    .map(([k, ps]) => {
      const last = ps[ps.length - 1];
      const sum = ps.reduce((s, p) => s + p.unit, 0);
      return {
        supermarketId: k || null,
        last: last.unit,
        lastDate: last.date,
        avg: sum / ps.length,
        min: Math.min(...ps.map((p) => p.unit)),
        count: ps.length,
      };
    })
    .sort((a, b) => a.last - b.last);
}

/** Días a partir de los cuales un precio se considera antiguo frente al más reciente del producto */
export const STALE_DAYS = 90;

/** true si el último precio de ese súper es muy antiguo comparado con la compra más reciente del producto */
export function isStale(stat: SuperStat, all: SuperStat[]) {
  const newest = all.reduce((m, s) => (s.lastDate > m ? s.lastDate : m), '');
  return daysBetween(newest, stat.lastDate) > STALE_DAYS;
}

/**
 * Supermercado donde el último precio (por kilo, litro o unidad) es más bajo (solo si hay 2 o más recientes para comparar).
 * price y saving van en esa medida: para enseñarlos, usar fmtPrice con priceScale.
 */
export function cheapest(points: PricePoint[] | undefined) {
  const all = superStats(points).filter((s) => s.supermarketId);
  const stats = all.filter((s) => !isStale(s, all));
  if (stats.length < 2) return null;
  const best = stats[0];
  const other = stats[1];
  return { supermarketId: best.supermarketId!, price: best.last, saving: other.last - best.last };
}

export interface Saving {
  productId: string;
  paid: number; // precio pagado por kg, litro o unidad (el más alto del ciclo)
  paidSuper: string | null;
  bestSuper: string;
  bestPrice: number; // en la misma medida
  scale: PriceScale;
  saving: number; // ahorro total en el ciclo
}

/**
 * Para cada línea, el precio más bajo en OTRO supermercado con una compra cercana en el tiempo
 * (±STALE_DAYS días). Devuelve lo que se podría haber ahorrado, agrupado por producto.
 */
export function savingsFor(
  lines: ReceiptLine[],
  receipts: Receipt[],
  index: Map<string, PricePoint[]>,
): { items: Saving[]; total: number; compared: number } {
  const rById = new Map(receipts.map((r) => [r.id, r]));
  const byProduct = new Map<string, Saving>();
  const byLine = new Map<string, PricePoint>();
  for (const pts of index.values()) for (const p of pts) if (p.lineId) byLine.set(p.lineId, p);
  let compared = 0;
  for (const l of lines) {
    if (!l.product_id || l.unit_price <= 0 || l.quantity <= 0) continue;
    const r = rById.get(l.receipt_id);
    if (!r) continue;
    // último precio de cada otro súper dentro de la ventana de tiempo
    const others = new Map<string, PricePoint>();
    for (const p of index.get(l.product_id) ?? []) {
      if (!p.supermarketId || p.supermarketId === r.supermarket_id) continue;
      if (Math.abs(daysBetween(p.date, r.purchased_at)) > STALE_DAYS) continue;
      const prev = others.get(p.supermarketId);
      if (!prev || Math.abs(daysBetween(p.date, r.purchased_at)) < Math.abs(daysBetween(prev.date, r.purchased_at)))
        others.set(p.supermarketId, p);
    }
    const own = byLine.get(l.id);
    if (!others.size || !own) continue;
    compared++;
    const unit = own.unit;
    const best = [...others.values()].sort((a, b) => a.unit - b.unit)[0];
    const diff = unit - best.unit;
    if (diff * own.amount < 0.005) continue;
    // cantidad: envases o, si va al peso, kilos (el envase es 1 kg)
    const s = diff * own.amount * l.quantity;
    const cur = byProduct.get(l.product_id);
    if (cur) {
      cur.saving += s;
      if (unit > cur.paid) Object.assign(cur, { paid: unit, paidSuper: r.supermarket_id });
      if (best.unit < cur.bestPrice) Object.assign(cur, { bestPrice: best.unit, bestSuper: best.supermarketId! });
    } else {
      byProduct.set(l.product_id, {
        productId: l.product_id,
        paid: unit,
        paidSuper: r.supermarket_id,
        bestSuper: best.supermarketId!,
        bestPrice: best.unit,
        scale: priceScale(index.get(l.product_id)),
        saving: s,
      });
    }
  }
  const items = [...byProduct.values()].sort((a, b) => b.saving - a.saving);
  return { items, total: items.reduce((t, x) => t + x.saving, 0), compared };
}

export const DEFAULT_CYCLE_START = 26;
export const cycleStartOf = (h: { cycle_start_day?: number } | undefined) => h?.cycle_start_day ?? DEFAULT_CYCLE_START;

export const superName =(supers: Supermarket[], id: string | null) =>
  supers.find((s) => s.id === id)?.name ?? 'Sin supermercado';
export const superColor = (supers: Supermarket[], id: string | null) =>
  supers.find((s) => s.id === id)?.color ?? '#a1a1aa';
