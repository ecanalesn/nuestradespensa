import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, Package, Plus, Search, ShoppingCart, Sparkles, Trash2 } from 'lucide-react';
import { db, useHousehold, useStore } from '../lib/store';
import type { Product } from '../lib/types';
import { byName, groupByFamily, isLow, matchesSearch, needsBuying, productPack, restockRule } from '../lib/logic';
import { conflicts } from '../lib/allergens';
import { num } from '../lib/format';
import { useUI } from './Main';
import { Button, Empty, Sheet, Stepper, Thumb, cardCls, inputCls, toast, usePersisted } from './ui';

export function Pantry() {
  const ui = useUI();
  const products = useStore((s) => s.data.products);
  const families = useStore((s) => s.data.families);
  const [q, setQ] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);
  const [collapsed, setCollapsed] = usePersisted<string[]>('collapsed-families', []);

  const filtered = useMemo(
    () => products.filter((p) => matchesSearch(p.name, q) && (!onlyLow || isLow(p))).sort(byName),
    [products, q, onlyLow],
  );
  const groups = useMemo(() => groupByFamily(filtered.filter((p) => !p.occasional), families), [filtered, families]);
  const occasional = filtered.filter((p) => p.occasional);
  const lowCount = products.filter(isLow).length;
  const searching = q.trim().length > 0;

  if (!products.length) {
    return (
      <Empty icon={<Package size={44} />} title="Tu despensa está vacía">
        <p>Escanea un producto con el botón verde o añádelo a mano.</p>
        <Button className="mt-4" onClick={() => ui.openProduct(null)}>
          <Plus size={18} /> Añadir producto
        </Button>
      </Empty>
    );
  }

  const toggle = (id: string) => setCollapsed(collapsed.includes(id) ? collapsed.filter((x) => x !== id) : [...collapsed, id]);

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
          <input className={`${inputCls} pl-10`} placeholder="Buscar en la despensa" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button onClick={() => ui.openProduct(null)} aria-label="Nuevo producto" className="px-3">
          <Plus size={20} />
        </Button>
      </div>

      {lowCount > 0 && (
        <button
          onClick={() => setOnlyLow(!onlyLow)}
          className={`w-full rounded-xl px-3 py-2 text-left text-sm font-medium ${
            onlyLow
              ? 'bg-amber-500 text-white'
              : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
          }`}
        >
          {onlyLow ? 'Mostrando solo lo que falta · ver todo' : `${lowCount} ${lowCount === 1 ? 'producto está' : 'productos están'} por debajo del mínimo`}
        </button>
      )}

      {groups.map((g) => {
        const open = searching || onlyLow || !collapsed.includes(g.id);
        const low = g.items.filter(isLow).length;
        return (
          <section key={g.id} className={cardCls}>
            <button onClick={() => toggle(g.id)} className="flex w-full items-center justify-between px-4 py-3">
              <span className="font-bold">
                {g.name} <span className="font-normal text-zinc-500">· {g.items.length}</span>
                {low > 0 && <span className="ml-2 text-sm font-semibold text-amber-600 dark:text-amber-400">{low} bajo mínimo</span>}
              </span>
              <ChevronDown size={18} className={`text-zinc-400 transition-transform ${open ? '' : '-rotate-90'}`} />
            </button>
            {open && (
              <ul className="divide-y divide-zinc-100 border-t border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
                {g.items.map((p) => (
                  <ProductRow key={p.id} p={p} />
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {occasional.length > 0 && (
        <section className={cardCls}>
          <div className="flex items-center gap-2 px-4 py-3 font-bold">
            <Sparkles size={17} className="text-emerald-600" /> Productos ocasionales
            <span className="font-normal text-zinc-500">· {occasional.length}</span>
          </div>
          <ul className="divide-y divide-zinc-100 border-t border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
            {occasional.map((p) => (
              <OccasionalRow key={p.id} p={p} />
            ))}
          </ul>
        </section>
      )}

      {!filtered.length && <p className="py-8 text-center text-zinc-500">No hay nada que coincida.</p>}
    </div>
  );
}

function Warn({ p }: { p: Product }) {
  const household = useHousehold();
  const c = conflicts(p.allergens, household?.avoid_allergens);
  if (!c.length) return null;
  return <AlertTriangle size={15} className="inline text-red-600 dark:text-red-400" aria-label="Contiene alérgenos que evitáis" />;
}

function ProductRow({ p }: { p: Product }) {
  const ui = useUI();
  const low = isLow(p);
  const [dropping, setDropping] = useState(false);
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <button onClick={() => ui.openProduct(p)} className="shrink-0" aria-label={`Editar ${p.name}`}>
        <Thumb product={p} />
      </button>
      <div className="min-w-0 flex-1">
        <button onClick={() => ui.openProduct(p)} className="block w-full truncate text-left font-medium">
          {p.name} <Warn p={p} />
        </button>
        <span className={`text-xs ${low ? 'font-semibold text-amber-600 dark:text-amber-400' : 'text-zinc-500'}`}>
          {productPack(p) > 1 ? `Pack de ${productPack(p)} · ` : ''}
          {low ? 'En la lista' : restockRule(p)}
        </span>
        {low && (
          <button onClick={() => setDropping(true)} className="ml-2 text-xs font-semibold text-zinc-500 underline underline-offset-2">
            No reponer
          </button>
        )}
      </div>
      <Stepper value={num(p.stock)} low={low} onMinus={() => db.adjustStock(p.id, -1)} onPlus={() => db.adjustStock(p.id, 1)} />
      {dropping && <DropSheet p={p} onClose={() => setDropping(false)} />}
    </li>
  );
}

/** Algo que se ha acabado y no se quiere volver a comprar */
function DropSheet({ p, onClose }: { p: Product; onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} title={`No reponer «${p.name}»`}>
      <div className="space-y-2">
        <p className="mb-3 text-sm text-zinc-500">Sale de la lista de la compra. Su historial de precios se conserva.</p>
        <Button
          variant="danger"
          className="w-full justify-start"
          onClick={() => {
            db.removeProduct(p);
            toast(`${p.name} borrado`);
            onClose();
          }}
        >
          <Trash2 size={18} /> Borrarlo de la despensa
        </Button>
        <Button
          variant="secondary"
          className="w-full justify-start"
          onClick={() => {
            db.updateProduct(p.id, { occasional: true, on_list: false, in_cart: false, buy_qty: null });
            toast(`${p.name} pasa a ocasionales`);
            onClose();
          }}
        >
          <Sparkles size={18} /> Pasarlo a ocasionales (para comprarlo alguna vez)
        </Button>
        <Button variant="ghost" className="w-full" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </Sheet>
  );
}

function OccasionalRow({ p }: { p: Product }) {
  const ui = useUI();
  const onList = needsBuying(p);
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <button onClick={() => ui.openProduct(p)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <Thumb product={p} />
        <span className="truncate font-medium">
          {p.name} <Warn p={p} />
        </span>
      </button>
      <Button
        variant={onList ? 'secondary' : 'ghost'}
        className="px-3 text-sm"
        onClick={() => {
          db.updateProduct(p.id, { on_list: !onList, in_cart: false });
          toast(onList ? 'Quitado de la lista' : 'Añadido a la lista');
        }}
      >
        <ShoppingCart size={16} /> {onList ? 'En la lista' : 'Añadir'}
      </Button>
    </li>
  );
}
