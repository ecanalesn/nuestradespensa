import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { db, getState, useStore } from '../lib/store';
import type { Favorite, Product } from '../lib/types';
import { aliasKey, emptyLine, unlinkedFavorites, type Draft, type DraftLine } from '../lib/receipt';
import { byName, bySort, defaultMin, detectPack, detectSize, fmtSize, productPack, productSize } from '../lib/logic';
import { eur, normalize, round2, toNumber, uuid } from '../lib/format';
import { Button, Field, Sheet, Toggle, inputCls, toast } from './ui';

const COLORS = ['#16a34a', '#2563eb', '#dc2626', '#f59e0b', '#7c3aed', '#0891b2', '#db2777', '#65a30d'];

export function TicketReview({ draft: initial, onClose }: { draft: Draft; onClose: () => void }) {
  const products = useStore((s) => s.data.products);
  const families = useStore((s) => s.data.families);
  const supers = useStore((s) => s.data.supermarkets);
  const favorites = useStore((s) => s.data.favorites);
  const [d, setD] = useState<Draft>(initial);
  const [restockAll, setRestockAll] = useState(initial.restock);
  const [totalTxt, setTotalTxt] = useState(String(initial.total || ''));

  const sortedProducts = useMemo(() => [...products].sort(byName), [products]);
  const sortedFamilies = useMemo(() => [...families].sort(bySort), [families]);
  const freeFavorites = useMemo(
    () => unlinkedFavorites({ favorites, products }, d.supermarketId).sort(byName),
    [favorites, products, d.supermarketId],
  );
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
      const description = l.description.trim() || l.newName || 'Producto';
      const target = products.find((x) => x.id === l.target);
      const pack = effectivePack(l, target);
      // tamaño de cada unidad: puesto a mano, el del texto o el del producto
      const manualSize = detectSize(l.size);
      const size = manualSize ?? detectSize(description) ?? (target ? productSize(target) : null);
      // la despensa cuenta unidades: 2 packs de 6 = 12. Si va al peso (0,652 kg) cuenta como un envase
      const units = (Number.isInteger(qty) ? qty : 1) * pack;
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
            min_stock: defaultMin(pack),
            occasional: false,
            on_list: false,
            in_cart: false,
            buy_qty: null,
            ...(pack > 1 ? { pack_units: pack } : {}),
            ...(size ? { size: fmtSize(size) } : {}),
          } satisfies Product);
          if (doRestock) restocked++;
          if (l.favoriteId) db.update('favorites', l.favoriteId, { product_id: productId });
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

      // solo se guarda si no coincide con lo que se deduce del texto
      const packCol = pack !== detectPack(description) ? pack : null;
      // familia para el gasto: la del producto, la elegida para el nuevo o la de lo que no es de la despensa
      const familyId = target ? target.family_id : l.newFamilyId;
      db.insert('receipt_lines', {
        ...(familyId ? { family_id: familyId } : {}),
        id: uuid(),
        receipt_id: receiptId,
        household_id: hid,
        product_id: productId,
        description,
        quantity: qty,
        unit_price: round2(l.unit_price || (l.line_total || 0) / qty),
        line_total: round2(l.line_total || 0),
        ...(packCol ? { pack_units: packCol } : {}),
        ...(manualSize ? { size: fmtSize(manualSize) } : {}),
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
              favorites={freeFavorites}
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

/** Unidades por envase de una línea: la puesta a mano, la del texto («6 ud.») o la del producto */
function effectivePack(l: DraftLine, target?: Product) {
  if (l.pack_units && l.pack_units > 0) return l.pack_units;
  const detected = detectPack(l.description);
  return detected > 1 ? detected : target ? productPack(target) : 1;
}

function LineEditor({
  line: l,
  products,
  families,
  favorites,
  restockAll,
  onChange,
  onRemove,
}: {
  line: DraftLine;
  products: Product[];
  favorites: Favorite[];
  families: { id: string; name: string }[];
  restockAll: boolean;
  onChange: (p: Partial<DraftLine>) => void;
  onRemove: () => void;
}) {
  const [qty, setQty] = useState(String(l.quantity));
  const [unit, setUnit] = useState(String(l.unit_price));
  const [amount, setAmount] = useState(String(l.line_total));
  const [pack, setPack] = useState(l.pack_units ? String(l.pack_units) : '');
  const [sizeTxt, setSizeTxt] = useState(l.size ?? '');
  const target = products.find((x) => x.id === l.target);
  const autoSize = detectSize(l.description) ?? (target ? productSize(target) : null);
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
        value={l.target === 'new' && l.favoriteId ? `fav:${l.favoriteId}` : l.target}
        onChange={(e) => {
          const v = e.target.value;
          const fav = v.startsWith('fav:') ? favorites.find((f) => f.id === v.slice(4)) : undefined;
          if (fav) onChange({ target: 'new', favoriteId: fav.id, newName: fav.name, restock: true });
          else onChange({ target: v, favoriteId: null, restock: v !== 'none' });
        }}
      >
        <option value="new">➕ Crear producto nuevo</option>
        <option value="none">— No es de la despensa / descuento —</option>
        {l.favoriteId && !favorites.some((f) => f.id === l.favoriteId) && <option value={`fav:${l.favoriteId}`}>⭐ {l.newName}</option>}
        {!!favorites.length && (
          <optgroup label="Favoritos (crea el producto y los enlaza)">
            {favorites.map((f) => (
              <option key={f.id} value={`fav:${f.id}`}>
                ⭐ {f.name}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Tus productos">
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </optgroup>
      </select>
      {l.target !== 'none' && (
        <label className="mt-2 flex items-center gap-2 text-xs text-zinc-500">
          Unidades por envase
          <input
            className={`${small} w-16`}
            inputMode="numeric"
            value={pack}
            placeholder={String(effectivePack({ ...l, pack_units: null }, products.find((x) => x.id === l.target)))}
            onChange={(e) => {
              setPack(e.target.value);
              const n = Math.round(toNumber(e.target.value, 0));
              onChange({ pack_units: n > 0 ? n : null });
            }}
          />
          <span>pack de 6 = 6</span>
        </label>
      )}
      {l.target !== 'none' && (
        <label className="mt-2 flex items-center gap-2 text-xs text-zinc-500">
          Tamaño de cada una
          <input
            className={`${small} w-24`}
            value={sizeTxt}
            placeholder={autoSize ? fmtSize(autoSize) : '140 g, 1 l'}
            onChange={(e) => {
              setSizeTxt(e.target.value);
              onChange({ size: e.target.value.trim() || null });
            }}
          />
          <span>{sizeTxt.trim() && !detectSize(sizeTxt) ? 'con su medida: 140 g, 1 l' : 'para comparar por kilo o litro'}</span>
        </label>
      )}
      {l.target === 'none' && l.line_total > 0 && (
        <select className={`${small} mt-2`} value={l.newFamilyId ?? ''} onChange={(e) => onChange({ newFamilyId: e.target.value || null })}>
          <option value="">Familia para el gasto (opcional)</option>
          {families.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      )}
      {l.target === 'new' && l.favoriteId && (
        <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">⭐ Es de tus favoritos: el producto nuevo quedará enlazado y verás su precio allí.</p>
      )}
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
