import { useMemo, useState } from 'react';
import { BarChart3, Trash2 } from 'lucide-react';
import { db, getState, useStore } from '../lib/store';
import type { Product } from '../lib/types';
import { ALLERGENS } from '../lib/allergens';
import { bySort, buyQty, defaultMin, detectSize, fmtSize, productPack } from '../lib/logic';
import { toNumber, uuid } from '../lib/format';
import { useUI } from './Main';
import { Button, Field, Sheet, Thumb, Toggle, inputCls, toast } from './ui';

export function ProductForm({
  initial,
  addToCart,
  onClose,
}: {
  initial: Partial<Product>;
  addToCart?: boolean;
  onClose: () => void;
}) {
  const ui = useUI();
  const families = useStore((s) => s.data.families);
  const supers = useStore((s) => s.data.supermarkets);
  const existing = useStore((s) => s.data.products).find((p) => p.id === initial.id);
  const isNew = !existing;

  const [p, setP] = useState<Product>(() => ({
    id: uuid(),
    household_id: getState().hid!,
    name: '',
    barcode: null,
    image_url: null,
    allergens: [],
    family_id: null,
    supermarket_id: null,
    stock: 1,
    min_stock: 1,
    occasional: false,
    on_list: false,
    in_cart: false,
    buy_qty: null,
    ...initial,
  }));
  const [stockTxt, setStockTxt] = useState(String(p.stock));
  const [minTxt, setMinTxt] = useState(String(p.min_stock));
  const [qtyTxt, setQtyTxt] = useState(p.buy_qty == null ? '' : String(p.buy_qty));
  const [packTxt, setPackTxt] = useState(String(productPack(p)));
  const [sizeTxt, setSizeTxt] = useState(p.size ?? '');
  const sizeFromName = detectSize(p.name);
  const pack = Math.max(1, Math.round(toNumber(packTxt, 1)));
  const set = (patch: Partial<Product>) => setP((x) => ({ ...x, ...patch }));

  const sortedFamilies = useMemo(() => [...families].sort(bySort), [families]);
  const sortedSupers = useMemo(() => [...supers].sort(bySort), [supers]);

  function save() {
    const name = p.name.trim();
    if (!name) return toast('Ponle un nombre');
    const row: Product = {
      ...p,
      name,
      barcode: p.barcode?.trim() || null,
      stock: Math.max(0, toNumber(stockTxt, 0)),
      min_stock: Math.max(0, toNumber(minTxt, 0)),
      buy_qty: qtyTxt.trim() ? Math.max(1, toNumber(qtyTxt, 1)) : null,
    };
    // solo se envía si es un pack o si ya tenía valor (así funciona aunque falte la columna en Supabase)
    if (pack > 1 || existing?.pack_units != null) row.pack_units = pack;
    else delete row.pack_units;
    const size = detectSize(sizeTxt);
    if (size) row.size = fmtSize(size);
    else if (existing?.size) row.size = null;
    else delete row.size;
    if (addToCart && isNew) {
      row.on_list = true;
      row.in_cart = true;
    }
    if (isNew) {
      db.insert('products', row);
      toast(addToCart ? `${name}: al carro` : `${name} añadido`);
    } else {
      const patch: Partial<Product> = {};
      (Object.keys(row) as (keyof Product)[]).forEach((k) => {
        if (JSON.stringify(row[k]) !== JSON.stringify(existing[k])) (patch as any)[k] = row[k];
      });
      if (Object.keys(patch).length) db.updateProduct(row.id, patch);
      toast('Guardado');
    }
    onClose();
  }

  function remove() {
    if (!existing || !confirm(`¿Borrar «${existing.name}»? Su historial de precios se conserva sin producto.`)) return;
    db.removeProduct(existing);
    toast('Producto borrado');
    onClose();
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'Nuevo producto' : 'Editar producto'}
      footer={
        <div className="flex gap-2">
          {!isNew && (
            <Button variant="danger" onClick={remove} aria-label="Borrar producto">
              <Trash2 size={18} />
            </Button>
          )}
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button className="flex-1" onClick={save}>
            Guardar
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Thumb product={p} size={56} />
          <div className="flex-1">
            <Field label="Nombre">
              <input className={inputCls} value={p.name} onChange={(e) => set({ name: e.target.value })} autoFocus={isNew && !p.name} />
            </Field>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Familia">
            <select className={inputCls} value={p.family_id ?? ''} onChange={(e) => set({ family_id: e.target.value || null })}>
              <option value="">Sin familia</option>
              {sortedFamilies.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Dónde lo compras">
            <select className={inputCls} value={p.supermarket_id ?? ''} onChange={(e) => set({ supermarket_id: e.target.value || null })}>
              <option value="">Cualquier súper</option>
              {sortedSupers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Toggle
          checked={p.occasional}
          onChange={(v) => set({ occasional: v })}
          label={
            <span>
              Producto ocasional
              <span className="block text-xs text-zinc-500">Sin control de stock: lo añades a la lista cuando quieras.</span>
            </span>
          }
        />

        {!p.occasional && (
          <>
            <Field label="Unidades por envase" hint="Leche en pack de 6 = 6. Si se compra suelto, 1.">
              <input
                className={inputCls}
                inputMode="numeric"
                value={packTxt}
                onChange={(e) => {
                  const next = Math.max(1, Math.round(toNumber(e.target.value, 1)));
                  // si el mínimo era el de por defecto, se ajusta al nuevo envase
                  if (toNumber(minTxt, 0) === defaultMin(pack)) setMinTxt(String(defaultMin(next)));
                  setPackTxt(e.target.value);
                }}
              />
            </Field>
            <Field
              label="Tamaño de cada unidad"
              hint={
                sizeTxt.trim() && !detectSize(sizeTxt)
                  ? 'Escríbelo con su medida: 140 g, 1 l, 330 ml…'
                  : 'Para comparar precios por kilo o litro.'
              }
            >
              <input
                className={inputCls}
                value={sizeTxt}
                onChange={(e) => setSizeTxt(e.target.value)}
                placeholder={sizeFromName ? `${fmtSize(sizeFromName)} (según el nombre)` : '140 g, 1 l…'}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="En casa ahora" hint="En unidades.">
                <input className={inputCls} inputMode="decimal" value={stockTxt} onChange={(e) => setStockTxt(e.target.value)} />
              </Field>
              <Field label="Mínimo" hint={`Con menos de ${toNumber(minTxt, 0)}, va a la lista.`}>
                <input className={inputCls} inputMode="decimal" value={minTxt} onChange={(e) => setMinTxt(e.target.value)} />
              </Field>
            </div>
          </>
        )}

        <Field
          label={pack > 1 ? 'Packs a comprar' : 'Cantidad a comprar'}
          hint={`Vacío = automático (ahora ${buyQty({ ...p, pack_units: pack, stock: toNumber(stockTxt, 0), min_stock: toNumber(minTxt, 0), buy_qty: null })}).`}
        >
          <input className={inputCls} inputMode="decimal" value={qtyTxt} onChange={(e) => setQtyTxt(e.target.value)} placeholder="Automática" />
        </Field>

        <Toggle checked={p.on_list} onChange={(v) => set({ on_list: v })} label="Añadir a la lista aunque haya stock" />

        <div>
          <span className="mb-1.5 block text-sm font-medium text-zinc-600 dark:text-zinc-400">Alérgenos</span>
          <div className="flex flex-wrap gap-1.5">
            {ALLERGENS.map((a) => {
              const on = p.allergens.includes(a.tag);
              return (
                <button
                  key={a.tag}
                  type="button"
                  onClick={() => set({ allergens: on ? p.allergens.filter((x) => x !== a.tag) : [...p.allergens, a.tag] })}
                  className={`rounded-full border px-3 py-1.5 text-sm ${
                    on
                      ? 'border-red-300 bg-red-50 font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                      : 'border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'
                  }`}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
        </div>

        <Field label="Código de barras">
          <input
            className={inputCls}
            inputMode="numeric"
            value={p.barcode ?? ''}
            onChange={(e) => set({ barcode: e.target.value })}
            placeholder="Opcional"
          />
        </Field>

        <Field label="Foto (enlace)" hint="Se rellena sola al escanear, si el producto está en Open Food Facts.">
          <input className={inputCls} value={p.image_url ?? ''} onChange={(e) => set({ image_url: e.target.value || null })} placeholder="https://…" />
        </Field>

        {!isNew && (
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              onClose();
              ui.openStats(p.id);
            }}
          >
            <BarChart3 size={18} /> Ver historial de precios
          </Button>
        )}
      </div>
    </Sheet>
  );
}
