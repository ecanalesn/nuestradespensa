# NuestraDespensa

Despensa y lista de la compra compartidas en casa. Es una web app (PWA) que se instala en el móvil, en Android y en iPhone.

- **Despensa** por familias, con stock y stock mínimo. Al bajar del mínimo, el producto pasa solo a la lista.
- **Escáner de códigos de barras.** Al escanear un producto nuevo se rellenan la foto y los alérgenos con Open Food Facts.
- **Lista de la compra** dividida por supermercado y por familia, con barra de progreso del carro. Se puede escanear en la tienda para ir metiendo productos en el carro.
- **Hogar compartido** con un código: los cambios se ven al momento en los dos móviles.
- **Funciona sin conexión**: los cambios se envían al volver la red.
- **Tickets.** Se leen con tu Claude Pro (copiar y pegar), en el propio móvil o a mano. Al guardar, la despensa se repone y los productos que no existían se crean solos.
- **Historial de precios** de cada producto, **en qué supermercado te sale más barato** y **gasto por mes, súper y familia**.
- Avisos de alérgenos, productos ocasionales y modo claro u oscuro.

Tecnología: React, TypeScript, Vite, Tailwind y vite-plugin-pwa, con Supabase (login, base de datos y tiempo real). Se publica en Render como sitio estático. Todo funciona con los planes gratuitos.

---

## 1. Supabase (una vez)

1. Crea un proyecto nuevo en [supabase.com](https://supabase.com) y elige una región europea.
2. Abre **SQL Editor → New query**, pega el contenido de [supabase/schema.sql](supabase/schema.sql) y pulsa **Run**.
3. **Authentication → Sign In / Providers → Email**: deja activado Email y **desactiva «Confirm email»**. Así cada uno crea su cuenta con correo y contraseña y entra al momento, sin esperar ningún correo.
4. **Authentication → URL Configuration → Site URL**: pon `http://localhost:5173` mientras pruebas y la dirección de Render cuando la tengas (paso 3). Es a donde lleva el enlace de «He olvidado mi contraseña».
5. **Project Settings → API Keys**: copia la **Project URL** y la clave **publishable** (o la **anon** de «Legacy API keys»). Nunca la *secret* ni la *service_role*.

> Las plantillas de correo no hace falta tocarlas. Solo se usa un correo para recuperar la contraseña, y la plantilla de serie sirve.
>
> En el plan gratuito, Supabase pausa el proyecto si pasa una semana sin uso. Si ocurre, se reactiva desde su panel.

## 2. En tu ordenador

```bash
cp .env.example .env      # y rellena VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm install
npm run dev               # http://localhost:5173
```

La cámara solo funciona con HTTPS o en `localhost`. Para probar el escáner en el móvil, usa la versión publicada en Render.

## 3. Publicar en Render

1. Sube la carpeta a un repositorio de GitHub. El archivo `.env` no se sube: ya está en `.gitignore`.
2. En Render, crea un **New → Blueprint**, que usa [render.yaml](render.yaml), o un **New → Static Site** con estos datos:
   - Build command: `npm ci && npm run build`
   - Publish directory: `dist`
   - Variables de entorno: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`
   - En «Redirects/Rewrites», una regla `/*` → `/index.html` (Rewrite)
3. Cuando termine, abre la URL `https://….onrender.com` en el móvil.

Los sitios estáticos de Render son gratis y no se duermen.

## 4. Instalar en el móvil

- **Android (Chrome):** menú ⋮ → **Instalar aplicación**, o **Añadir a pantalla de inicio**.
- **iPhone (Safari):** botón Compartir → **Añadir a pantalla de inicio**.

La primera persona crea el hogar. La segunda entra con su correo y se une con el código que aparece en **Ajustes → Hogar**.

## 5. Tickets con Claude (sin pagar API)

Cada uno, en su cuenta de Claude:

1. Crea un **Proyecto** llamado «Tickets NuestraDespensa».
2. En **Instrucciones del proyecto**, pega el texto que aparece en la app, en **Tickets → Cómo preparar el Proyecto en Claude**. Hay un botón para copiarlo.
3. Después de comprar, abre el proyecto, adjunta la foto o el PDF del ticket y envíalo.
4. Copia la respuesta y pégala en **Tickets → Leer con Claude**. Revisa las líneas y guarda.

La app recuerda cómo aparece cada producto en los tickets (por ejemplo, «LECHE ENT. 1L» → Leche entera). Así, a partir del segundo ticket, casi todo se empareja solo.

---

## Estructura

```
supabase/schema.sql      tablas, seguridad por hogar (RLS), funciones y tiempo real
src/lib/store.ts         copia local + cola sin conexión + sincronización en tiempo real
src/lib/receipt.ts       lectura de tickets (JSON de Claude, PDF, OCR) y emparejado
src/lib/logic.ts         lista de la compra, precios y supermercado más barato
src/components/          pantallas
```
