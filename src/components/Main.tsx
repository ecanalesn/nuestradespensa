import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { BarChart3, CloudOff, ReceiptEuro, ListChecks, Package, RefreshCw, ScanBarcode, Settings as SettingsIcon } from 'lucide-react';
import { getState, startDemo, startStore, stopStore, useStore, db } from '../lib/store';
import { demoData } from '../lib/demo';
import type { Product } from '../lib/types';
import { needsBuying } from '../lib/logic';
import { lookupBarcode, guessFamily, type OffProduct } from '../lib/openfoodfacts';
import { LinkBarcodeSheet } from './LinkBarcodeSheet';
import { Pantry } from './Pantry';
import { ShoppingList } from './ShoppingList';
import { Tickets } from './Tickets';
import { Stats } from './Stats';
import { Settings } from './Settings';
import { Scanner } from './Scanner';
import { ProductForm } from './ProductForm';
import { ScanSheet } from './ScanSheet';
import { IconButton, toast } from './ui';

export type Tab = 'pantry' | 'list' | 'tickets' | 'stats' | 'settings';
type ScanMode = 'pantry' | 'shop';

interface UI {
  tab: Tab;
  setTab: (t: Tab) => void;
  openProduct: (p: Partial<Product> | null, opts?: { addToCart?: boolean }) => void;
  openScanner: (mode: ScanMode) => void;
  openStats: (productId: string) => void;
  statsProduct: string | null;
  userId: string;
  email: string;
  leave: () => void;
  /** despensa de ejemplo sin cuenta: nada se guarda */
  demo: boolean;
}

const UICtx = createContext<UI | null>(null);
export const useUI = () => useContext(UICtx)!;

const TITLES: Record<Tab, string> = {
  pantry: 'Despensa',
  list: 'Lista de la compra',
  tickets: 'Tickets',
  stats: 'Precios y gasto',
  settings: 'Ajustes',
};

/** session null = modo demo */
export function Main({ hid, session, onLeave }: { hid: string; session: Session | null; onLeave: () => void }) {
  const demo = session === null;
  const [tab, setTabState] = useState<Tab>(() => (sessionStorage.getItem('tab') as Tab) || 'pantry');
  const [scanMode, setScanMode] = useState<ScanMode | null>(null);
  const [form, setForm] = useState<{ initial: Partial<Product>; addToCart?: boolean } | null>(null);
  const [scanned, setScanned] = useState<Product | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [pending, setPending] = useState<{ code: string; mode: ScanMode; off: OffProduct | null } | null>(null);
  const [statsProduct, setStatsProduct] = useState<string | null>(null);

  const loaded = useStore((s) => s.loaded);
  const household = useStore((s) => s.data.households[0]);

  useEffect(() => {
    if (demo) startDemo(hid, demoData());
    else void startStore(hid);
    return () => stopStore();
  }, [hid, demo]);

  const setTab = useCallback((t: Tab) => {
    if (t !== 'stats') setStatsProduct(null);
    setTabState(t);
    try {
      sessionStorage.setItem('tab', t);
    } catch {}
    window.scrollTo({ top: 0 });
  }, []);

  async function handleCode(code: string, mode: ScanMode) {
    setScanMode(null);
    const { products } = getState().data;
    const p = products.find((x) => x.barcode === code);
    if (p) {
      if (mode === 'shop') {
        db.updateProduct(p.id, { in_cart: true, on_list: needsBuying(p) ? p.on_list : true });
        toast(`${p.name}: al carro`);
      } else setScanned(p);
      return;
    }
    setLookingUp(true);
    const off = navigator.onLine ? await lookupBarcode(code) : null;
    setLookingUp(false);
    // si hay productos sin código (creados desde tickets o a mano), se pregunta si es uno de ellos
    if (products.some((x) => !x.barcode)) setPending({ code, mode, off });
    else createFromCode(code, mode, off);
  }

  function createFromCode(code: string, mode: ScanMode, off: OffProduct | null) {
    setPending(null);
    if (!off) toast(navigator.onLine ? 'Producto no encontrado: rellénalo a mano' : 'Sin conexión: rellénalo a mano');
    setForm({
      initial: {
        barcode: code,
        name: off?.name ?? '',
        image_url: off?.image_url ?? null,
        allergens: off?.allergens ?? [],
        family_id: off ? guessFamily(off.categories, getState().data.families) : null,
        stock: mode === 'shop' ? 0 : 1,
      },
      addToCart: mode === 'shop',
    });
  }

  function linkCode(p: Product, code: string, mode: ScanMode, off: OffProduct | null) {
    setPending(null);
    const patch: Partial<Product> = { barcode: code };
    if (!p.image_url && off?.image_url) patch.image_url = off.image_url;
    if (!p.allergens.length && off?.allergens.length) patch.allergens = off.allergens;
    if (mode === 'shop') {
      patch.in_cart = true;
      if (!needsBuying(p)) patch.on_list = true;
      db.updateProduct(p.id, patch);
      toast(`${p.name}: código guardado y al carro`);
    } else {
      db.updateProduct(p.id, patch);
      toast('Código guardado');
      setScanned({ ...p, ...patch });
    }
  }

  const ui = useMemo<UI>(
    () => ({
      tab,
      setTab,
      openProduct: (p, opts) => setForm({ initial: p ?? {}, addToCart: opts?.addToCart }),
      openScanner: (m) => setScanMode(m),
      openStats: (id) => {
        setStatsProduct(id);
        setTab('stats');
      },
      statsProduct,
      userId: session?.user.id ?? 'demo-user',
      email: session?.user.email ?? '',
      leave: onLeave,
      demo,
    }),
    [tab, setTab, statsProduct, session, onLeave, demo],
  );

  return (
    <UICtx.Provider value={ui}>
      <div className="min-h-dvh text-zinc-900 dark:text-zinc-100">
        <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-[#f4eedf]/90 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
          <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-4">
            <div className="flex min-w-0 items-center gap-3">
              {/* El logo lleva siempre a la despensa, como la página de inicio */}
              <button
                type="button"
                onClick={() => setTab('pantry')}
                aria-label="Ir a la despensa"
                className="shrink-0 rounded-xl transition active:scale-95"
              >
                <img src="/icon.svg" alt="" className="h-9 w-9 rounded-xl shadow-sm" />
              </button>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-lg font-extrabold tracking-tight text-emerald-800 dark:text-emerald-300">NuestraDespensa</p>
                <h1 className="truncate text-xs font-semibold text-zinc-500">{TITLES[tab]}</h1>
              </div>
            </div>
            <div className="flex items-center">
              <SyncBadge />
              <IconButton
                aria-label="Ajustes"
                onClick={() => setTab('settings')}
                className={tab === 'settings' ? 'bg-zinc-200 dark:bg-zinc-800' : ''}
              >
                <SettingsIcon size={21} />
              </IconButton>
            </div>
          </div>
          {demo && (
            <div className="flex items-center justify-center gap-3 bg-emerald-700 px-4 py-1.5 text-xs font-medium text-white">
              <span>Modo demo: los cambios no se guardan</span>
              <button type="button" onClick={onLeave} className="rounded-full bg-white/20 px-2.5 py-0.5 font-semibold active:bg-white/30">
                Salir
              </button>
            </div>
          )}
        </header>

        <main className="mx-auto max-w-2xl px-4 pt-4 pb-32">
          {!loaded && !household ? (
            <p className="py-16 text-center text-zinc-500">Cargando tu despensa…</p>
          ) : tab === 'pantry' ? (
            <Pantry />
          ) : tab === 'list' ? (
            <ShoppingList />
          ) : tab === 'tickets' ? (
            <Tickets />
          ) : tab === 'stats' ? (
            <Stats />
          ) : (
            <Settings />
          )}
        </main>

        <BottomNav tab={tab} setTab={setTab} onScan={() => setScanMode(tab === 'list' ? 'shop' : 'pantry')} />
      </div>

      {scanMode && (
        <Scanner
          title={scanMode === 'shop' ? 'Escanear al carro' : 'Escanear producto'}
          onCode={(c) => handleCode(c, scanMode)}
          onClose={() => setScanMode(null)}
        />
      )}
      {lookingUp && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/40">
          <div className="rounded-2xl bg-white px-5 py-4 font-medium shadow-xl dark:bg-zinc-900">Buscando el producto…</div>
        </div>
      )}
      <ScanSheet
        product={scanned}
        onClose={() => setScanned(null)}
        onScanAgain={() => {
          setScanned(null);
          setScanMode('pantry');
        }}
      />
      {pending && (
        <LinkBarcodeSheet
          code={pending.code}
          off={pending.off}
          onLink={(p) => linkCode(p, pending.code, pending.mode, pending.off)}
          onCreate={() => createFromCode(pending.code, pending.mode, pending.off)}
          onClose={() => setPending(null)}
        />
      )}
      {form && <ProductForm initial={form.initial} addToCart={form.addToCart} onClose={() => setForm(null)} />}
    </UICtx.Provider>
  );
}

function SyncBadge() {
  const online = useStore((s) => s.online);
  const pending = useStore((s) => s.outbox.length);
  const syncing = useStore((s) => s.syncing);
  if (!online)
    return (
      <span className="mr-1 flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
        <CloudOff size={14} /> Sin conexión{pending ? ` · ${pending}` : ''}
      </span>
    );
  if (pending || syncing)
    return (
      <span className="mr-1 flex items-center gap-1 text-xs text-zinc-500">
        <RefreshCw size={14} className="animate-spin" />
      </span>
    );
  return null;
}

function BottomNav({ tab, setTab, onScan }: { tab: Tab; setTab: (t: Tab) => void; onScan: () => void }) {
  const listCount = useStore((s) => s.data.products).filter(needsBuying).length;
  const item = (t: Tab, label: string, Icon: typeof Package, badge?: number) => (
    <button
      type="button"
      onClick={() => setTab(t)}
      className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${
        tab === t ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-500'
      }`}
    >
      <Icon size={23} strokeWidth={tab === t ? 2.4 : 2} />
      {label}
      {!!badge && (
        <span className="absolute top-1 left-1/2 ml-2 min-w-5 rounded-full bg-emerald-600 px-1.5 text-[10px] leading-5 text-white">
          {badge}
        </span>
      )}
    </button>
  );
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
      <div className="mx-auto grid max-w-2xl grid-cols-5 items-end">
        {item('pantry', 'Despensa', Package)}
        {item('list', 'Lista', ListChecks, listCount)}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onScan}
            aria-label="Escanear"
            className="-mt-6 mb-1 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-700 text-white shadow-lg shadow-emerald-900/30 ring-4 ring-white active:bg-emerald-800 dark:ring-zinc-900"
          >
            <ScanBarcode size={28} />
          </button>
        </div>
        {item('tickets', 'Tickets', ReceiptEuro)}
        {item('stats', 'Gasto', BarChart3)}
      </div>
    </nav>
  );
}
