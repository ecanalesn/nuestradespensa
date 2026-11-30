import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, BarChart3, PencilLine, Search, Trash2, TrendingDown } from 'lucide-react';
import { db, useHousehold, useStore } from '../lib/store';
import {
  buildPriceIndex,
  byName,
  cheapest,
  cycleStartOf,
  fmtPrice,
  priceScale,
  type PriceScale,
  isStale,
  matchesSearch,
  savingsFor,
  superColor,
  superName,
  superStats,
} from '../lib/logic';
import { cycleKey, cycleRangeLabel, eur, fmtDate, lastCycles, monthLabel, monthShort } from '../lib/format';
import { useUI } from './Main';
import { PriceNoteSheet } from './PriceNoteSheet';
import { Empty, Thumb, cardCls, inputCls } from './ui';

export function Stats() {
  const ui = useUI();
  const [view, setView] = useState<'spend' | 'prices'>(ui.statsProduct ? 'prices' : 'spend');
  const receipts = useStore((s) => s.data.receipts);

  if (!receipts.length) {
    return (
      <Empty icon={<BarChart3 size={44} />} title="Todavía no hay datos">
        <p>Importa tus tickets y aquí verás el gasto de la casa, el historial de precios y dónde te sale más barato cada producto.</p>
      </Empty>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex rounded-xl bg-zinc-200/70 p-1 text-sm font-semibold dark:bg-zinc-800">
        {(
          [
            ['spend', 'Gasto'],
            ['prices', 'Precios'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setView(k)}
            className={`flex-1 rounded-lg py-2 ${view === k ? 'bg-white shadow-sm dark:bg-zinc-700' : 'text-zinc-500'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === 'spend' ? <Spending /> : <Prices />}
    </div>
  );
}

// ---------- gasto por mes, súper y familia ----------

function Spending() {
  const receipts = useStore((s) => s.data.receipts);
  const lines = useStore((s) => s.data.lines);
  const notes = useStore((s) => s.data.priceNotes);
  const products = useStore((s) => s.data.products);
  const families = useStore((s) => s.data.families);
  const supers = useStore((s) => s.data.supermarkets);
  const start = cycleStartOf(useHousehold());

  const months = useMemo(() => lastCycles(12, start), [start]);
  const [month, setMonth] = useState(months[months.length - 1]);
  useEffect(() => setMonth(months[months.length - 1]), [months]);

  const byMonth = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of receipts) {
      const k = cycleKey(r.purchased_at, start);
      m.set(k, (m.get(k) ?? 0) + r.total);
    }
    return months.map((k) => ({ key: k, label: monthShort(k), total: Math.round((m.get(k) ?? 0) * 100) / 100 }));
  }, [receipts, months, start]);

  const monthReceipts = useMemo(() => receipts.filter((r) => cycleKey(r.purchased_at, start) === month), [receipts, month, start]);
  const monthTotal = monthReceipts.reduce((s, r) => s + r.total, 0);
  const prevKey = months[months.indexOf(month) - 1];
  const prevTotal = byMonth.find((x) => x.key === prevKey)?.total ?? 0;

  const index = useMemo(() => buildPriceIndex(receipts, lines, notes, products), [receipts, lines, notes, products]);
  const savings = useMemo(() => {
    const ids = new Set(monthReceipts.map((r) => r.id));
    return savingsFor(
      lines.filter((l) => ids.has(l.receipt_id)),
      receipts,
      index,
    );
  }, [monthReceipts, lines, receipts, index]);

  const bySuper = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of monthReceipts) m.set(r.supermarket_id ?? '', (m.get(r.supermarket_id ?? '') ?? 0) + r.total);
    return [...m.entries()]
      .map(([id, total]) => ({ name: superName(supers, id || null), color: superColor(supers, id || null), total }))
      .sort((a, b) => b.total - a.total);
  }, [monthReceipts, supers]);

  const byFamily = useMemo(() => {
    const ids = new Set(monthReceipts.map((r) => r.id));
    const pf = new Map(products.map((p) => [p.id, p.family_id]));
    const m = new Map<string, number>();
    let discounts = 0;
    for (const l of lines) {
      if (!ids.has(l.receipt_id)) continue;
      // la familia del producto o, si no hay producto (bolsa, producto borrado…), la guardada en la línea
      const fam = (l.product_id && pf.get(l.product_id)) || l.family_id;
      if (fam && families.some((f) => f.id === fam)) m.set(fam, (m.get(fam) ?? 0) + l.line_total);
      else if (l.line_total < 0) discounts += l.line_total;
    }
    const rows = [...m.entries()]
      .map(([id, total]) => ({ name: families.find((f) => f.id === id)!.name, color: '#059669', total }))
      .filter((x) => Math.abs(x.total) > 0.004)
      .sort((a, b) => b.total - a.total);
    return { rows, discounts };
  }, [monthReceipts, lines, products, families]);

  return (
    <>
      <section className={`${cardCls} p-4`}>
        <h2 className="mb-3 font-bold">Últimos 12 meses</h2>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byMonth} margin={{ top: 4, right: 0, bottom: 0, left: -18 }}>
              <CartesianGrid vertical={false} strokeOpacity={0.15} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval={0} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} width={48} />
              <Tooltip
                formatter={(v) => [eur(Number(v)), 'Gasto']}
                labelFormatter={(_, p) => (p?.[0] ? monthLabel(p[0].payload.key) : '')}
                cursor={{ fillOpacity: 0.08 }}
                contentStyle={{ borderRadius: 12, fontSize: 13 }}
              />
              <Bar
                dataKey="total"
                radius={[6, 6, 0, 0]}
                fill="#15803d"
                onClick={(d: any) => d?.key && setMonth(d.key)}
                style={{ cursor: 'pointer' }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className={`${cardCls} p-4`}>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <select className={`${inputCls} w-auto py-1.5 font-bold`} value={month} onChange={(e) => setMonth(e.target.value)}>
            {[...months].reverse().map((k) => (
              <option key={k} value={k}>
                {monthLabel(k)}
              </option>
            ))}
          </select>
          <span className="text-sm text-zinc-500">{cycleRangeLabel(month, start)}</span>
        </div>
        <p className="text-3xl font-extrabold tabular-nums">{eur(monthTotal)}</p>
        <p className="text-sm text-zinc-500">
          {monthReceipts.length} {monthReceipts.length === 1 ? 'ticket' : 'tickets'}
          {prevTotal > 0 && (
            <>
              {' · '}
              <span className={monthTotal > prevTotal ? 'text-amber-600' : 'text-emerald-700 dark:text-emerald-400'}>
                {monthTotal > prevTotal ? '+' : ''}
                {Math.round(((monthTotal - prevTotal) / prevTotal) * 100)}% que el ciclo anterior
              </span>
            </>
          )}
        </p>
        <Breakdown title="Por supermercado" rows={bySuper} />
        <Breakdown title="Por familia" rows={byFamily.rows} />
        {byFamily.discounts < -0.004 && (
          <p className="mt-2 text-sm text-zinc-500">
            Descuentos: <strong className="text-emerald-700 tabular-nums dark:text-emerald-400">{eur(byFamily.discounts)}</strong>
          </p>
        )}
      </section>

      <SavingsCard label={monthLabel(month)} savings={savings} hasReceipts={monthReceipts.length > 0} />
    </>
  );
}

function SavingsCard({
  label,
  savings,
  hasReceipts,
}: {
  label: string;
  savings: ReturnType<typeof savingsFor>;
  hasReceipts: boolean;
}) {
  const products = useStore((s) => s.data.products);
  const supers = useStore((s) => s.data.supermarkets);
  const [all, setAll] = useState(false);
  if (!hasReceipts) return null;
  const shown = all ? savings.items : savings.items.slice(0, 6);

  return (
    <section className={`${cardCls} p-4`}>
      <h2 className="flex items-center gap-2 font-bold">
        <TrendingDown size={18} className="text-emerald-700 dark:text-emerald-400" /> Dónde os habría salido más barato
      </h2>
      {!savings.compared ? (
        <p className="mt-2 text-sm text-zinc-500">
          Aún no hay precios de otros supermercados para comparar lo comprado en {label.toLowerCase()}. Se completa a medida que importáis
          tickets de distintos súper.
        </p>
      ) : !savings.items.length ? (
        <p className="mt-2 text-sm text-emerald-800 dark:text-emerald-300">
          En {label.toLowerCase()} comprasteis cada producto en su súper más barato. 👏
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-zinc-500">
            Comprando estos productos en su súper más barato, en {label.toLowerCase()} habríais ahorrado
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">{eur(savings.total)}</p>
          <ul className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
            {shown.map((s) => {
              const p = products.find((x) => x.id === s.productId);
              return (
                <li key={s.productId} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p?.name ?? 'Producto borrado'}</span>
                    <span className="block text-xs text-zinc-500">
                      {fmtPrice(s.bestPrice, s.scale)} en <strong style={{ color: superColor(supers, s.bestSuper) }}>{superName(supers, s.bestSuper)}</strong> · pagasteis{' '}
                      {fmtPrice(s.paid, s.scale)} en {superName(supers, s.paidSuper)}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold text-emerald-700 tabular-nums dark:text-emerald-400">−{eur(s.saving)}</span>
                </li>
              );
            })}
          </ul>
          {savings.items.length > 6 && (
            <button onClick={() => setAll(!all)} className="mt-2 text-sm font-semibold text-emerald-800 dark:text-emerald-400">
              {all ? 'Ver menos' : `Ver los ${savings.items.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function Breakdown({ title, rows }: { title: string; rows: { name: string; color: string; total: number }[] }) {
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.total), 0.01);
  const sum = rows.reduce((s, r) => s + r.total, 0) || 1;
  return (
    <div className="mt-5">
      <h3 className="mb-2 text-sm font-semibold text-zinc-500">{title}</h3>
      <ul className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.name}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="font-medium">{r.name}</span>
              <span className="tabular-nums">
                {eur(r.total)} <span className="text-zinc-500">· {Math.round((r.total / sum) * 100)}%</span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.total / max) * 100)}%`, background: r.color }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- precios ----------

function Prices() {
  const ui = useUI();
  const receipts = useStore((s) => s.data.receipts);
  const lines = useStore((s) => s.data.lines);
  const notes = useStore((s) => s.data.priceNotes);
  const products = useStore((s) => s.data.products);
  const supers = useStore((s) => s.data.supermarkets);
  const [selected, setSelected] = useState<string | null>(ui.statsProduct);
  const [q, setQ] = useState('');

  useEffect(() => {
    if (ui.statsProduct) setSelected(ui.statsProduct);
  }, [ui.statsProduct]);

  const index = useMemo(() => buildPriceIndex(receipts, lines, notes, products), [receipts, lines, notes, products]);
  const withPrices = useMemo(
    () => products.filter((p) => index.has(p.id) && matchesSearch(p.name, q)).sort(byName),
    [products, index, q],
  );

  const sel = products.find((p) => p.id === selected);
  if (sel) return <ProductPrices productId={sel.id} index={index} onBack={() => setSelected(null)} />;

  // ahorro por envase, con el tamaño de la última compra
  const totalSaving = withPrices.reduce((s, p) => {
    const pts = index.get(p.id)!;
    return s + (cheapest(pts)?.saving ?? 0) * pts[pts.length - 1].amount;
  }, 0);

  return (
    <>
      {totalSaving > 0.01 && (
        <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          <TrendingDown size={16} className="mr-1 inline" />
          Comprando cada producto donde es más barato ahorrarías unos <strong>{eur(totalSaving)}</strong> por cada vez que compras todo.
        </p>
      )}
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
        <input className={`${inputCls} pl-10`} placeholder="Buscar producto" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!withPrices.length ? (
        <p className="py-8 text-center text-zinc-500">Ningún producto con precios todavía.</p>
      ) : (
        <ul className={`${cardCls} divide-y divide-zinc-100 dark:divide-zinc-800`}>
          {withPrices.map((p) => {
            const pts = index.get(p.id)!;
            const best = cheapest(pts);
            const last = pts[pts.length - 1];
            const scale = priceScale(pts);
            return (
              <li key={p.id}>
                <button onClick={() => setSelected(p.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left">
                  <Thumb product={p} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="block text-xs text-zinc-500">
                      {best ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Más barato en {superName(supers, best.supermarketId)}
                          {best.saving * scale.factor > 0.004 ? ` (−${fmtPrice(best.saving, scale)})` : ''}
                        </span>
                      ) : (
                        `${superName(supers, last.supermarketId)} · ${fmtDate(last.date)}`
                      )}
                    </span>
                  </span>
                  <span className="font-bold tabular-nums">{fmtPrice(best?.price ?? last.unit, scale)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Qué precios se enseñan y cómo se comparan */
function scaleNote(s: PriceScale) {
  const how = s.metric === 'kg' ? 'por kilo' : s.metric === 'l' ? 'por litro' : 'por unidad';
  if (s.suffix) return `Envases de distinto tamaño: los precios son ${how}.`;
  if (s.metric === 'ud') return s.factor > 1 ? `Precio del pack de ${s.factor} unidades.` : 'Precio de cada envase.';
  return `Precio de cada envase. Si cambia de tamaño, se compara ${how}.`;
}

function ProductPrices({
  productId,
  index,
  onBack,
}: {
  productId: string;
  index: ReturnType<typeof buildPriceIndex>;
  onBack: () => void;
}) {
  const product = useStore((s) => s.data.products).find((p) => p.id === productId)!;
  const supers = useStore((s) => s.data.supermarkets);
  const notes = useStore((s) => s.data.priceNotes).filter((n) => n.product_id === productId);
  const [noting, setNoting] = useState(false);
  const points = index.get(productId) ?? [];
  const stats = superStats(points);
  const best = cheapest(points);
  const scale = priceScale(points);
  const superIds = [...new Set(points.map((p) => p.supermarketId ?? 'none'))];

  const chartData = useMemo(() => {
    const rows = new Map<string, Record<string, number | string>>();
    for (const p of points) {
      const row = rows.get(p.date) ?? { date: p.date };
      row[p.supermarketId ?? 'none'] = Math.round(p.unit * scale.factor * 100) / 100;
      rows.set(p.date, row);
    }
    return [...rows.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }, [points, scale.factor]);

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="flex items-center gap-1 text-sm font-semibold text-emerald-800 dark:text-emerald-400">
        <ArrowLeft size={16} /> Todos los productos
      </button>
      <div className="flex items-center gap-3">
        <Thumb product={product} size={52} />
        <h2 className="text-xl font-bold leading-tight">{product.name}</h2>
      </div>
      <button onClick={() => setNoting(true)} className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800 dark:text-emerald-400">
        <PencilLine size={16} /> Anotar un precio visto en la tienda
      </button>
      {noting && (
        <PriceNoteSheet productId={product.id} productName={product.name} supermarketId={product.supermarket_id} onClose={() => setNoting(false)} />
      )}

      {!points.length ? (
        <p className="text-zinc-500">Este producto aún no aparece en ningún ticket.</p>
      ) : (
        <>
          <section className={`${cardCls} p-4`}>
            <h3 className="font-bold">Historial de precios</h3>
            <p className="mb-3 text-xs text-zinc-500">{scaleNote(scale)}</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.15} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(d) => fmtDate(String(d)).replace(/ \d{4}$/, '')}
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    minTickGap={24}
                  />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={48} domain={['auto', 'auto']} tickFormatter={(v) => `${v}€`} />
                  <Tooltip
                    formatter={(v, name) => [`${eur(Number(v))}${scale.suffix}`, superName(supers, name === 'none' ? null : String(name))]}
                    labelFormatter={(d) => fmtDate(String(d))}
                    contentStyle={{ borderRadius: 12, fontSize: 13 }}
                  />
                  {superIds.map((id) => (
                    <Line
                      key={id}
                      dataKey={id}
                      stroke={superColor(supers, id === 'none' ? null : id)}
                      strokeWidth={2.5}
                      dot={{ r: 3.5 }}
                      connectNulls
                      type="monotone"
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className={`${cardCls} overflow-hidden`}>
            <h3 className="px-4 pt-4 pb-2 font-bold">Por supermercado</h3>
            <table className="w-full text-sm">
              <thead className="text-xs text-zinc-500">
                <tr>
                  <th className="px-4 py-1 text-left font-medium">Súper</th>
                  <th className="px-2 py-1 text-right font-medium">Último</th>
                  <th className="px-2 py-1 text-right font-medium">Medio</th>
                  <th className="px-4 py-1 text-right font-medium">Mínimo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {stats.map((s) => {
                  const stale = isStale(s, stats);
                  return (
                  <tr
                    key={s.supermarketId ?? 'none'}
                    className={
                      best && s.supermarketId === best.supermarketId
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                        : stale
                          ? 'text-zinc-400'
                          : ''
                    }
                  >
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-2 font-medium">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: superColor(supers, s.supermarketId) }} />
                        {superName(supers, s.supermarketId)}
                      </span>
                      <span className="text-xs text-zinc-500">
                        {s.count} {s.count === 1 ? 'precio' : 'precios'} · {fmtDate(s.lastDate)}
                        {stale && ' · precio antiguo, no se compara'}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold tabular-nums">{fmtPrice(s.last, scale)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{fmtPrice(s.avg, scale)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtPrice(s.min, scale)}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            {best && (
              <p className="px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300">
                <TrendingDown size={15} className="mr-1 inline" />
                Te sale más barato en <strong>{superName(supers, best.supermarketId)}</strong>.
              </p>
            )}
          </section>

          {!!notes.length && (
            <section className={`${cardCls} p-4`}>
              <h3 className="mb-1 font-bold">Precios anotados en la tienda</h3>
              <p className="mb-2 text-xs text-zinc-500">Cuentan para comparar, no para el gasto.</p>
              <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                {[...notes]
                  .sort((a, b) => b.seen_at.localeCompare(a.seen_at))
                  .map((n) => (
                    <li key={n.id} className="flex items-center justify-between gap-3 py-2">
                      <span>
                        <strong style={{ color: superColor(supers, n.supermarket_id) }}>{superName(supers, n.supermarket_id)}</strong> ·{' '}
                        {fmtDate(n.seen_at)}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="font-semibold tabular-nums">
                          {eur(n.price)}
                          {n.pack_units > 1 ? ` (${n.pack_units} uds)` : ''}
                        </span>
                        <button
                          aria-label="Borrar precio"
                          className="text-zinc-400"
                          onClick={() => confirm('¿Borrar este precio anotado?') && db.remove('price_notes', { id: n.id })}
                        >
                          <Trash2 size={16} />
                        </button>
                      </span>
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
