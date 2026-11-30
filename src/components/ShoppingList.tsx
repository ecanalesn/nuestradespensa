import { useMemo, useState } from 'react';
import { Check, ListChecks, Plus, ScanBarcode, Search, Star, TrendingDown } from 'lucide-react';
import { db, useStore } from '../lib/store';
import type { Product } from '../lib/types';
import {
  buildPriceIndex,
  buyLabel,
  buyQty,
  productPack,
  bySort,
  byName,
  cheapest,
  fmtPrice,
  priceScale,
  groupByFamily,
  matchesSearch,
  needsBuying,
  superName,
  type PricePoint,
} from '../lib/logic';
import { eur, num, uuid } from '../lib/format';
import { Favorites } from './Favorites';
import { useUI } from './Main';
import { Button, Empty, Sheet, Thumb, cardCls, inputCls, toast, usePersisted } from './ui';

export const LAST_FINISH_KEY = 'last-finish';

export function ShoppingList() {
  const [view, setView] = usePersisted<'list' | 'fav'>('list-view', 'list');
  const favCount = useStore((s) => s.data.favorites.length);
  return (
    <div className="space-y-3">
      <div className="flex rounded-xl bg-zinc-200/70 p-1 text-sm font-semibold dark:bg-zinc-800">
        {(
          [
            ['list', 'Lista', ListChecks],
            ['fav', `Favoritos${favCount ? ` · ${favCount}` : ''}`, Star],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            onClick={() => setView(k)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 ${view === k ? 'bg-white shadow-sm dark:bg-zinc-700' : 'text-zinc-500'}`}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>
      {view === 'fav' ? <Favorites /> : <ListView />}
    </div>
  );
}

function ListView() {
  const ui = useUI();
  const products = useStore((s) => s.data.products);
  const families = useStore((s) => s.data.families);
  const supers = useStore((s) => s.data.supermarkets);
  const receipts = useStore((s) => s.data.receipts);
  const lines = useStore((s) => s.data.lines);
  const notes = useStore((s) => s.data.priceNotes);
  const [groupBy, setGroupBy] = usePersisted<'super' | 'cheap'>('list-group', 'super');
  const [adding, setAdding] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const prices = useMemo(() => buildPriceIndex(receipts, lines, notes, products), [receipts, lines, notes, products]);
  const items = useMemo(() => products.filter(needsBuying).sort(byName), [products]);
  const inCart = items.filter((p) => p.in_cart);

  const groups = useMemo(() => {
    const ordered = [...supers].sort(bySort);
    const key = (p: Product) => (groupBy === 'cheap' ? (cheapest(prices.get(p.id))?.supermarketId ?? p.supermarket_id) : p.supermarket_id);
    const res = ordered.map((s) => ({ id: s.id as string | null, name: s.name, color: s.color, items: [] as Product[] }));
    const any = { id: null as string | null, name: 'Cualquier súper', color: '#a1a1aa', items: [] as Product[] };
    const idx = new Map(res.map((g) => [g.id, g]));
    for (const p of items) {
      const k = key(p);
      (k && idx.get(k) ? idx.get(k)! : any).items.push(p);
    }
    return [...res, any].filter((g) => g.items.length);
  }, [items, supers, groupBy, prices]);

  if (!items.length) {
    return (
      <>
        <Empty icon={<ListChecks size={44} />} title="No falta nada">
          <p>Cuando un producto baje de su mínimo, aparecerá aquí solo.</p>
          <Button className="mt-4" variant="secondary" onClick={() => setAdding(true)}>
            <Plus size={18} /> Añadir algo a la lista
          </Button>
        </Empty>
        {adding && <AddToList onClose={() => setAdding(false)} />}
      </>
    );
  }

  const pct = Math.round((inCart.length / items.length) * 100);

  return (
    <div className="space-y-3">
      <div className={`${cardCls} p-4`}>
        <div className="mb-2 flex items-baseline justify-between">
          <span className="font-bold">
            {inCart.length} de {items.length} en el carro
          </span>
          <span className="text-sm text-zinc-500">{pct}%</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => ui.openScanner('shop')}>
            <ScanBarcode size={18} /> Escanear
          </Button>
          <Button variant="secondary" onClick={() => setAdding(true)}>
            <Plus size={18} /> Añadir
          </Button>
        </div>
      </div>

      <div className="flex rounded-xl bg-zinc-200/70 p-1 text-sm font-semibold dark:bg-zinc-800">
        {(
          [
            ['super', 'Por mi súper'],
            ['cheap', 'Donde es más barato'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setGroupBy(k)}
            className={`flex-1 rounded-lg py-2 ${groupBy === k ? 'bg-white shadow-sm dark:bg-zinc-700' : 'text-zinc-500'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {groups.map((g) => {
        const done = g.items.filter((p) => p.in_cart).length;
        return (
          <section key={g.id ?? 'any'} className={cardCls}>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="flex items-center gap-2 font-bold">
                <span className="h-3 w-3 rounded-full" style={{ background: g.color }} />
                {g.name}
              </span>
              <span className="text-sm text-zinc-500">
                {done}/{g.items.length}
              </span>
            </div>
            {groupByFamily(g.items, families).map((f) => (
              <div key={f.id}>
                <p className="border-t border-zinc-100 bg-zinc-50 px-4 py-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:border-zinc-800 dark:bg-zinc-950/40">
                  {f.name}
                </p>
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {f.items.map((p) => (
                    <ListRow key={p.id} p={p} points={prices.get(p.id)} groupSuper={g.id} />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}

      <Button className="w-full min-h-13 text-base" disabled={!inCart.length} onClick={() => setFinishing(true)}>
        <Check size={20} /> Terminar compra
      </Button>

      {adding && <AddToList onClose={() => setAdding(false)} />}
      {finishing && <FinishSheet items={inCart} onClose={() => setFinishing(false)} />}
    </div>
  );
}

function ListRow({ p, points, groupSuper }: { p: Product; points?: PricePoint[]; groupSuper: string | null }) {
  const ui = useUI();
  const supers = useStore((s) => s.data.supermarkets);
  const best = cheapest(points);
  const last = points?.[points.length - 1];
  const scale = priceScale(points);
  return (
    <li className={`flex items-center gap-3 px-4 py-2.5 ${p.in_cart ? 'opacity-55' : ''}`}>
      <button
        onClick={() => db.updateProduct(p.id, { in_cart: !p.in_cart })}
        aria-label={p.in_cart ? 'Sacar del carro' : 'Meter en el carro'}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
          p.in_cart ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-zinc-300 dark:border-zinc-600'
        }`}
      >
        {p.in_cart && <Check size={18} strokeWidth={3} />}
      </button>
      <button onClick={() => db.updateProduct(p.id, { in_cart: !p.in_cart })} className="min-w-0 flex-1 text-left">
        <span className={`block truncate font-medium ${p.in_cart ? 'line-through' : ''}`}>{p.name}</span>
        <span className="block text-xs text-zinc-500">
          {best && best.supermarketId !== groupSuper ? (
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              <TrendingDown size={12} className="inline" /> Más barato en {superName(supers, best.supermarketId)} · {fmtPrice(best.price, scale)}
            </span>
          ) : last ? (
            `Último: ${fmtPrice(last.unit, scale)}`
          ) : p.occasional ? (
            'Ocasional'
          ) : (
            `Quedan ${num(p.stock)}`
          )}
        </span>
      </button>
      <span className="text-right text-sm font-bold text-zinc-600 tabular-nums dark:text-zinc-300">{buyLabel(p)}</span>
      <button onClick={() => ui.openProduct(p)} aria-label="Editar">
        <Thumb product={p} size={36} />
      </button>
    </li>
  );
}

function FinishSheet({ items, onClose }: { items: Product[]; onClose: () => void }) {
  const ui = useUI();
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(items.map((p) => [p.id, buyQty(p)])));

  function finish(restock: boolean) {
    for (const p of items) {
      if (restock && !p.occasional) db.adjustStock(p.id, (qty[p.id] ?? 1) * productPack(p));
      db.updateProduct(p.id, { in_cart: false, on_list: false, buy_qty: null });
    }
    if (restock) {
      try {
        localStorage.setItem(LAST_FINISH_KEY, String(Date.now()));
      } catch {}
    }
    toast(restock ? 'Despensa repuesta' : 'Compra terminada');
    onClose();
    if (restock && confirm('¿Quieres importar el ticket ahora para guardar los precios?')) ui.setTab('tickets');
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Terminar compra"
      footer={
        <div className="grid gap-2">
          <Button onClick={() => finish(true)}>Reponer la despensa</Button>
          <Button variant="ghost" onClick={() => finish(false)}>
            Terminar sin sumar (lo repondré con el ticket)
          </Button>
        </div>
      }
    >
      <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">Se suma a la despensa lo que has metido en el carro:</p>
      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {items.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block truncate">{p.name}</span>
              {!p.occasional && productPack(p) > 1 && (
                <span className="block text-xs text-zinc-500">
                  Packs de {productPack(p)}: suma {num((qty[p.id] ?? 1) * productPack(p))} unidades
                </span>
              )}
            </span>
            {p.occasional ? (
              <span className="text-sm text-zinc-500">ocasional</span>
            ) : (
              <input
                className={`${inputCls} w-20 text-center`}
                inputMode="decimal"
                value={qty[p.id]}
                onChange={(e) => setQty({ ...qty, [p.id]: Number(e.target.value.replace(',', '.')) || 0 })}
              />
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function AddToList({ onClose }: { onClose: () => void }) {
  const products = useStore((s) => s.data.products);
  const hid = useStore((s) => s.hid);
  const [q, setQ] = useState('');
  const results = useMemo(
    () => products.filter((p) => !needsBuying(p) && matchesSearch(p.name, q)).sort(byName).slice(0, 40),
    [products, q],
  );

  const createOccasional = () => {
    const name = q.trim();
    if (!name || !hid) return;
    db.insert('products', {
      id: uuid(),
      household_id: hid,
      name,
      barcode: null,
      image_url: null,
      allergens: [],
      family_id: null,
      supermarket_id: null,
      stock: 0,
      min_stock: 0,
      occasional: true,
      on_list: true,
      in_cart: false,
      buy_qty: null,
    } satisfies Product);
    toast(`${name} añadido a la lista`);
    setQ('');
  };

  return (
    <Sheet open onClose={onClose} title="Añadir a la lista">
      <div className="relative mb-3">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
        <input
          className={`${inputCls} pl-10`}
          placeholder="Busca o escribe algo nuevo"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !results.length && createOccasional()}
          autoFocus
        />
      </div>
      {q.trim() && !products.some((p) => p.name.toLowerCase() === q.trim().toLowerCase()) && (
        <Button variant="secondary" className="mb-3 w-full justify-start" onClick={createOccasional}>
          <Plus size={18} /> Añadir «{q.trim()}» como producto ocasional
        </Button>
      )}
      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {results.map((p) => (
          <li key={p.id}>
            <button
              className="flex w-full items-center gap-3 py-2 text-left"
              onClick={() => {
                db.updateProduct(p.id, { on_list: true });
                toast(`${p.name} añadido`);
              }}
            >
              <Thumb product={p} size={36} />
              <span className="flex-1 truncate">{p.name}</span>
              <Plus size={18} className="text-emerald-700" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
