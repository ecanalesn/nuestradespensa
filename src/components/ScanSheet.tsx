import { AlertTriangle, Minus, Pencil, Plus, ScanBarcode, ShoppingCart } from 'lucide-react';
import { db, useHousehold, useStore } from '../lib/store';
import type { Product } from '../lib/types';
import { conflicts, allergenLabel } from '../lib/allergens';
import { isLow, needsBuying, productPack, restockRule } from '../lib/logic';
import { num } from '../lib/format';
import { useUI } from './Main';
import { Button, Sheet, Thumb, toast } from './ui';

/** Lo que aparece al escanear un producto que ya está en la despensa */
export function ScanSheet({ product, onClose, onScanAgain }: { product: Product | null; onClose: () => void; onScanAgain: () => void }) {
  const ui = useUI();
  const household = useHousehold();
  const live = useStore((s) => s.data.products).find((p) => p.id === product?.id) ?? product;
  if (!live) return null;
  const warn = conflicts(live.allergens, household?.avoid_allergens);
  const pack = productPack(live);

  const used = () => {
    db.adjustStock(live.id, -1);
    const after = Math.max(0, live.stock - 1);
    toast(after < live.min_stock && !live.occasional ? `${live.name}: añadido a la lista` : `${live.name}: quedan ${num(after)}`);
    onClose();
  };

  return (
    <Sheet open={Boolean(product)} onClose={onClose} title="Producto escaneado">
      <div className="flex items-center gap-3">
        <Thumb product={live} size={64} />
        <div className="min-w-0">
          <p className="text-lg font-bold leading-tight">{live.name}</p>
          <p className={`text-sm ${isLow(live) ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500'}`}>
            {live.occasional ? 'Producto ocasional' : `En casa: ${num(live.stock)} · ${restockRule(live)}`}
          </p>
        </div>
      </div>
      {warn.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
          <AlertTriangle size={18} className="shrink-0" /> Contiene {warn.map(allergenLabel).join(', ')}
        </p>
      )}
      <div className="mt-5 grid gap-2">
        {!live.occasional && (
          <Button onClick={used} className="min-h-14 text-base">
            <Minus size={20} /> Se ha acabado uno
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          {!live.occasional && (
            <Button
              variant="secondary"
              onClick={() => {
                db.adjustStock(live.id, pack);
                toast(`${live.name}: ${num(live.stock + pack)} en casa`);
                onClose();
              }}
            >
              <Plus size={18} /> {pack > 1 ? `Sumar un pack (+${pack})` : 'Sumar uno'}
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={needsBuying(live)}
            onClick={() => {
              db.updateProduct(live.id, { on_list: true });
              toast('Añadido a la lista');
              onClose();
            }}
          >
            <ShoppingCart size={18} /> {needsBuying(live) ? 'Ya en la lista' : 'A la lista'}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              onClose();
              ui.openProduct(live);
            }}
          >
            <Pencil size={18} /> Editar
          </Button>
          <Button variant="ghost" onClick={onScanAgain}>
            <ScanBarcode size={18} /> Escanear otro
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
