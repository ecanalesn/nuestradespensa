import { useState } from 'react';
import { Home, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Button, Field, cardCls, inputCls } from './ui';

export function HouseholdSetup({ onDone, email }: { onDone: (hid: string) => void; email: string }) {
  const [name, setName] = useState(email.split('@')[0] ?? '');
  const [house, setHouse] = useState('Nuestra despensa');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create() {
    setBusy(true);
    setError('');
    const { data, error } = await supabase.rpc('create_household', { p_name: house, p_display_name: name.trim() });
    setBusy(false);
    if (error) setError(error.message);
    else onDone(data as string);
  }

  async function join() {
    setBusy(true);
    setError('');
    const { data, error } = await supabase.rpc('join_household', { p_code: code, p_display_name: name.trim() });
    setBusy(false);
    if (error) setError(error.message.includes('código') ? error.message : 'No se ha podido entrar: ' + error.message);
    else onDone(data as string);
  }

  return (
    <div className="mx-auto max-w-md space-y-5 px-5 py-10 text-zinc-900 dark:text-zinc-100">
      <div>
        <h1 className="text-2xl font-extrabold">Te damos la bienvenida</h1>
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
          Crea tu hogar o únete al de tu pareja con su código. Compartiréis la despensa y la lista en tiempo real.
        </p>
      </div>

      <Field label="¿Cómo te llamas?">
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>

      <section className={`${cardCls} space-y-3 p-4`}>
        <h2 className="flex items-center gap-2 font-bold">
          <Home size={18} /> Crear un hogar nuevo
        </h2>
        <Field label="Nombre del hogar">
          <input className={inputCls} value={house} onChange={(e) => setHouse(e.target.value)} />
        </Field>
        <Button className="w-full" onClick={create} disabled={busy}>
          Crear hogar
        </Button>
      </section>

      <section className={`${cardCls} space-y-3 p-4`}>
        <h2 className="flex items-center gap-2 font-bold">
          <Users size={18} /> Unirme con un código
        </h2>
        <Field label="Código del hogar" hint="Lo encontrará la otra persona en Ajustes → Hogar.">
          <input
            className={`${inputCls} text-center text-xl uppercase tracking-[0.3em]`}
            value={code}
            maxLength={6}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          />
        </Field>
        <Button variant="secondary" className="w-full" onClick={join} disabled={busy || code.length < 6}>
          Unirme
        </Button>
      </section>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">{error}</p>}
      <button className="w-full text-center text-sm text-zinc-500 underline" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
        Cerrar sesión
      </button>
    </div>
  );
}
