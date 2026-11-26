import type { Family, Product, Receipt, ReceiptLine, Supermarket } from './types';
import { daysBetween, normalize } from './format';

// ---------- lista de la compra ----------

export const isLow = (p: Product) => !p.occasional && p.stock < p.min_stock;
export const needsBuying = (p: Product) => p.on_list || isLow(p);
export const buyQty = (p: Product) =>
  p.buy_qty ?? (p.occasional ? 1 : Math.max(1, Math.ceil(p.min_stock - p.stock)));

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

// ---------- precios ----------

export interface PricePoint {
  date: string;
  supermarketId: string | null;
  unit: number;
  receiptId: string;
}

export interface SuperStat {
  supermarketId: string | null;
  last: number;
  lastDate: string;
  avg: number;
  min: number;
  count: number;
}

/** Puntos de precio por producto, ordenados por fecha */
export function buildPriceIndex(receipts: Receipt[], lines: ReceiptLine[]) {
  const rById = new Map(receipts.map((r) => [r.id, r]));
  const idx = new Map<string, PricePoint[]>();
  for (const l of lines) {
    if (!l.product_id || l.unit_price <= 0) continue;
    const r = rById.get(l.receipt_id);
    if (!r) continue;
    const arr = idx.get(l.product_id) ?? [];
    arr.push({ date: r.purchased_at, supermarketId: r.supermarket_id, unit: l.unit_price, receiptId: r.id });
    idx.set(l.product_id, arr);
  }
  for (const arr of idx.values()) arr.sort((a, b) => a.date.localeCompare(b.date));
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

/** Supermercado donde el último precio pagado es más bajo (solo si hay 2 o más recientes para comparar) */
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
  paid: number; // precio unitario pagado (el más alto del ciclo)
  paidSuper: string | null;
  bestSuper: string;
  bestPrice: number;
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
    if (!others.size) continue;
    compared++;
    const best = [...others.values()].sort((a, b) => a.unit - b.unit)[0];
    const diff = l.unit_price - best.unit;
    if (diff < 0.005) continue;
    const s = diff * l.quantity;
    const cur = byProduct.get(l.product_id);
    if (cur) {
      cur.saving += s;
      if (l.unit_price > cur.paid) Object.assign(cur, { paid: l.unit_price, paidSuper: r.supermarket_id });
      if (best.unit < cur.bestPrice) Object.assign(cur, { bestPrice: best.unit, bestSuper: best.supermarketId! });
    } else {
      byProduct.set(l.product_id, {
        productId: l.product_id,
        paid: l.unit_price,
        paidSuper: r.supermarket_id,
        bestSuper: best.supermarketId!,
        bestPrice: best.unit,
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
