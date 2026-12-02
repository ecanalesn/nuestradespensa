import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isConfigured, supabase } from './lib/supabase';
import { Login, NewPassword } from './components/Login';
import { HouseholdSetup } from './components/HouseholdSetup';
import { Main } from './components/Main';
import { Toaster } from './components/ui';
import { DEMO_HID, isDemoActive, setDemoActive } from './lib/demo';

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);
  const [demo, setDemo] = useState(isDemoActive);

  const toggleDemo = (on: boolean) => {
    setDemoActive(on);
    sessionStorage.removeItem('tab');
    setDemo(on);
  };

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (demo)
    return (
      <>
        <Main hid={DEMO_HID} session={null} onLeave={() => toggleDemo(false)} />
        <Toaster />
      </>
    );
  if (!isConfigured) return <NotConfigured />;
  return (
    <>
      {session === undefined ? (
        <Splash />
      ) : session && recovery ? (
        <NewPassword onDone={() => setRecovery(false)} />
      ) : session ? (
        <Authed session={session} />
      ) : (
        <Login onDemo={() => toggleDemo(true)} />
      )}
      <Toaster />
    </>
  );
}

function Authed({ session }: { session: Session }) {
  const uid = session.user.id;
  const cacheKey = 'hid:' + uid;
  const [hid, setHid] = useState<string | null | undefined>(() => {
    try {
      return localStorage.getItem(cacheKey) ?? undefined;
    } catch {
      return undefined;
    }
  });

  useEffect(() => {
    if (!navigator.onLine) return;
    supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', uid)
      .limit(1)
      .then(({ data, error }) => {
        if (error) return;
        const found = data?.[0]?.household_id ?? null;
        setHid(found);
        try {
          if (found) localStorage.setItem(cacheKey, found);
          else localStorage.removeItem(cacheKey);
        } catch {}
      });
  }, [uid, cacheKey]);

  const choose = (id: string | null) => {
    setHid(id);
    try {
      if (id) localStorage.setItem(cacheKey, id);
      else localStorage.removeItem(cacheKey);
    } catch {}
  };

  if (hid === undefined) return <Splash text={navigator.onLine ? undefined : 'Necesitas conexión la primera vez.'} />;
  if (hid === null) return <HouseholdSetup onDone={choose} email={session.user.email ?? ''} />;
  return <Main hid={hid} session={session} onLeave={() => choose(null)} />;
}

function Splash({ text }: { text?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 text-zinc-500">
      <img src="/icon.svg" alt="" className="h-16 w-16 animate-pulse" />
      {text && <p className="text-sm">{text}</p>}
    </div>
  );
}

function NotConfigured() {
  return (
    <div className="mx-auto max-w-md p-6 text-zinc-800 dark:text-zinc-200">
      <h1 className="mb-2 text-xl font-bold">Falta configurar Supabase</h1>
      <p className="text-sm leading-relaxed">
        Crea un archivo <code>.env</code> (en local) o añade las variables de entorno en Render con{' '}
        <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code>. Tienes un ejemplo en{' '}
        <code>.env.example</code> y los pasos en el README.
      </p>
    </div>
  );
}
