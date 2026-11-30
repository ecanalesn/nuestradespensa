/**
 * Lectura de tickets: respuesta de Claude (JSON), texto de PDF o foto leída en el móvil (OCR).
 * Todo acaba en un borrador que se revisa antes de reponer la despensa.
 */
import type { Alias, Data, Favorite, Product, ReceiptSource } from './types';
import { normalize, prettyName, round2, todayIso, toNumber, uuid } from './format';

export interface ParsedLine {
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  doubtful?: boolean;
}

export interface ParsedReceipt {
  supermarket: string;
  date: string;
  total: number;
  lines: ParsedLine[];
  warning?: string;
}

export type Target = 'none' | 'new' | string; // string = id de producto

export interface DraftLine extends ParsedLine {
  key: string;
  target: Target;
  newName: string;
  newFamilyId: string | null;
  restock: boolean;
  /** unidades por envase indicadas a mano; null = se deducen del texto */
  pack_units?: number | null;
  /** favorito que se enlaza con el producto nuevo que se crea desde esta línea */
  favoriteId?: string | null;
  /** tamaño de cada unidad puesto a mano («140 g»); null = se deduce del texto */
  size?: string | null;
}

export interface Draft {
  supermarketId: string | null;
  supermarketName: string;
  date: string;
  total: number;
  lines: DraftLine[];
  source: ReceiptSource;
  /** sumar a la despensa al guardar */
  restock: boolean;
  warning?: string;
}

// ---------- Instrucciones para el Proyecto de Claude ----------

export const CLAUDE_INSTRUCTIONS = `Eres un lector de tickets de supermercado. Cada vez que te envíe una foto o un PDF de un ticket, respóndeme SOLO con un bloque JSON, sin texto antes ni después, con este formato exacto:

{
  "supermercado": "Nombre del supermercado",
  "fecha": "AAAA-MM-DD",
  "total": 0.00,
  "lineas": [
    { "descripcion": "texto del producto tal como aparece en el ticket", "cantidad": 1, "precio_unitario": 0.00, "importe": 0.00 }
  ]
}

Reglas:
- Una entrada por cada línea de producto. No incluyas subtotales, IVA, forma de pago, cambio, puntos ni cupones de fidelidad.
- "cantidad": número de unidades. Si el producto va al peso, pon los kilos (por ejemplo 0.652).
- "precio_unitario": precio por unidad o por kilo. "importe": lo que se paga por esa línea.
- Los descuentos y promociones van como línea aparte con importe negativo.
- Usa punto como separador decimal y no pongas el símbolo €.
- Antes de responder, comprueba que la suma de los importes coincide con el total del ticket. Si no coincide, vuelve a leer el ticket con atención y corrige. Si aun así no cuadra, añade el campo "aviso" explicando la diferencia.
- Si una línea no se lee bien, inclúyela igualmente con tu mejor lectura y añade "dudosa": true.`;

// ---------- JSON de Claude ----------

export function parseClaudeJson(text: string): ParsedReceipt {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('No encuentro el JSON en el texto pegado. Copia la respuesta completa de Claude.');
  let obj: any;
  try {
    obj = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error('El texto pegado no es un JSON válido. Vuelve a copiar la respuesta de Claude entera.');
  }
  const rawLines: any[] = obj.lineas ?? obj.lines ?? obj.productos ?? [];
  if (!Array.isArray(rawLines) || !rawLines.length) throw new Error('El ticket no tiene líneas de productos.');
  const lines: ParsedLine[] = rawLines.map((l) => {
    const quantity = toNumber(l.cantidad ?? l.quantity, 1) || 1;
    let line_total = toNumber(l.importe ?? l.total ?? l.line_total, NaN);
    let unit_price = toNumber(l.precio_unitario ?? l.precio ?? l.unit_price, NaN);
    if (Number.isNaN(line_total) && !Number.isNaN(unit_price)) line_total = round2(unit_price * quantity);
    if (Number.isNaN(unit_price) && !Number.isNaN(line_total)) unit_price = round2(line_total / quantity);
    return {
      description: String(l.descripcion ?? l.description ?? l.nombre ?? '').trim() || 'Producto',
      quantity,
      unit_price: Number.isNaN(unit_price) ? 0 : unit_price,
      line_total: Number.isNaN(line_total) ? 0 : line_total,
      doubtful: Boolean(l.dudosa),
    };
  });
  const date = typeof obj.fecha === 'string' && /^\d{4}-\d{2}-\d{2}/.test(obj.fecha) ? obj.fecha.slice(0, 10) : todayIso();
  return {
    supermarket: String(obj.supermercado ?? obj.supermarket ?? '').trim(),
    date,
    total: toNumber(obj.total, round2(lines.reduce((s, l) => s + l.line_total, 0))),
    lines,
    warning: obj.aviso ? String(obj.aviso) : undefined,
  };
}

// ---------- texto plano (OCR o PDF) ----------

const SKIP = /\b(total|subtotal|iva|i\.v\.a|base|cuota|tarjeta|visa|mastercard|efectivo|entregado|cambio|importe|pago|nif|cif|tel|factura|operaci|autoriz|contactless|devoluci|ahorro|puntos|cup[oó]n)\b/i;
const PRICE = /(-?\d{1,4}[.,]\d{2})(?:\s*(?:€|eur|[a-c]))?\s*$/i;
const KNOWN_SUPERS = [
  'mercadona', 'lidl', 'carrefour', 'dia', 'alcampo', 'eroski', 'consum', 'aldi', 'hipercor',
  'el corte ingles', 'bonpreu', 'condis', 'ahorramas', 'caprabo', 'gadis', 'froiz', 'bm', 'spar',
  'supercor', 'masymas', 'coviran', 'hiperber',
];

export function parseReceiptText(text: string, knownSupers: string[] = []): ParsedReceipt {
  const rows = text
    .split(/\r?\n/)
    .map((r) => r.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // supermercado
  let supermarket = '';
  const head = rows.slice(0, 8).map(normalize).join(' ');
  for (const name of [...knownSupers, ...KNOWN_SUPERS]) {
    const n = normalize(name);
    if (n.length > 2 && new RegExp(`\\b${n}\\b`).test(head)) {
      supermarket = knownSupers.includes(name) ? name : prettyName(name.toUpperCase());
      break;
    }
  }

  // fecha
  let date = todayIso();
  const dm = text.match(/\b(\d{2})[/\-.](\d{2})[/\-.](\d{2,4})\b/);
  if (dm) {
    const y = dm[3].length === 2 ? '20' + dm[3] : dm[3];
    const d = `${y}-${dm[2]}-${dm[1]}`;
    if (!Number.isNaN(Date.parse(d))) date = d;
  }

  // total
  let total = NaN;
  for (const r of rows) {
    if (/\btotal\b/i.test(r) && !/subtotal/i.test(r)) {
      const m = r.match(PRICE);
      if (m) total = toNumber(m[1]);
    }
  }

  // líneas
  const lines: ParsedLine[] = [];
  let pendingName = ''; // nombre sin precio: suele ir seguido de la línea del peso
  for (const r of rows) {
    // peso: "0,652 kg x 2,49 €/kg 1,62"
    const w = r.match(/(\d+[.,]\d{1,3})\s*kg\s*[x×*]?\s*(\d+[.,]\d{2})\s*€?\s*\/\s*kg/i);
    if (w) {
      const quantity = toNumber(w[1]);
      const unit_price = toNumber(w[2]);
      const t = r.slice((w.index ?? 0) + w[0].length).match(PRICE);
      const line_total = t ? toNumber(t[1]) : round2(quantity * unit_price);
      if (pendingName) lines.push({ description: pendingName, quantity, unit_price, line_total });
      else if (lines.length) Object.assign(lines[lines.length - 1], { quantity, unit_price, line_total });
      pendingName = '';
      continue;
    }
    if (SKIP.test(r)) {
      pendingName = '';
      continue;
    }
    const pm = r.match(PRICE);
    if (!pm) {
      const name = r.replace(/^[^a-zA-ZáéíóúñÁÉÍÓÚÑ]+/, '').trim();
      pendingName = /[a-zA-Z]{3}/.test(name) ? name : '';
      continue;
    }
    pendingName = '';
    let rest = r.slice(0, pm.index).trim();
    let lineTotal = toNumber(pm[1]);
    let unit = lineTotal;
    let qty = 1;
    // "2 LECHE ENTERA 0,95 1,90"
    const second = rest.match(/(\d{1,4}[.,]\d{2})\s*€?$/);
    if (second) {
      unit = toNumber(second[1]);
      rest = rest.slice(0, second.index).trim();
    }
    const q = rest.match(/^(\d{1,3})\s*[x×]?\s+(.+)$/i);
    if (q) {
      qty = parseInt(q[1], 10) || 1;
      rest = q[2];
    }
    if (!second && qty > 1) unit = round2(lineTotal / qty);
    const desc = rest.replace(/^[^a-zA-ZáéíóúñÁÉÍÓÚÑ]+/, '').trim();
    if (desc.length < 2) continue;
    lines.push({ description: desc, quantity: qty, unit_price: unit, line_total: lineTotal });
  }

  const sum = round2(lines.reduce((s, l) => s + l.line_total, 0));
  return {
    supermarket,
    date,
    total: Number.isNaN(total) ? sum : total,
    lines,
    warning: lines.length ? undefined : 'No he encontrado líneas de productos. Puedes añadirlas a mano.',
  };
}

/** Lee el texto de un PDF (tickets digitales que ya traen el texto) */
export async function pdfToText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    // reconstruye líneas agrupando por coordenada vertical
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const it of content.items as any[]) {
      if (!it.str?.trim()) continue;
      const y = Math.round(it.transform[5] / 3);
      rows.set(y, [...(rows.get(y) ?? []), { x: it.transform[4], s: it.str }]);
    }
    [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .forEach(([, parts]) => out.push(parts.sort((a, b) => a.x - b.x).map((p) => p.s).join(' ')));
  }
  return out.join('\n');
}

/** Reconoce el texto de una foto en el propio móvil (Tesseract) */
export async function imageToText(file: File, onProgress?: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const img = await downscale(file, 2000);
  const worker = await createWorker('spa', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(img);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

async function downscale(file: File, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (scale === 1) return file;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.92));
}

// ---------- emparejar líneas con productos ----------

export const aliasKey = (desc: string) => normalize(desc);

export function matchProduct(desc: string, products: Product[], aliases: Alias[]): Product | null {
  const key = aliasKey(desc);
  const al = aliases.find((a) => a.alias === key);
  if (al) {
    const p = products.find((x) => x.id === al.product_id);
    if (p) return p;
  }
  return bestByName(desc, products);
}

/** Lo que mejor se parece al texto del ticket (null si nada se parece lo bastante) */
function bestByName<T extends { name: string }>(desc: string, items: T[]): T | null {
  const dt = aliasKey(desc).split(' ').filter((t) => t.length >= 3 && !/^\d/.test(t));
  if (!dt.length) return null;
  let best: T | null = null;
  let bestScore = 0;
  for (const p of items) {
    const pt = normalize(p.name).split(' ').filter((t) => t.length >= 3);
    if (!pt.length) continue;
    let hits = 0;
    for (const t of dt) if (pt.some((x) => x.startsWith(t) || t.startsWith(x))) hits++;
    const score = hits / Math.max(dt.length, Math.min(pt.length, 3));
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore >= 0.5 ? best : null;
}

/** Favoritos de ese súper (o sin súper) que aún no tienen producto en la despensa */
export function unlinkedFavorites(data: Pick<Data, 'favorites' | 'products'>, supermarketId: string | null) {
  return data.favorites.filter(
    (f) =>
      (!f.product_id || !data.products.some((p) => p.id === f.product_id)) &&
      (!f.supermarket_id || !supermarketId || f.supermarket_id === supermarketId),
  );
}

export const matchFavorite = (desc: string, favorites: Favorite[]) => bestByName(desc, favorites);

export function buildDraft(parsed: ParsedReceipt, data: Data, source: ReceiptSource, restockDefault: boolean): Draft {
  const sm = data.supermarkets.find((s) => parsed.supermarket && normalize(s.name) === normalize(parsed.supermarket))
    ?? data.supermarkets.find((s) => parsed.supermarket && normalize(parsed.supermarket).includes(normalize(s.name)));
  return {
    supermarketId: sm?.id ?? null,
    supermarketName: sm ? sm.name : parsed.supermarket,
    date: parsed.date,
    total: round2(parsed.total),
    source,
    restock: restockDefault,
    warning: parsed.warning,
    lines: parsed.lines.map((l) => {
      const p = l.line_total > 0 ? matchProduct(l.description, data.products, data.aliases) : null;
      // si no está en la despensa pero es un favorito, el producto nuevo se crea con su nombre y queda enlazado
      const fav = l.line_total > 0 && !p ? matchFavorite(l.description, unlinkedFavorites(data, sm?.id ?? null)) : null;
      return {
        ...l,
        key: uuid(),
        target: l.line_total <= 0 ? 'none' : p ? p.id : 'new',
        newName: fav ? fav.name : prettyName(l.description),
        newFamilyId: null,
        restock: l.line_total > 0,
        favoriteId: fav?.id ?? null,
      };
    }),
  };
}

export const emptyLine = (): DraftLine => ({
  key: uuid(),
  description: '',
  quantity: 1,
  unit_price: 0,
  line_total: 0,
  target: 'new',
  newName: '',
  newFamilyId: null,
  restock: true,
});
