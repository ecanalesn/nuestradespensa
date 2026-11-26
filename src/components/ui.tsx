import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, X } from 'lucide-react';
import type { Product } from '../lib/types';

export const inputCls =
  'w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/25 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100';

export const cardCls = 'rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const variants: Record<Variant, string> = {
  primary: 'bg-emerald-700 text-white hover:bg-emerald-800 active:bg-emerald-900 disabled:bg-zinc-300 dark:disabled:bg-zinc-700',
  secondary:
    'bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 disabled:opacity-50',
  ghost: 'text-emerald-800 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-zinc-800 disabled:opacity-50',
  danger: 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950',
};

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-[15px] font-semibold transition-colors disabled:cursor-not-allowed ${variants[variant]} ${className}`}
    />
  );
}

export function IconButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-200/70 active:bg-zinc-300 dark:text-zinc-300 dark:hover:bg-zinc-800 ${className}`}
    />
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-zinc-600 dark:text-zinc-400">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="sheet-in relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-white text-zinc-900 shadow-2xl sm:max-w-lg sm:rounded-3xl dark:bg-zinc-900 dark:text-zinc-100">
        <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <IconButton onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && (
          <div className="border-t border-zinc-200 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-zinc-800">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function Stepper({
  value,
  onMinus,
  onPlus,
  low,
}: {
  value: string | number;
  onMinus: () => void;
  onPlus: () => void;
  low?: boolean;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onMinus}
        aria-label="Restar uno"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-700 active:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200"
      >
        <Minus size={16} />
      </button>
      <span
        className={`min-w-8 text-center text-base font-bold tabular-nums ${low ? 'text-amber-600 dark:text-amber-400' : ''}`}
      >
        {value}
      </span>
      <button
        type="button"
        onClick={onPlus}
        aria-label="Sumar uno"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 active:bg-emerald-300 dark:bg-emerald-950 dark:text-emerald-300"
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

export function Thumb({ product, size = 44 }: { product: Pick<Product, 'name' | 'image_url'>; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (product.image_url && !broken) {
    return (
      <img
        src={product.image_url}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-xl bg-white object-contain ring-1 ring-zinc-200 dark:ring-zinc-700"
      />
    );
  }
  return (
    <div
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
    >
      {product.name.trim().charAt(0).toUpperCase() || '?'}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5">
      <span className="text-[15px]">{label}</span>
      <span className="relative inline-flex">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-7 w-12 rounded-full bg-zinc-300 transition-colors peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 dark:bg-zinc-700" />
        <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center text-zinc-500">
      <div className="mb-3 text-zinc-400">{icon}</div>
      <p className="text-base font-semibold text-zinc-700 dark:text-zinc-300">{title}</p>
      {children && <div className="mt-1 text-sm">{children}</div>}
    </div>
  );
}

// ---------- avisos breves ----------

type ToastMsg = { id: number; text: string };
let toastListener: ((t: ToastMsg) => void) | null = null;
let toastId = 0;
export function toast(text: string) {
  toastListener?.({ id: ++toastId, text });
}

export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    toastListener = (t) => {
      setItems((xs) => [...xs.slice(-2), t]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== t.id)), 2600);
    };
    return () => {
      toastListener = null;
    };
  }, []);
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <div
          key={t.id}
          className="toast-in rounded-full bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900"
        >
          {t.text}
        </div>
      ))}
    </div>,
    document.body,
  );
}

/** Estado guardado en el navegador (preferencias de este móvil) */
export function usePersisted<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key);
      return s ? (JSON.parse(s) as T) : initial;
    } catch {
      return initial;
    }
  });
  const set = (nv: T) => {
    setV(nv);
    try {
      localStorage.setItem(key, JSON.stringify(nv));
    } catch {}
  };
  return [v, set] as const;
}
