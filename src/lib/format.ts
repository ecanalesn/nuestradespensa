const eurFmt = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const numFmt = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const monthShortFmt = new Intl.DateTimeFormat('es-ES', { month: 'short' });

export const eur = (n: number) => eurFmt.format(n || 0);
export const num = (n: number) => numFmt.format(n || 0);

function parseIsoDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export const fmtDate = (iso: string) => dateFmt.format(parseIsoDate(iso));
export const monthKey = (iso: string) => iso.slice(0, 7);
export const monthLabel = (key: string) => {
  const s = monthFmt.format(parseIsoDate(key + '-01'));
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const monthShort = (key: string) => monthShortFmt.format(parseIsoDate(key + '-01')).replace('.', '');

const pad2 = (n: number) => String(n).padStart(2, '0');
const shortDayFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
const toIso = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/**
 * Ciclo de compra. Con inicio el día 26, lo comprado del 26 de octubre al 25 de noviembre
 * es el ciclo «2026-11» (la compra de noviembre). Con inicio el día 1 es el mes natural.
 */
export function cycleKey(iso: string, startDay: number) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (startDay > 1 && d >= startDay) {
    const next = new Date(y, m, 1);
    return `${next.getFullYear()}-${pad2(next.getMonth() + 1)}`;
  }
  return `${y}-${pad2(m)}`;
}

export function cycleRange(key: string, startDay: number) {
  const [y, m] = key.split('-').map(Number);
  if (startDay <= 1) return { from: toIso(new Date(y, m - 1, 1)), to: toIso(new Date(y, m, 0)) };
  return { from: toIso(new Date(y, m - 2, startDay)), to: toIso(new Date(y, m - 1, startDay - 1)) };
}

export function cycleRangeLabel(key: string, startDay: number) {
  const { from, to } = cycleRange(key, startDay);
  const f = (iso: string) => shortDayFmt.format(parseIsoDate(iso)).replace('.', '');
  return `${f(from)} – ${f(to)}`;
}

/** Las últimas n claves de ciclo, de la más antigua a la actual */
export function lastCycles(n: number, startDay: number) {
  const current = cycleKey(todayIso(), startDay);
  const [y, m] = current.split('-').map(Number);
  const res: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    res.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`);
  }
  return res;
}

export const daysBetween = (a: string, b: string) =>
  Math.round((parseIsoDate(a).getTime() - parseIsoDate(b).getTime()) / 86400000);

export function todayIso() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Convierte "1,95", "1.95 €", 2 → número */
export function toNumber(v: unknown, fallback = 0): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  if (typeof v !== 'string') return fallback;
  let s = v.replace(/[€\s]|EUR/gi, '');
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : fallback;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function uuid(): string {
  const c: Crypto = globalThis.crypto;
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** minúsculas, sin acentos ni signos */
export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "LECHE ENTERA HACENDADO" → "Leche entera hacendado" */
export function prettyName(s: string) {
  const t = s.trim().replace(/\s+/g, ' ');
  if (t !== t.toUpperCase()) return t;
  const l = t.toLowerCase();
  return l.charAt(0).toUpperCase() + l.slice(1);
}
