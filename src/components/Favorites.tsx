import { useMemo, useState } from 'react';
import { Check, PencilLine, Plus, Star, Trash2, TrendingDown } from 'lucide-react';
import { db, useStore } from '../lib/store';
import type { Favorite, Product } from '../lib/types';
import {
  buildPriceIndex,
  bySort,
  cheapest,
  fmtPrice,
  matchesSearch,
  needsBuying,
  priceScale,
  superName,
  type PricePoint,
} from '../lib/logic';
import { normalize, uuid } from '../lib/format';
import { PriceNoteSheet } from './PriceNoteSheet';
import { Button, Empty, Field, Sheet, cardCls, inputCls, toast, usePersisted } from './ui';

/** Por orden alfabético, sin distinguir mayúsculas ni acentos */
const byFavName = (a: Favorite, b: Favorite) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });

/** Lo que conviene mirar en cada súper aunque no falte en casa */
export function Favorites() {
  const favorites = useStore((s) => s.data.favorites);
  const supers = useStore((s) => s.data.supermarkets);
  const receipts = useStore((s) => s.data.receipts);
  const lines = useStore((s) => s.data.lines);
  const notes = useStore((s) => s.data.priceNotes);
  const products = useStore((s) => s.data.products);
  const prices = useMemo(() => buildPriceIndex(receipts, lines, notes, products), [receipts, lines, notes, products]);
  const [superId, setSuperId] = usePersisted<string>('fav-super', 'all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Partial<Favorite> | null>(null);

  const ordered = useMemo(() => [...supers].sort(bySort), [supers]);
  const count = (id: string | null) => favorites.filter((f) => f.supermarket_id === id).length;
  const groups = useMemo(() => {
    const shown = favorites.filter((f) => matchesSearch(`${f.name} ${f.note ?? ''}`, q));
    const res = ordered.map((s) => ({ id: s.id as string | null, name: s.name, color: s.color, items: [] as Favorite[] }));
    const any = { id: null as string | null, name: 'Cualquier súper', color: '#a1a1aa', items: [] as Favorite[] };
    const idx = new Map(res.map((g) => [g.id, g]));
    for (const f of shown) (f.supermarket_id && idx.get(f.supermarket_id) ? idx.get(f.supermarket_id)! : any).items.push(f);
    return [...res, any]
      .filter((g) => g.items.length && (superId === 'all' || (g.id ?? 'none') === superId))
      .map((g) => ({ ...g, items: g.items.sort(byFavName) }));
  }, [favorites, ordered, q, superId]);

  const chip = (id: string, label: string, n: number, color?: string) => (
    <button
      key={id}
      onClick={() => setSuperId(id)}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold ${
        superId === id
          ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600'
          : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
      }`}
    >
      {color && <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />}
      {label}
      <span className={superId === id ? 'text-white/75' : 'text-zinc-400'}>{n}</span>
    </button>
  );

  const newFavorite = () => setEditing({ supermarket_id: superId === 'all' || superId === 'none' ? null : superId, name: '', note: '' });

  return (
    <div className="space-y-3">
      {!favorites.length ? (
        <Empty icon={<Star size={44} />} title="Aún no hay favoritos">
          <p>Apunta lo que te gusta mirar en cada súper y, cuando estés allí, lo pasas a la lista con un toque.</p>
          <Button className="mt-4" variant="secondary" onClick={newFavorite}>
            <Plus size={18} /> Añadir favorito
          </Button>
        </Empty>
      ) : (
        <>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {chip('all', 'Todos', favorites.length)}
            {ordered.filter((s) => count(s.id)).map((s) => chip(s.id, s.name, count(s.id), s.color))}
            {!!count(null) && chip('none', 'Cualquier súper', count(null))}
          </div>
          <div className="flex gap-2">
            <input className={`${inputCls} flex-1`} placeholder="Buscar en favoritos" value={q} onChange={(e) => setQ(e.target.value)} />
            <Button variant="secondary" onClick={newFavorite} aria-label="Añadir favorito">
              <Plus size={18} />
            </Button>
          </div>
          {!groups.length && <p className="py-8 text-center text-zinc-500">Nada por aquí.</p>}
          {groups.map((g) => (
            <section key={g.id ?? 'none'} className={cardCls}>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="flex items-center gap-2 font-bold">
                  <span className="h-3 w-3 rounded-full" style={{ background: g.color }} />
                  {g.name}
                </span>
                <span className="text-sm text-zinc-500">{g.items.length}</span>
              </div>
              <ul className="divide-y divide-zinc-100 border-t border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
                {g.items.map((f) => (
                  <FavoriteRow key={f.id} f={f} points={f.product_id ? prices.get(f.product_id) : undefined} onEdit={() => setEditing(f)} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
      {editing && <FavoriteForm initial={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function FavoriteRow({ f, points, onEdit }: { f: Favorite; points?: PricePoint[]; onEdit: () => void }) {
  const products = useStore((s) => s.data.products);
  const supers = useStore((s) => s.data.supermarkets);
  const scale = priceScale(points);
  const best = cheapest(points);
  // último precio en el súper del favorito; si nunca se ha comprado allí, el último en cualquiera
  const here = points?.filter((p) => p.supermarketId === f.supermarket_id);
  const last = here?.length ? here[here.length - 1] : points?.[points.length - 1];
  const hid = useStore((s) => s.hid);
  const product = products.find((p) => p.id === f.product_id);
  const onList = !!product && needsBuying(product);

  function addToList() {
    if (!hid) return;
    const p = ensureProduct(f, products, hid, true);
    if (!needsBuying(p)) db.updateProduct(p.id, { on_list: true });
    toast(`${f.name} a la lista`);
  }

  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <button onClick={onEdit} className="min-w-0 flex-1 text-left">
        <span className="block font-medium">{f.name}</span>
        {f.note && <span className="block text-xs text-zinc-500">{f.note}</span>}
        {last && (
          <span className="block text-xs text-zinc-500">
            Último: <strong className="text-zinc-700 tabular-nums dark:text-zinc-300">{fmtPrice(last.unit, scale)}</strong>
            {last.supermarketId !== f.supermarket_id && ` en ${superName(supers, last.supermarketId)}`}
          </span>
        )}
        {best && best.supermarketId !== f.supermarket_id && (
          <span className="block text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <TrendingDown size={12} className="inline" /> Más barato en {superName(supers, best.supermarketId)} · {fmtPrice(best.price, scale)}
          </span>
        )}
      </button>
      {onList ? (
        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <Check size={16} strokeWidth={3} /> En la lista
        </span>
      ) : (
        <button
          onClick={addToList}
          className="flex shrink-0 items-center gap-1 rounded-full border border-emerald-700 px-3 py-1.5 text-xs font-semibold text-emerald-800 active:bg-emerald-50 dark:border-emerald-500 dark:text-emerald-400 dark:active:bg-emerald-950"
        >
          <Plus size={14} strokeWidth={3} /> Lista
        </button>
      )}
    </li>
  );
}

/**
 * Producto de la despensa del favorito: el enlazado, uno con el mismo nombre o, si no hay, uno nuevo ocasional.
 * Queda enlazado al favorito para que reciba los precios de los tickets.
 */
function ensureProduct(f: Favorite, products: Product[], hid: string, onList: boolean): Product {
  const found = products.find((x) => x.id === f.product_id) ?? products.find((x) => normalize(x.name) === normalize(f.name));
  if (found) {
    if (found.id !== f.product_id) db.update('favorites', f.id, { product_id: found.id });
    return found;
  }
  const p: Product = {
    id: uuid(),
    household_id: hid,
    name: f.name,
    barcode: null,
    image_url: null,
    allergens: [],
    family_id: null,
    supermarket_id: f.supermarket_id,
    stock: 0,
    min_stock: 0,
    occasional: true,
    on_list: onList,
    in_cart: false,
    buy_qty: null,
  };
  db.insert('products', p);
  db.update('favorites', f.id, { product_id: p.id });
  return p;
}

function FavoriteForm({ initial, onClose }: { initial: Partial<Favorite>; onClose: () => void }) {
  const supers = useStore((s) => s.data.supermarkets);
  const favorites = useStore((s) => s.data.favorites);
  const products = useStore((s) => s.data.products);
  const hid = useStore((s) => s.hid);
  const [noting, setNoting] = useState<Product | null>(null);
  const [name, setName] = useState(initial.name ?? '');
  const [note, setNote] = useState(initial.note ?? '');
  const [superId, setSuperId] = useState(initial.supermarket_id ?? '');
  const ordered = useMemo(() => [...supers].sort(bySort), [supers]);

  function save() {
    const n = name.trim();
    if (!n || !hid) return toast('Ponle un nombre');
    const patch = { name: n, note: note.trim() || null, supermarket_id: superId || null };
    if (initial.id) db.update('favorites', initial.id, patch);
    else
      db.insert('favorites', {
        id: uuid(),
        household_id: hid,
        product_id: null,
        sort_order: favorites.length,
        ...patch,
      } satisfies Favorite);
    toast(initial.id ? 'Favorito guardado' : `${n} en favoritos`);
    onClose();
  }

  function remove() {
    if (!initial.id || !confirm(`¿Quitar «${initial.name}» de favoritos?`)) return;
    db.remove('favorites', { id: initial.id });
    toast('Quitado de favoritos');
    onClose();
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial.id ? 'Editar favorito' : 'Nuevo favorito'}
      footer={
        <div className="flex gap-2">
          {initial.id && (
            <Button variant="danger" onClick={remove} aria-label="Quitar de favoritos">
              <Trash2 size={18} />
            </Button>
          )}
          <Button className="flex-1" onClick={save}>
            Guardar
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Field label="Nombre">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoFocus={!initial.id} />
        </Field>
        <Field label="Supermercado">
          <select className={inputCls} value={superId} onChange={(e) => setSuperId(e.target.value)}>
            <option value="">Cualquier súper</option>
            {ordered.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Nota" hint="Precio de referencia, tamaño, «ver precio»…">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {initial.id && hid && (
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => setNoting(ensureProduct(initial as Favorite, products, hid, false))}
          >
            <PencilLine size={18} /> Anotar un precio visto en la tienda
          </Button>
        )}
      </div>
      {noting && (
        <PriceNoteSheet
          productId={noting.id}
          productName={noting.name}
          supermarketId={initial.supermarket_id}
          onClose={() => setNoting(null)}
        />
      )}
    </Sheet>
  );
}
