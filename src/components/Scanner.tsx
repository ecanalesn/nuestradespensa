import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Keyboard, X } from 'lucide-react';
import { Button, inputCls } from './ui';

/**
 * Lector de códigos de barras con la cámara trasera.
 * Usa el lector nativo del navegador (Android/Chrome) y, si no existe (iPhone), ZXing.
 */
export function Scanner({ title, onCode, onClose }: { title: string; onCode: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [error, setError] = useState('');
  const [manual, setManual] = useState(false);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let controls: { stop: () => void } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      clearTimeout(timer);
      controls?.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
    const done = (code: string) => {
      if (stopped) return;
      stopped = true;
      navigator.vibrate?.(60);
      cleanup();
      onCodeRef.current(code);
    };

    (async () => {
      try {
        const video = videoRef.current!;
        const BD = (window as any).BarcodeDetector;
        let formats: string[] = [];
        if (BD?.getSupportedFormats) formats = await BD.getSupportedFormats();
        const wanted = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'].filter((f) => formats.includes(f));

        if (BD && wanted.length) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
          if (stopped) return cleanup();
          video.srcObject = stream;
          await video.play();
          const detector = new BD({ formats: wanted });
          const tick = async () => {
            if (stopped) return;
            try {
              const found = await detector.detect(video);
              if (found.length) return done(found[0].rawValue);
            } catch {}
            timer = setTimeout(tick, 120);
          };
          void tick();
          return;
        }

        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const reader = new BrowserMultiFormatReader();
        const c = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } }, audio: false },
          video,
          (result) => {
            if (result) done(result.getText());
          },
        );
        if (stopped) c.stop();
        else controls = c;
      } catch (e: any) {
        if (stopped) return;
        const name = e?.name ?? '';
        setError(
          name === 'NotAllowedError'
            ? 'No hay permiso para usar la cámara. Actívalo en los ajustes del navegador.'
            : name === 'NotFoundError'
              ? 'No se encuentra ninguna cámara.'
              : 'No se puede abrir la cámara. Puedes escribir el código a mano.',
        );
        setManual(true);
      }
    })();

    return () => {
      stopped = true;
      cleanup();
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <button onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15">
          <X size={22} />
        </button>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-40 w-[78%] max-w-sm rounded-3xl border-4 border-white/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
        </div>
        <p className="absolute inset-x-0 bottom-6 text-center text-sm text-white/85">Centra el código de barras en el recuadro</p>
      </div>
      <div className="space-y-3 bg-zinc-950 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {error && <p className="text-sm text-amber-300">{error}</p>}
        {manual ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (typed.trim()) onCode(typed.trim());
            }}
          >
            <input
              className={`${inputCls} flex-1`}
              inputMode="numeric"
              placeholder="Código de barras"
              value={typed}
              onChange={(e) => setTyped(e.target.value.replace(/\s/g, ''))}
              autoFocus
            />
            <Button type="submit">Buscar</Button>
          </form>
        ) : (
          <button onClick={() => setManual(true)} className="flex w-full items-center justify-center gap-2 py-2 text-sm text-white/80">
            <Keyboard size={18} /> Escribir el código a mano
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
