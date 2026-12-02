import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Copy, LogOut, Monitor, Moon, Plus, RefreshCw, Share2, Sun, Trash2 } from 'lucide-react';
import { db, syncNow, useHousehold, useStore } from '../lib/store';
import { supabase } from '../lib/supabase';
import type { Family, Supermarket } from '../lib/types';
import { ALLERGENS } from '../lib/allergens';
import { bySort, cycleStartOf } from '../lib/logic';
import { uuid } from '../lib/format';
import { getTheme, setTheme, type ThemeMode } from '../lib/theme';
import { useUI } from './Main';
import { Button, IconButton, cardCls, inputCls, toast } from './ui';

export function Settings() {
  const ui = useUI();
  const household = useHousehold();
  const members = useStore((s) => s.data.members);
  const pending = useStore((s) => s.outbox.length);
  const lastSync = useStore((s) => s.lastSync);
  const lastError = useStore((s) => s.lastError);
  const [theme, setThemeState] = useState<ThemeMode>(getTheme());

  if (!household) return null;
  const me = members.find((m) => m.user_id === ui.userId);

  async function share() {
    const text = `Entra en NuestraDespensa y únete con el código ${household!.join_code}: ${location.origin}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'NuestraDespensa', text });
      } catch {}
    } else {
      await navigator.clipboard.writeText(text).catch(() => {});
      toast('Copiado');
    }
  }

  async function leave() {
    if (ui.demo) return ui.leave();
    if (!confirm('¿Salir de este hogar? Dejarás de ver su despensa. Si compartís la misma cuenta, saldréis los dos.')) return;
    const { error } = await supabase.from('household_members').delete().eq('household_id', household!.id).eq('user_id', ui.userId);
    if (error) return toast('No se ha podido salir: ' + error.message);
    ui.leave();
  }

  return (
    <div className="space-y-5">
      <Section title="Hogar">
        <div className="space-y-3 p-4">
          <input
            className={inputCls}
            defaultValue={household.name}
            onBlur={(e) => e.target.value.trim() && e.target.value !== household.name && db.update('households', household.id, { name: e.target.value.trim() })}
          />
          <div className="rounded-2xl bg-emerald-50 p-4 text-center dark:bg-emerald-950/40">
            <p className="text-sm text-emerald-900 dark:text-emerald-200">Código para unirse</p>
            <p className="my-1 font-mono text-3xl font-extrabold tracking-[0.3em] text-emerald-900 dark:text-emerald-100">
              {household.join_code}
            </p>
            <div className="mt-2 flex justify-center gap-2">
              <Button
                variant="secondary"
                onClick={() => navigator.clipboard.writeText(household.join_code).then(() => toast('Código copiado'), () => {})}
              >
                <Copy size={16} /> Copiar
              </Button>
              <Button variant="secondary" onClick={share}>
                <Share2 size={16} /> Compartir
              </Button>
            </div>
          </div>
          <div>
            <p className="mb-1 text-sm font-medium text-zinc-500">Miembros</p>
            <ul className="space-y-1">
              {members.map((m) => (
                <li key={m.user_id} className="text-[15px]">
                  {m.display_name || 'Sin nombre'} {m.user_id === ui.userId && <span className="text-zinc-500">(tú)</span>}
                </li>
              ))}
            </ul>
          </div>
          {me && (
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-zinc-500">Tu nombre</span>
              <input
                className={inputCls}
                defaultValue={me.display_name}
                onBlur={(e) =>
                  e.target.value !== me.display_name &&
                  db.updateWhere('household_members', { household_id: household.id, user_id: ui.userId }, { display_name: e.target.value.trim() })
                }
              />
            </label>
          )}
        </div>
      </Section>

      <Section title="Ciclo de compra" subtitle="El gasto se agrupa por ciclos. Con el día 26, lo comprado del 26 de octubre al 25 de noviembre cuenta como «Noviembre».">
        <div className="flex items-center gap-3 p-4">
          <span className="text-[15px]">Empieza el día</span>
          <select
            className={`${inputCls} w-24`}
            value={cycleStartOf(household)}
            onChange={(e) => db.update('households', household.id, { cycle_start_day: Number(e.target.value) })}
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <span className="text-sm text-zinc-500">{cycleStartOf(household) === 1 ? '(mes natural)' : `al ${cycleStartOf(household) - 1} del mes siguiente`}</span>
        </div>
      </Section>

      <SupermarketsEditor />
      <FamiliesEditor />

      <Section title="Alergias e intolerancias" subtitle="Se avisará con un icono rojo en los productos que las contengan.">
        <div className="flex flex-wrap gap-1.5 p-4">
          {ALLERGENS.map((a) => {
            const on = household.avoid_allergens.includes(a.tag);
            return (
              <button
                key={a.tag}
                onClick={() =>
                  db.update('households', household.id, {
                    avoid_allergens: on ? household.avoid_allergens.filter((x) => x !== a.tag) : [...household.avoid_allergens, a.tag],
                  })
                }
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
      </Section>

      <Section title="Apariencia">
        <div className="grid grid-cols-3 gap-2 p-4">
          {(
            [
              ['system', 'Sistema', Monitor],
              ['light', 'Claro', Sun],
              ['dark', 'Oscuro', Moon],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              onClick={() => {
                setTheme(k);
                setThemeState(k);
              }}
              className={`flex flex-col items-center gap-1 rounded-xl border py-3 text-sm font-medium ${
                theme === k
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-zinc-700'
              }`}
            >
              <Icon size={20} /> {label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Sincronización">
        <div className="space-y-2 p-4 text-sm">
          <p>
            {pending ? `${pending} cambios pendientes de enviar.` : 'Todo enviado.'}{' '}
            {lastSync && <span className="text-zinc-500">Última vez: {new Date(lastSync).toLocaleTimeString('es-ES')}</span>}
          </p>
          {lastError && <p className="text-red-600">Último error: {lastError}</p>}
          <Button variant="secondary" onClick={() => syncNow().then(() => toast('Sincronizado'))}>
            <RefreshCw size={16} /> Sincronizar ahora
          </Button>
        </div>
      </Section>

      <Section title="Cuenta">
        <div className="space-y-2 p-4">
          {ui.demo ? (
            <>
              <p className="text-sm text-zinc-500">Estás en el modo demo: al salir se borra la despensa de ejemplo.</p>
              <Button variant="secondary" onClick={ui.leave}>
                <LogOut size={16} /> Salir de la demo
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-zinc-500">{ui.email}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
                  <LogOut size={16} /> Cerrar sesión
                </Button>
                <Button variant="danger" onClick={leave}>
                  Salir del hogar
                </Button>
              </div>
            </>
          )}
        </div>
      </Section>
      <p className="text-center text-xs text-zinc-400">NuestraDespensa 1.0 · Datos de productos: Open Food Facts</p>
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="px-1 text-lg font-bold">{title}</h2>
      {subtitle && <p className="mb-1 px-1 text-sm text-zinc-500">{subtitle}</p>}
      <div className={`${cardCls} mt-2`}>{children}</div>
    </section>
  );
}

type Orderable = { id: string; name: string; sort_order: number };

function useReorder<T extends Orderable>(table: 'supermarkets' | 'families', items: T[]) {
  return (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= items.length) return;
    const reordered = [...items];
    [reordered[index], reordered[j]] = [reordered[j], reordered[index]];
    reordered.forEach((it, i) => {
      if (it.sort_order !== i + 1) db.update(table, it.id, { sort_order: i + 1 });
    });
  };
}

function SupermarketsEditor() {
  const hid = useStore((s) => s.hid)!;
  const raw = useStore((s) => s.data.supermarkets);
  const items = useMemo(() => [...raw].sort(bySort), [raw]);
  const move = useReorder('supermarkets', items);
  const [name, setName] = useState('');

  const add = () => {
    if (!name.trim()) return;
    db.insert('supermarkets', {
      id: uuid(),
      household_id: hid,
      name: name.trim(),
      color: '#0891b2',
      sort_order: items.length + 1,
    } satisfies Supermarket);
    setName('');
  };

  return (
    <Section title="Supermercados" subtitle="La lista se divide por supermercado en este orden.">
      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {items.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2 px-3 py-2">
            <input
              type="color"
              value={s.color}
              onChange={(e) => db.update('supermarkets', s.id, { color: e.target.value })}
              className="h-9 w-9 shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0"
              aria-label="Color"
            />
            <input
              className={`${inputCls} py-1.5`}
              defaultValue={s.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== s.name && db.update('supermarkets', s.id, { name: e.target.value.trim() })}
            />
            <IconButton onClick={() => move(i, -1)} aria-label="Subir" disabled={i === 0}>
              <ArrowUp size={17} />
            </IconButton>
            <IconButton onClick={() => move(i, 1)} aria-label="Bajar" disabled={i === items.length - 1}>
              <ArrowDown size={17} />
            </IconButton>
            <IconButton
              onClick={() => confirm(`¿Borrar ${s.name}? Los productos y tickets se quedan sin supermercado.`) && db.remove('supermarkets', { id: s.id })}
              aria-label="Borrar"
            >
              <Trash2 size={17} />
            </IconButton>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 border-t border-zinc-100 p-3 dark:border-zinc-800">
        <input className={inputCls} placeholder="Nuevo supermercado" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <Button onClick={add} aria-label="Añadir supermercado" className="px-3">
          <Plus size={20} />
        </Button>
      </div>
    </Section>
  );
}

function FamiliesEditor() {
  const hid = useStore((s) => s.hid)!;
  const raw = useStore((s) => s.data.families);
  const items = useMemo(() => [...raw].sort(bySort), [raw]);
  const move = useReorder('families', items);
  const [name, setName] = useState('');

  const add = () => {
    if (!name.trim()) return;
    db.insert('families', { id: uuid(), household_id: hid, name: name.trim(), sort_order: items.length + 1 } satisfies Family);
    setName('');
  };

  return (
    <Section title="Familias" subtitle="Agrupan la despensa y la lista. Ordénalas como los pasillos de tu súper.">
      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {items.map((f, i) => (
          <li key={f.id} className="flex items-center gap-2 px-3 py-2">
            <input
              className={`${inputCls} py-1.5`}
              defaultValue={f.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== f.name && db.update('families', f.id, { name: e.target.value.trim() })}
            />
            <IconButton onClick={() => move(i, -1)} aria-label="Subir" disabled={i === 0}>
              <ArrowUp size={17} />
            </IconButton>
            <IconButton onClick={() => move(i, 1)} aria-label="Bajar" disabled={i === items.length - 1}>
              <ArrowDown size={17} />
            </IconButton>
            <IconButton
              onClick={() => confirm(`¿Borrar la familia ${f.name}? Sus productos quedan sin familia.`) && db.remove('families', { id: f.id })}
              aria-label="Borrar"
            >
              <Trash2 size={17} />
            </IconButton>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 border-t border-zinc-100 p-3 dark:border-zinc-800">
        <input className={inputCls} placeholder="Nueva familia" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <Button onClick={add} aria-label="Añadir familia" className="px-3">
          <Plus size={20} />
        </Button>
      </div>
    </Section>
  );
}
