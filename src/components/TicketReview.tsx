import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { db, getState, useStore } from '../lib/store';
import type { Product } from '../lib/types';
import { aliasKey, emptyLine, type Draft, type DraftLine } from '../lib/receipt';
import { byName, bySort } from '../lib/logic';
import { eur, normalize, round2, toNumber, uuid } from '../lib/format';
import { Button, Field, Sheet, Toggle, inputCls, toast } from './ui';

const COLORS = ['#16a34a', '#2563eb', '#dc2626', '#f59e0b', '#7c3aed', '#0891b2', '#db2777', '#65a30d'];

export function TicketReview({ draft: initial, onClose }: { draft: Draft; onClose: () => void }) {
  const products = useStore((s) => s.data.products);
  const families = useStore((s) => s.data.families);
  const supers = useStore((s) => s.data.supermarkets);
  const [d, setD] = useState<Draft>(initial);
  const [restockAll, setRestockAll] = useState(initial.restock);
  const [totalTxt, setTotalTxt] = useState(String(initial.total || ''));

  const sortedProducts = useMemo(() => [...products].sort(byName), [products]);
  const sortedFamilies = useMemo(() => [...families].sort(bySort), [families]);
  const sum = round2(d.lines.reduce((s, l) => s + (l.line_total || 0), 0));
  const total = toNumber(totalTxt, sum);
  const diff = round2(sum - total);
  const ok = Math.abs(diff) <= 0.02;

  const setLine = (key: string, patch: Partial<DraftLine>) =>
    setD((x) => ({ ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  function save() {
    const { hid } = getState();
    if (!hid) return;
    const lines = d.lines.filter((l) => l.description.trim() || l.line_total);
    if (!lines.length) return toast('El ticket no tiene líneas');

    // supermercado
    let supermarketId = d.supermarketId;
    const smName = d.supermarketName.trim();
    if (!supermarketId && smName) {
      const found = supers.find((s) => normalize(s.name) === normalize(smName));
      if (found) supermarketId = found.id;
      else {
        supermarketId = uuid();
        db.insert('supermarkets', {
          id: supermarketId,
          household_id: hid,
          name: smName,
          color: COLORS[supers.length % COLORS.length],
          sort_order: supers.length + 1,
        });
      }
    }

    const receiptId = uuid();
    db.insert('receipts', {
      id: receiptId,
      household_id: hid,
      supermarket_id: supermarketId,
      purchased_at: d.date,
      total: round2(total),
      source: d.source,
    });

    let restocked = 0;
    let created = 0;
    for (const l of lines) {
      const qty = l.quantity > 0 ? l.quantity : 1;
      // si va al peso (0,652 kg) cuenta como una unidad en la despensa
      const units = Number.isInteger(qty) ? qty : 1;
      const doRestock = restockAll && l.restock && l.target !== 'none';
      let productId: string | null = null;

      if (l.target === 'new') {
        const name = (l.newName || l.description).trim();
        if (name) {
          productId = uuid();
          created++;
          db.insert('products', {
            id: productId,
            household_id: hid,
            name,
            barcode: null,
            image_url: null,
            allergens: [],
            family_id: l.newFamilyId,
            supermarket_id: supermarketId,
            stock: doRestock ? units : 0,
            min_stock: 1,
            occasional: false,
            on_list: false,
            in_cart: false,
            buy_qty: null,
          } satisfies Product);
          if (doRestock) restocked++;
        }
      } else if (l.target !== 'none') {
        productId = l.target;
        if (doRestock) {
          db.adjustStock(productId, units);
          const p = products.find((x) => x.id === productId);
          if (p && (p.in_cart || p.on_list || p.buy_qty != null)) db.updateProduct(productId, { in_cart: false, on_list: false, buy_qty: null });
          restocked++;
        }
      }

      db.insert('receipt_lines', {
        id: uuid(),
        receipt_id: receiptId,
        household_id: hid,
        product_id: productId,
        description: l.description.trim() || l.newName || 'Producto',
        quantity: qty,
        unit_price: round2(l.unit_price || (l.line_total || 0) / qty),
        line_total: round2(l.line_total || 0),
      });

      // recuerda cómo aparece este producto en los tickets
      const key = aliasKey(l.description);
      if (productId && key) db.insert('product_aliases', { household_id: hid, alias: key, product_id: productId });
    }

    toast(
      `Ticket guardado${restocked ? ` · ${restocked} repuestos` : ''}${created ? ` · ${created} productos nuevos` : ''}`,
    );
    onClose();
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Revisar ticket"
      footer={
        <div className="space-y-2">
          <div
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium ${
              ok
                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
            }`}
          >
            {ok ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            {ok ? `Cuadra: las líneas suman ${eur(sum)}` : `Las líneas suman ${eur(sum)}, ${diff > 0 ? 'sobran' : 'faltan'} ${eur(Math.abs(diff))}`}
          </div>
          <Button className="w-full" onClick={save}>
            Guardar ticket{restockAll ? ' y reponer' : ''}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {d.warning && (
          <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
            <AlertTriangle size={18} className="shrink-0" /> {d.warning}
          </p>
        )}
        {d.source === 'ocr' && (
          <p className="text-sm text-zinc-500">Leído en el móvil: revisa bien nombres y precios.</p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Supermercado">
            <input
              className={inputCls}
              list="supers-list"
              value={d.supermarketName}
              onChange={(e) => {
                const name = e.target.value;
                const s = supers.find((x) => normalize(x.name) === normalize(name));
                setD({ ...d, supermarketName: name, supermarketId: s?.id ?? null });
              }}
              placeholder="Nombre"
            />
            <datalist id="supers-list">
              {supers.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </Field>
          <Field label="Fecha">
            <input className={inputCls} type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
          </Field>
        </div>
        <Field label="Total del ticket">
          <input className={inputCls} inputMode="decimal" value={totalTxt} onChange={(e) => setTotalTxt(e.target.value)} />
        </Field>

        <Toggle
          checked={restockAll}
          onChange={setRestockAll}
          label={
            <span>
              Sumar a la despensa
              <span className="block text-xs text-zinc-500">Desactívalo si ya repusiste al terminar la compra.</span>
            </span>
          }
        />

        <div className="space-y-2">
          {d.lines.map((l) => (
            <LineEditor
              key={l.key}
              line={l}
              products={sortedProducts}
              families={sortedFamilies}
              restockAll={restockAll}
              onChange={(patch) => setLine(l.key, patch)}
              onRemove={() => setD({ ...d, lines: d.lines.filter((x) => x.key !== l.key) })}
            />
          ))}
        </div>
        <Button variant="secondary" className="w-full" onClick={() => setD({ ...d, lines: [...d.lines, emptyLine()] })}>
          <Plus size={18} /> Añadir línea
        </Button>
      </div>
    </Sheet>
  );
}

function LineEditor({
  line: l,
  products,
  families,
  restockAll,
  onChange,
  onRemove,
}: {
  line: DraftLine;
  products: Product[];
  families: { id: string; name: string }[];
  restockAll: boolean;
  onChange: (p: Partial<DraftLine>) => void;
  onRemove: () => void;
}) {
  const [qty, setQty] = useState(String(l.quantity));
  const [unit, setUnit] = useState(String(l.unit_price));
  const [amount, setAmount] = useState(String(l.line_total));
  const small = `${inputCls} px-2 py-1.5 text-sm`;

  const recalc = (q: string, u: string) => {
    const t = round2(toNumber(q, 1) * toNumber(u, 0));
    setAmount(String(t));
    onChange({ quantity: toNumber(q, 1), unit_price: toNumber(u, 0), line_total: t });
  };

  return (
    <div
      className={`rounded-2xl border p-3 ${
        l.doubtful ? 'border-amber-300 dark:border-amber-800' : 'border-zinc-200 dark:border-zinc-800'
      }`}
    >
      <div className="flex gap-2">
        <input
          className={`${small} flex-1 font-medium`}
          value={l.description}
          placeholder="Texto del ticket"
          onChange={(e) => onChange({ description: e.target.value, newName: l.newName || e.target.value })}
        />
        <button onClick={onRemove} aria-label="Quitar línea" className="px-1 text-zinc-400">
          <Trash2 size={18} />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <label className="text-xs text-zinc-500">
          Cant.
          <input
            className={small}
            inputMode="decimal"
            value={qty}
            onChange={(e) => {
              setQty(e.target.value);
              recalc(e.target.value, unit);
            }}
          />
        </label>
        <label className="text-xs text-zinc-500">
          Precio
          <input
            className={small}
            inputMode="decimal"
            value={unit}
            onChange={(e) => {
              setUnit(e.target.value);
              recalc(qty, e.target.value);
            }}
          />
        </label>
        <label className="text-xs text-zinc-500">
          Importe
          <input
            className={`${small} font-semibold`}
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              onChange({ line_total: toNumber(e.target.value, 0) });
            }}
          />
        </label>
      </div>
      <select
        className={`${small} mt-2`}
        value={l.target}
        onChange={(e) => onChange({ target: e.target.value, restock: e.target.value !== 'none' })}
      >
        <option value="new">➕ Crear producto nuevo</option>
        <option value="none">— No es de la despensa / descuento —</option>
        <optgroup label="Tus productos">
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </optgroup>
      </select>
      {l.target === 'new' && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input className={small} value={l.newName} placeholder="Nombre del producto" onChange={(e) => onChange({ newName: e.target.value })} />
          <select className={small} value={l.newFamilyId ?? ''} onChange={(e) => onChange({ newFamilyId: e.target.value || null })}>
            <option value="">Sin familia</option>
            {families.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {restockAll && l.target !== 'none' && (
        <label className="mt-2 flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          <input type="checkbox" checked={l.restock} onChange={(e) => onChange({ restock: e.target.checked })} className="h-4 w-4 accent-emerald-600" />
          Reponer en la despensa
        </label>
      )}
      {l.doubtful && <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">Lectura dudosa: compruébala.</p>}
    </div>
  );
}
