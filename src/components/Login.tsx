import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Button, Field, inputCls } from './ui';

type Mode = 'login' | 'signup' | 'reset';

export function Login({ onDemo }: { onDemo: () => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const go = (m: Mode) => {
    setMode(m);
    setError('');
    setInfo('');
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    const mail = email.trim();
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: mail, password });
        if (error) throw error;
        if (!data.session) {
          setInfo(
            'Cuenta creada, pero Supabase pide confirmar el correo. Desactiva «Confirm email» en Supabase (Authentication → Sign In / Providers → Email) o pulsa el enlace que te ha llegado, y luego entra.',
          );
          setMode('login');
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: location.origin });
        if (error) throw error;
        setInfo('Te hemos enviado un enlace para cambiar la contraseña. Mira también en spam.');
      }
    } catch (err: any) {
      setError(traducir(err?.message ?? String(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10 text-zinc-900 dark:text-zinc-100">
      <img src="/icon.svg" alt="" className="mb-5 h-16 w-16" />
      <h1 className="mb-8 text-3xl font-extrabold tracking-tight">NuestraDespensa</h1>

      {mode !== 'reset' && (
        <div className="mb-5 flex rounded-xl bg-zinc-200/70 p-1 text-sm font-semibold dark:bg-zinc-800">
          {(
            [
              ['login', 'Entrar'],
              ['signup', 'Crear cuenta'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => go(k)}
              className={`flex-1 rounded-lg py-2 ${mode === k ? 'bg-white shadow-sm dark:bg-zinc-700' : 'text-zinc-500'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <Field label="Correo">
          <input
            className={inputCls}
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nombre@correo.com"
          />
        </Field>

        {mode !== 'reset' && (
          <Field label="Contraseña" hint={mode === 'signup' ? 'Mínimo 6 caracteres.' : undefined}>
            <div className="relative">
              <input
                className={`${inputCls} pr-12`}
                type={show ? 'text' : 'password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute top-1/2 right-2 -translate-y-1/2 p-2 text-zinc-500"
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </Field>
        )}

        <Button type="submit" className="w-full" disabled={busy || !email || (mode !== 'reset' && password.length < 6)}>
          {busy ? 'Un momento…' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Crear cuenta' : 'Enviarme el enlace'}
        </Button>
      </form>

      <div className="mt-3 text-center">
        {mode === 'reset' ? (
          <Button variant="ghost" onClick={() => go('login')}>
            Volver
          </Button>
        ) : (
          mode === 'login' && (
            <Button variant="ghost" onClick={() => go('reset')}>
              He olvidado mi contraseña
            </Button>
          )
        )}
      </div>

      {mode !== 'reset' && (
        <div className="mt-6 border-t border-zinc-200 pt-6 text-center dark:border-zinc-800">
          <Button variant="secondary" className="w-full" onClick={onDemo}>
            Probar sin cuenta
          </Button>
          <p className="mt-2 text-xs text-zinc-500">Una despensa de ejemplo. Los cambios no se guardan.</p>
        </div>
      )}

      {info && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">{info}</p>}
      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">{error}</p>}
    </div>
  );
}

/** Pantalla para poner una contraseña nueva al volver del enlace de recuperación */
export function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(traducir(error.message));
    else onDone();
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10 text-zinc-900 dark:text-zinc-100">
      <h1 className="mb-6 text-2xl font-extrabold">Nueva contraseña</h1>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Contraseña nueva" hint="Mínimo 6 caracteres.">
          <input
            className={inputCls}
            type="password"
            autoComplete="new-password"
            minLength={6}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
        </Field>
        <Button type="submit" className="w-full" disabled={busy || password.length < 6}>
          Guardar
        </Button>
      </form>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">{error}</p>}
    </div>
  );
}

function traducir(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.';
  if (m.includes('already registered') || m.includes('already exists')) return 'Ya existe una cuenta con ese correo. Entra con tu contraseña.';
  if (m.includes('email not confirmed'))
    return 'El correo no está confirmado. Desactiva «Confirm email» en Supabase o pulsa el enlace que te llegó.';
  if (m.includes('password') && (m.includes('short') || m.includes('at least'))) return 'La contraseña es demasiado corta.';
  if (m.includes('same') && m.includes('password')) return 'La contraseña nueva debe ser distinta de la anterior.';
  if (m.includes('rate limit') || m.includes('security purposes')) return 'Demasiados intentos seguidos. Espera un poco.';
  if (m.includes('fetch')) return 'Sin conexión. Revisa tu internet.';
  return msg;
}
