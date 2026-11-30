import { useMemo, useState } from 'react';
import { db, useStore } from '../lib/store';
import type { PriceNote } from '../lib/types';
import { bySort, detectSize, fmtSize, productSize } from '../lib/logic';
import { eur, round2, todayIso, toNumber, uuid } from '../lib/format';
import { Button, Field, Sheet, inputCls, toast } from './ui';

/** Anotar un precio visto en la tienda: cuenta para comparar, no para el gasto */
export function PriceNoteSheet({
  productId,
  productName,
  supermarketId,
  onClose,
}: {
  productId: string;
  productName: string;
  supermarketId?: string | null;
  onClose: () => void;
}) {
  const supers = useStore((s) => s.data.supermarkets);
  const product = useStore((s) => s.data.products).find((x) => x.id === productId);
  const hid = useStore((s) => s.hid);
  const ordered = useMemo(() => [...supers].sort(bySort), [supers]);
  const [superId, setSuperId] = useState(supermarketId ?? '');
  const [price, setPrice] = useState('');
  const [pack, setPack] = useState('1');
  const [date, setDate] = useState(todayIso());
  const known = product ? productSize(product) : null;
  const [sizeTxt, setSizeTxt] = useState(known ? fmtSize(known) : '');
  const size = detectSize(sizeTxt);

  const p = toNumber(price, 0);
  const units = Math.max(1, Math.round(toNumber(pack, 1)));

  function save() {
    if (!hid) return;
    if (!superId) return toast('Elige el supermercado');
    if (p <= 0) return toast('Pon el precio');
    db.insert('price_notes', {
      id: uuid(),
      household_id: hid,
      product_id: productId,
      supermarket_id: superId,
      price: round2(p),
      pack_units: units,
      ...(size ? { size: fmtSize(size) } : {}),
      seen_at: date,
    } satisfies PriceNote);
    toast('Precio anotado');
    onClose();
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Anotar precio"
      footer={
        <Button className="w-full" onClick={save}>
          Guardar precio
        </Button>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-zinc-500">
          <strong className="text-zinc-700 dark:text-zinc-300">{productName}</strong>. Un precio que has visto en la tienda: sirve para comparar
          supermercados, pero no suma al gasto.
        </p>
        <Field label="Supermercado">
          <select className={inputCls} value={superId} onChange={(e) => setSuperId(e.target.value)}>
            <option value="">Elige…</option>
            {ordered.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Precio (€)">
            <input className={inputCls} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="1,02" autoFocus />
          </Field>
          <Field label="Unidades del envase">
            <input className={inputCls} inputMode="numeric" value={pack} onChange={(e) => setPack(e.target.value)} />
          </Field>
        </div>
        <Field label="Tamaño de cada unidad" hint="Para comparar por kilo o litro: 205 g, 1 l…">
          <input className={inputCls} value={sizeTxt} onChange={(e) => setSizeTxt(e.target.value)} placeholder="205 g" />
        </Field>
        {p > 0 && (units > 1 || size) && (
          <p className="text-sm text-zinc-500">
            {units > 1 && `Sale a ${eur(p / units)} la unidad. `}
            {size && `${eur(p / ((units * size.qty) / 1000))}/${size.kind === 'g' ? 'kg' : 'l'}.`}
          </p>
        )}
        <Field label="Fecha">
          <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
