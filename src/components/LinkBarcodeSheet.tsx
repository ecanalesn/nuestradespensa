import { useMemo, useState } from 'react';
import { Link2, Plus, Search } from 'lucide-react';
import { useStore } from '../lib/store';
import type { Product } from '../lib/types';
import type { OffProduct } from '../lib/openfoodfacts';
import { byName, matchesSearch, nameScore } from '../lib/logic';
import { Button, Sheet, Thumb, inputCls } from './ui';

/**
 * Al escanear un código que no conocemos: ¿es un producto que ya tienes (creado desde un ticket
 * o a mano, sin código) o es uno nuevo?
 */
export function LinkBarcodeSheet({
  code,
  off,
  onLink,
  onCreate,
  onClose,
}: {
  code: string;
  off: OffProduct | null;
  onLink: (p: Product) => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  const products = useStore((s) => s.data.products);
  const [q, setQ] = useState('');

  const candidates = useMemo(() => products.filter((p) => !p.barcode), [products]);
  const suggested = useMemo(() => {
    if (!off?.name) return [];
    return candidates
      .map((p) => ({ p, s: nameScore(p.name, off.name) }))
      .filter((x) => x.s >= 0.5)
      .sort((a, b) => b.s - a.s)
      .slice(0, 4)
      .map((x) => x.p);
  }, [candidates, off]);
  const rest = useMemo(
    () =>
      candidates
        .filter((p) => !suggested.includes(p) && matchesSearch(p.name, q))
        .sort(byName)
        .slice(0, 60),
    [candidates, suggested, q],
  );

  const row = (p: Product) => (
    <li key={p.id}>
      <button onClick={() => onLink(p)} className="flex w-full items-center gap-3 py-2 text-left">
        <Thumb product={p} size={40} />
        <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
        <span className="flex items-center gap-1 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
          <Link2 size={16} /> Es este
        </span>
      </button>
    </li>
  );

  return (
    <Sheet
      open
      onClose={onClose}
      title="Código nuevo"
      footer={
        <Button className="w-full" onClick={onCreate}>
          <Plus size={18} /> No está: crear producto nuevo
        </Button>
      }
    >
      <div className="mb-4 flex items-center gap-3 rounded-2xl bg-zinc-100 p-3 dark:bg-zinc-800">
        <Thumb product={{ name: off?.name || '?', image_url: off?.image_url ?? null }} size={52} />
        <div className="min-w-0">
          <p className="font-bold leading-tight">{off?.name || 'Producto sin identificar'}</p>
          <p className="text-xs text-zinc-500">Código {code}</p>
        </div>
      </div>
      <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
        ¿Es alguno de estos productos que ya tienes? Le guardo el código y la próxima vez lo reconocerá al escanearlo.
      </p>

      {suggested.length > 0 && (
        <>
          <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">Parecidos</p>
          <ul className="mb-3 divide-y divide-zinc-100 dark:divide-zinc-800">{suggested.map(row)}</ul>
        </>
      )}

      <div className="relative mb-1">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
        <input className={`${inputCls} pl-10`} placeholder="Buscar en tus productos" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">{rest.map(row)}</ul>
      {!rest.length && <p className="py-4 text-center text-sm text-zinc-500">No hay más productos sin código.</p>}
    </Sheet>
  );
}
