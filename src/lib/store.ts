/**
 * Almacén local con sincronización.
 * - Todos los datos del hogar se guardan en el móvil (IndexedDB), así la app abre sin conexión.
 * - Cada cambio se aplica al momento en local y se encola; la cola se envía a Supabase cuando hay red.
 * - Supabase Realtime trae al instante los cambios que hace la otra persona.
 */
import { useSyncExternalStore } from 'react';
import { get, set } from 'idb-keyval';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Data, Household, Product } from './types';

export type TableName =
  | 'households'
  | 'household_members'
  | 'supermarkets'
  | 'families'
  | 'products'
  | 'receipts'
  | 'receipt_lines'
  | 'product_aliases'
  | 'favorites'
  | 'price_notes';

const TABLES: TableName[] = [
  'households',
  'household_members',
  'supermarkets',
  'families',
  'products',
  'receipts',
  'receipt_lines',
  'product_aliases',
  'favorites',
  'price_notes',
];

/** Tablas añadidas después: si aún no existen en Supabase, la app sigue funcionando sin ellas */
const OPTIONAL = new Set<TableName>(['favorites', 'price_notes']);

const KEY: Record<TableName, keyof Data> = {
  households: 'households',
  household_members: 'members',
  supermarkets: 'supermarkets',
  families: 'families',
  products: 'products',
  receipts: 'receipts',
  receipt_lines: 'lines',
  product_aliases: 'aliases',
  favorites: 'favorites',
  price_notes: 'priceNotes',
};

const CONFLICT: Partial<Record<TableName, string>> = {
  household_members: 'household_id,user_id',
  product_aliases: 'household_id,alias',
};

type Row = Record<string, any>;

export type Op =
  | { kind: 'upsert'; table: TableName; row: Row }
  | { kind: 'update'; table: TableName; match: Row; patch: Row }
  | { kind: 'delete'; table: TableName; match: Row }
  | { kind: 'rpc'; fn: string; args: Row };

export interface State {
  hid: string | null;
  data: Data;
  outbox: Op[];
  syncing: boolean;
  online: boolean;
  loaded: boolean;
  lastSync: number | null;
  lastError: string | null;
}

const emptyData = (): Data => ({
  households: [],
  members: [],
  supermarkets: [],
  families: [],
  products: [],
  receipts: [],
  lines: [],
  aliases: [],
  favorites: [],
  priceNotes: [],
});

let state: State = {
  hid: null,
  data: emptyData(),
  outbox: [],
  syncing: false,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  loaded: false,
  lastSync: null,
  lastError: null,
};

/** En modo demo los cambios se quedan en memoria: sin cola, sin copia en el móvil y sin Supabase */
let demo = false;

const listeners = new Set<() => void>();
function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export const getState = () => state;

/** El selector debe devolver una referencia estable (p. ej. s.data.products), no objetos nuevos. */
export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}
export const useHousehold = (): Household | undefined => useStore((s) => s.data.households[0]);

// ---------- persistencia local ----------

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (state.hid) set('snap:' + state.hid, state.data).catch(() => {});
  }, 400);
}
const saveOutbox = () => (state.hid ? set('outbox:' + state.hid, state.outbox).catch(() => {}) : Promise.resolve());

// ---------- aplicar cambios en local ----------

function rowKey(table: TableName, row: Row): string {
  if (table === 'household_members') return row.user_id;
  if (table === 'product_aliases') return row.alias;
  return row.id;
}

const matches = (row: Row, match: Row) => Object.entries(match).every(([k, v]) => row[k] === v);

function applyLocal(op: Op, data: Data): Data {
  if (op.kind === 'rpc') {
    if (op.fn === 'adjust_stock') {
      const { p_product, p_delta } = op.args;
      return {
        ...data,
        products: data.products.map((p) =>
          p.id === p_product ? { ...p, stock: Math.max(0, round3(p.stock + p_delta)) } : p,
        ),
      };
    }
    return data;
  }
  const k = KEY[op.table];
  const arr = data[k] as Row[];
  let next: Row[];
  if (op.kind === 'upsert') {
    const key = rowKey(op.table, op.row);
    const i = arr.findIndex((r) => rowKey(op.table, r) === key);
    next = i >= 0 ? arr.map((r, j) => (j === i ? { ...r, ...op.row } : r)) : [...arr, op.row];
  } else if (op.kind === 'update') {
    next = arr.map((r) => (matches(r, op.match) ? { ...r, ...op.patch } : r));
  } else {
    next = arr.filter((r) => !matches(r, op.match));
  }
  return { ...data, [k]: next };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

function enqueue(op: Op) {
  if (demo) {
    setState({ data: applyLocal(op, state.data) });
    return;
  }
  setState({ data: applyLocal(op, state.data), outbox: [...state.outbox, op] });
  scheduleSave();
  saveOutbox();
  scheduleFlush();
}

// ---------- API de escritura ----------

export const db = {
  insert(table: TableName, row: Row) {
    enqueue({ kind: 'upsert', table, row });
  },
  update(table: TableName, id: string, patch: Row) {
    enqueue({ kind: 'update', table, match: { id }, patch });
  },
  updateWhere(table: TableName, match: Row, patch: Row) {
    enqueue({ kind: 'update', table, match, patch });
  },
  remove(table: TableName, match: Row) {
    enqueue({ kind: 'delete', table, match });
  },
  adjustStock(productId: string, delta: number) {
    if (!delta) return;
    enqueue({ kind: 'rpc', fn: 'adjust_stock', args: { p_product: productId, p_delta: delta } });
  },
  /** Borra un producto; sus líneas de ticket guardan antes su familia para que el gasto siga contando en ella */
  removeProduct(p: Pick<Product, 'id' | 'family_id'>) {
    if (p.family_id) enqueue({ kind: 'update', table: 'receipt_lines', match: { product_id: p.id }, patch: { family_id: p.family_id } });
    enqueue({ kind: 'delete', table: 'products', match: { id: p.id } });
  },
  updateProduct(id: string, patch: Partial<Product>) {
    enqueue({ kind: 'update', table: 'products', match: { id }, patch });
  },
};

// ---------- envío de la cola ----------

let flushTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleFlush() {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => void flush(), 250);
}

function isNetworkError(e: { message?: string; code?: string } | null) {
  if (!navigator.onLine) return true;
  const m = (e?.message ?? '').toLowerCase();
  return m.includes('fetch') || m.includes('network') || m.includes('load failed') || m.includes('timeout');
}

async function runOp(op: Op) {
  switch (op.kind) {
    case 'upsert':
      return supabase.from(op.table).upsert(op.row, CONFLICT[op.table] ? { onConflict: CONFLICT[op.table] } : undefined);
    case 'update': {
      let q = supabase.from(op.table).update(op.patch);
      for (const [k, v] of Object.entries(op.match)) q = q.eq(k, v);
      return q;
    }
    case 'delete': {
      let q = supabase.from(op.table).delete();
      for (const [k, v] of Object.entries(op.match)) q = q.eq(k, v);
      return q;
    }
    case 'rpc':
      return supabase.rpc(op.fn, op.args);
  }
}

let flushing = false;
async function flush() {
  if (demo || flushing || !navigator.onLine || !state.hid) return;
  flushing = true;
  setState({ syncing: true });
  try {
    while (state.outbox.length) {
      const op = state.outbox[0];
      let error: { message?: string } | null = null;
      try {
        const res = await runOp(op);
        error = res.error;
      } catch (e) {
        error = { message: String(e) };
      }
      if (error && isNetworkError(error)) break; // se reintenta al volver la red
      if (error) {
        console.error('Cambio rechazado por el servidor', op, error);
        setState({ lastError: error.message ?? 'Error al guardar' });
      }
      setState({ outbox: state.outbox.slice(1) });
      await saveOutbox();
    }
  } finally {
    flushing = false;
    setState({ syncing: false });
  }
}

// ---------- descarga completa ----------

async function fetchTable(table: TableName, hid: string): Promise<Row[]> {
  const col = table === 'households' ? 'id' : 'household_id';
  const all: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select('*').eq(col, hid).range(from, from + 999);
    if (error && OPTIONAL.has(table) && !isNetworkError(error)) {
      console.warn(`Falta la tabla ${table} en Supabase: ejecuta supabase/schema.sql`);
      return [];
    }
    if (error) throw error;
    all.push(...data);
    if (data.length < 1000) break;
  }
  return all;
}

let refreshing: Promise<void> | null = null;
export function refreshAll(): Promise<void> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const hid = state.hid;
    if (demo || !hid || !navigator.onLine) return;
    await flush();
    try {
      const results = await Promise.all(TABLES.map((t) => fetchTable(t, hid)));
      if (hid !== state.hid) return;
      let data = emptyData();
      TABLES.forEach((t, i) => ((data as any)[KEY[t]] = results[i]));
      // los cambios que aún no han llegado al servidor se vuelven a aplicar encima
      for (const op of state.outbox) data = applyLocal(op, data);
      setState({ data, lastSync: Date.now(), lastError: null });
      scheduleSave();
    } catch (e) {
      console.warn('No se pudo sincronizar', e);
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

// ---------- tiempo real ----------

let channel: RealtimeChannel | null = null;

function onRealtime(table: TableName, payload: any) {
  if (payload.eventType === 'DELETE') {
    const old = payload.old ?? {};
    const key = rowKey(table, old);
    if (!key) return;
    const k = KEY[table];
    const arr = state.data[k] as Row[];
    if (!arr.some((r) => rowKey(table, r) === key)) return;
    setState({ data: { ...state.data, [k]: arr.filter((r) => rowKey(table, r) !== key) } });
  } else {
    setState({ data: applyLocal({ kind: 'upsert', table, row: payload.new }, state.data) });
  }
  scheduleSave();
}

function subscribeRealtime(hid: string) {
  channel = supabase.channel(`hogar-${hid}-${generation}`);
  for (const t of TABLES) {
    const col = t === 'households' ? 'id' : 'household_id';
    channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: t, filter: `${col}=eq.${hid}` }, (p) => onRealtime(t, p));
    channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: t, filter: `${col}=eq.${hid}` }, (p) => onRealtime(t, p));
    channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table: t }, (p) => onRealtime(t, p));
  }
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') void refreshAll();
  });
}

// ---------- ciclo de vida ----------

let listenersReady = false;
function setupWindowListeners() {
  if (listenersReady) return;
  listenersReady = true;
  window.addEventListener('online', () => {
    setState({ online: true });
    void refreshAll();
  });
  window.addEventListener('offline', () => setState({ online: false }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refreshAll();
  });
}

let generation = 0;

export async function startStore(hid: string) {
  stopStore();
  const my = generation;
  setupWindowListeners();
  setState({ hid, loaded: false, data: emptyData(), outbox: [] });
  const [snap, outbox] = await Promise.all([
    get<Data>('snap:' + hid).catch(() => undefined),
    get<Op[]>('outbox:' + hid).catch(() => undefined),
  ]);
  if (my !== generation) return; // se paró o se volvió a arrancar mientras tanto
  setState({ data: { ...emptyData(), ...(snap ?? {}) }, outbox: outbox ?? [], loaded: Boolean(snap) });
  subscribeRealtime(hid);
  await refreshAll();
  setState({ loaded: true });
}

/** Arranca con datos de ejemplo, sin conexión con Supabase */
export function startDemo(hid: string, data: Data) {
  stopStore();
  demo = true;
  setupWindowListeners();
  setState({ hid, data, outbox: [], loaded: true, lastSync: Date.now(), lastError: null });
}

export function stopStore() {
  generation++;
  demo = false;
  if (channel) {
    void supabase.removeChannel(channel);
    channel = null;
  }
}

export function syncNow() {
  return refreshAll();
}
