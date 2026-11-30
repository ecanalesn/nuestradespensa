import { useMemo, useRef, useState } from 'react';
import { Bot, Camera, ChevronDown, ClipboardPaste, Copy, ReceiptEuro, PencilLine, Trash2 } from 'lucide-react';
import { db, getState, useHousehold, useStore } from '../lib/store';
import type { Receipt, ReceiptLine, ReceiptSource } from '../lib/types';
import {
  CLAUDE_INSTRUCTIONS,
  buildDraft,
  emptyLine,
  imageToText,
  parseClaudeJson,
  parseReceiptText,
  pdfToText,
  type Draft,
  type ParsedReceipt,
} from '../lib/receipt';
import { cycleStartOf, detectPack, linePack, superColor, superName } from '../lib/logic';
import { cycleKey, eur, fmtDate, num, todayIso, toNumber } from '../lib/format';
import { LAST_FINISH_KEY } from './ShoppingList';
import { TicketReview } from './TicketReview';
import { Button, Empty, Sheet, cardCls, inputCls, toast } from './ui';

function restockDefault() {
  try {
    const t = Number(localStorage.getItem(LAST_FINISH_KEY) || 0);
    return Date.now() - t > 12 * 3600 * 1000;
  } catch {
    return true;
  }
}

export function Tickets() {
  const receipts = useStore((s) => s.data.receipts);
  const supers = useStore((s) => s.data.supermarkets);
  const lines = useStore((s) => s.data.lines);
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [ocr, setOcr] = useState<number | null>(null);
  const [detail, setDetail] = useState<Receipt | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const sorted = useMemo(
    () => [...receipts].sort((a, b) => b.purchased_at.localeCompare(a.purchased_at) || (b.created_at ?? '').localeCompare(a.created_at ?? '')),
    [receipts],
  );
  const start = cycleStartOf(useHousehold());
  const thisMonth = receipts.filter((r) => cycleKey(r.purchased_at, start) === cycleKey(todayIso(), start)).length;

  const open = (parsed: ParsedReceipt, source: ReceiptSource) => {
    const restock = restockDefault();
    setDraft(buildDraft(parsed, getState().data, source, restock));
  };

  function fromClaude() {
    setError('');
    try {
      open(parseClaudeJson(pasted), 'claude');
      setPasted('');
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function pasteFromClipboard() {
    try {
      const t = await navigator.clipboard.readText();
      setPasted(t);
    } catch {
      toast('No puedo leer el portapapeles: mantén pulsado el cuadro y pega');
    }
  }

  async function fromFile(file: File) {
    setError('');
    const known = getState().data.supermarkets.map((s) => s.name);
    try {
      let text = '';
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        setOcr(0);
        text = await pdfToText(file);
        if (text.replace(/\s/g, '').length < 20) throw new Error('Este PDF es una imagen escaneada. Mándaselo mejor a Claude.');
      } else {
        if (!navigator.onLine && !(await hasOcrCache())) throw new Error('La primera lectura en el móvil necesita conexión para descargar el lector.');
        setOcr(0);
        text = await imageToText(file, (p) => setOcr(p));
      }
      open(parseReceiptText(text, known), 'ocr');
    } catch (e: any) {
      setError(e.message ?? 'No se ha podido leer el ticket');
    } finally {
      setOcr(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function manual() {
    setDraft({
      supermarketId: null,
      supermarketName: '',
      date: todayIso(),
      total: 0,
      lines: [emptyLine()],
      source: 'manual',
      restock: restockDefault(),
    });
  }

  async function copyInstructions() {
    try {
      await navigator.clipboard.writeText(CLAUDE_INSTRUCTIONS);
      toast('Instrucciones copiadas');
    } catch {
      toast('No se ha podido copiar');
    }
  }

  return (
    <div className="space-y-4">
      {/* Claude */}
      <section className={`${cardCls} space-y-3 p-4`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Bot size={20} className="text-emerald-700 dark:text-emerald-400" /> Leer con Claude
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Manda la foto o el PDF a tu Proyecto «Tickets NuestraDespensa» en Claude, copia la respuesta y pégala aquí.
            </p>
          </div>
        </div>
        <textarea
          className={`${inputCls} min-h-28 font-mono text-sm`}
          placeholder='{"supermercado": "...", "lineas": [...]}'
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={pasteFromClipboard}>
            <ClipboardPaste size={18} /> Pegar
          </Button>
          <Button onClick={fromClaude} disabled={!pasted.trim()}>
            Revisar ticket
          </Button>
        </div>
        <button onClick={() => setShowHelp(!showHelp)} className="flex w-full items-center justify-between pt-1 text-sm font-semibold text-emerald-800 dark:text-emerald-400">
          Cómo preparar el Proyecto en Claude (una sola vez)
          <ChevronDown size={18} className={showHelp ? 'rotate-180' : ''} />
        </button>
        {showHelp && (
          <div className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
            <ol className="list-decimal space-y-1 pl-5">
              <li>En la app o la web de Claude, abre «Proyectos» y crea uno llamado «Tickets NuestraDespensa».</li>
              <li>Pulsa «Instrucciones del proyecto» y pega el texto de abajo.</li>
              <li>Cada vez que compres: abre el proyecto, adjunta la foto o el PDF del ticket y envíalo (no hace falta escribir nada).</li>
              <li>Copia la respuesta y pégala aquí arriba.</li>
            </ol>
            <p className="text-xs text-zinc-500">Cada uno puede crear el proyecto en su propia cuenta de Claude.</p>
            <pre className="max-h-56 overflow-auto rounded-xl bg-zinc-100 p-3 text-xs whitespace-pre-wrap dark:bg-zinc-800">{CLAUDE_INSTRUCTIONS}</pre>
            <Button variant="secondary" className="w-full" onClick={copyInstructions}>
              <Copy size={18} /> Copiar instrucciones
            </Button>
          </div>
        )}
      </section>

      {/* Otras formas */}
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => fileRef.current?.click()} disabled={ocr !== null} className={`${cardCls} p-4 text-left`}>
          <Camera size={22} className="mb-2 text-emerald-700 dark:text-emerald-400" />
          <p className="font-bold">Leer en el móvil</p>
          <p className="text-xs text-zinc-500">Foto o PDF, sin enviar nada. Menos preciso.</p>
        </button>
        <button onClick={manual} className={`${cardCls} p-4 text-left`}>
          <PencilLine size={22} className="mb-2 text-emerald-700 dark:text-emerald-400" />
          <p className="font-bold">A mano</p>
          <p className="text-xs text-zinc-500">Escribe las líneas tú.</p>
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && fromFile(e.target.files[0])}
      />

      {ocr !== null && (
        <div className={`${cardCls} p-4`}>
          <p className="mb-2 text-sm font-medium">Leyendo el ticket… {Math.round(ocr * 100)}%</p>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div className="h-full bg-emerald-600 transition-all" style={{ width: `${Math.max(5, ocr * 100)}%` }} />
          </div>
        </div>
      )}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">{error}</p>}

      {/* Historial */}
      <section>
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="text-lg font-bold">Historial</h2>
          <span className="text-sm text-zinc-500">
            {thisMonth} {thisMonth === 1 ? 'ticket' : 'tickets'} en este ciclo
          </span>
        </div>
        {!sorted.length ? (
          <div className={cardCls}>
            <Empty icon={<ReceiptEuro size={40} />} title="Aún no hay tickets">
              Con cada ticket se guardan los precios para ver el historial y dónde es más barato.
            </Empty>
          </div>
        ) : (
          <ul className={`${cardCls} divide-y divide-zinc-100 dark:divide-zinc-800`}>
            {sorted.map((r) => (
              <li key={r.id}>
                <button onClick={() => setDetail(r)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: superColor(supers, r.supermarket_id) }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{superName(supers, r.supermarket_id)}</span>
                    <span className="block text-xs text-zinc-500">
                      {fmtDate(r.purchased_at)} · {lines.filter((l) => l.receipt_id === r.id).length} líneas
                    </span>
                  </span>
                  <span className="font-bold tabular-nums">{eur(r.total)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {draft && <TicketReview draft={draft} onClose={() => setDraft(null)} />}
      {detail && <ReceiptDetail receipt={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

async function hasOcrCache() {
  try {
    return (await caches.keys()).includes('ocr-assets');
  } catch {
    return false;
  }
}

function ReceiptDetail({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  const supers = useStore((s) => s.data.supermarkets);
  const products = useStore((s) => s.data.products);
  const lines = useStore((s) => s.data.lines).filter((l) => l.receipt_id === receipt.id);
  const sum = lines.reduce((s, l) => s + l.line_total, 0);

  function remove() {
    if (!confirm('¿Borrar este ticket? Sus precios dejarán de contar en el historial. La despensa no cambia.')) return;
    db.remove('receipts', { id: receipt.id });
    for (const l of lines) db.remove('receipt_lines', { id: l.id }); // en el servidor se borran solas; esto limpia la copia local
    toast('Ticket borrado');
    onClose();
  }

  function editPack(l: ReceiptLine) {
    const v = prompt(`¿Cuántas unidades trae cada envase de «${l.description}»? (pack de 3 = 3)`, String(linePack(l)));
    if (v == null) return;
    const n = Math.round(toNumber(v, 0));
    if (n <= 0) return toast('Pon un número de unidades');
    db.update('receipt_lines', l.id, { pack_units: n === detectPack(l.description) ? null : n });
    toast(n > 1 ? `Envase de ${n} unidades` : 'Envase de 1 unidad');
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`${superName(supers, receipt.supermarket_id)} · ${fmtDate(receipt.purchased_at)}`}
      footer={
        <Button variant="danger" className="w-full" onClick={remove}>
          <Trash2 size={18} /> Borrar ticket
        </Button>
      }
    >
      <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
        {lines.map((l) => {
          const p = products.find((x) => x.id === l.product_id);
          const pack = linePack(l);
          return (
            <li key={l.id} className="flex justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block truncate">{l.description}</span>
                <span className="block text-xs text-zinc-500">
                  {num(l.quantity)} × {eur(l.unit_price)}
                  {p ? ` · ${p.name}` : ''}
                </span>
                {p && (
                  <button onClick={() => editPack(l)} className="text-xs font-medium text-emerald-800 dark:text-emerald-400">
                    {pack > 1 ? `Envase de ${pack} uds · ${eur(l.unit_price / pack)}/ud` : 'Envase de 1 ud'} · cambiar
                  </button>
                )}
              </span>
              <span className="font-semibold tabular-nums">{eur(l.line_total)}</span>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex justify-between border-t border-zinc-200 pt-3 font-bold dark:border-zinc-800">
        <span>Total</span>
        <span>{eur(receipt.total)}</span>
      </div>
      {Math.abs(sum - receipt.total) > 0.02 && <p className="mt-1 text-xs text-amber-600">Las líneas suman {eur(sum)}.</p>}
    </Sheet>
  );
}
