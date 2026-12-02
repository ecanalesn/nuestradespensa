# 🥫 NuestraDespensa

![React 19](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-5A0FC8?logo=pwa&logoColor=white)
![Render](https://img.shields.io/badge/Render-000000?logo=render&logoColor=white)

**App web instalable para llevar la despensa, la lista de la compra y el gasto de una casa, compartida entre varios móviles y usable sin conexión.**

🌐 **Demo:** [nuestradespensa.onrender.com](https://nuestradespensa.onrender.com) · pulsa **«Probar sin cuenta»** para ver una despensa de ejemplo sin registrarte (los cambios no se guardan).

---

## 📋 Sobre el Proyecto

En casa necesitábamos saber qué quedaba en la despensa, qué faltaba comprar y en qué supermercado salía más barato cada cosa. **NuestraDespensa** es la app que construí para resolverlo y con la que llevamos la despensa y la compra de casa.

- **La despensa se lleva sola:** cuando algo se acaba, se escanea su código de barras. El stock baja y, si queda por debajo del mínimo, el producto entra en la lista de la compra.
- **La lista está pensada para el súper:** se separa por supermercado y por familia, se marca lo que va al carro y, al terminar, la despensa se repone.
- **Los tickets se aprovechan:** al importar un ticket se repone la despensa y se guardan los precios. Con ellos la app compara supermercados por kilo, por litro o por unidad, y calcula cuánto se podría haber ahorrado.
- **Todo es compartido y en tiempo real:** dos móviles ven la misma despensa y la misma lista al instante, también sin cobertura.

Es una **PWA** que funciona en Android y en iPhone sin pasar por las tiendas de aplicaciones. No tiene servidor propio: el backend es Supabase (PostgreSQL con Row Level Security) y el despliegue cabe en los planes gratuitos de Render y Supabase.

## ✨ Funcionalidades

**Despensa**
- 📦 Productos por familias, con stock y stock mínimo. Las familias se pliegan y se ordenan a mano.
- 🥛 Stock en unidades con envases: un pack de 6 suma 6 al reponer y vuelve a la lista cuando queda 1. Lo suelto, al llegar a 0.
- 📷 Escáner de códigos de barras con la cámara. Si el producto es nuevo, nombre, foto y alérgenos se rellenan desde Open Food Facts.
- ⚠️ Los 14 alérgenos de la UE, con aviso en los productos que contienen los que evita la casa.

**Lista de la compra**
- 🛒 Se rellena sola con lo que está por debajo del mínimo e indica cuántos packs comprar.
- 🏪 Se agrupa por supermercado y por familia, o por el supermercado donde cada producto sale más barato.
- ✅ Barra de progreso del carro y botón para terminar la compra y reponer la despensa.
- ⭐ Favoritos por supermercado: lo que conviene mirar en cada tienda, con notas, último precio y paso a la lista con un toque.

**Tickets y precios**
- 🧾 Tres formas de importar un ticket: la lectura en JSON que hace un asistente de IA, OCR de la foto en el propio móvil o el texto de un PDF.
- 🧠 Emparejado automático de cada línea con su producto, que aprende cómo aparece cada uno en los tickets.
- 📏 Comparación justa de precios: detecta el envase («3U», «X 6») y el tamaño («lata 140 g», «4x110 g», «1,5 l») y compara por kilo, litro o unidad.
- 🏷️ Precios vistos en la tienda sin comprar, que cuentan para comparar pero no para el gasto.
- 📈 Historial de precios por producto y supermercado, con último, medio y mínimo.

**Gasto**
- 📊 Gasto por ciclo de compra (por ejemplo, del 26 al 25), por supermercado y por familia, comparado con el ciclo anterior.
- 💶 Cuánto se habría ahorrado comprando cada producto en su supermercado más barato.

**Hogar y uso**
- 🏠 Hogares compartidos con código de invitación.
- 📴 Funciona sin conexión y sincroniza al recuperar la red.
- 🌗 Modo claro y oscuro, diseño mobile-first para usarlo con una mano en el súper.

## 🧩 Retos Técnicos

**1. Offline-first con sincronización en tiempo real**
Todos los datos del hogar viven también en el móvil (IndexedDB). Cada cambio se aplica al momento en la copia local y se encola en una *outbox* persistente. La cola se envía a Supabase en orden cuando hay red. Supabase Realtime trae los cambios del otro móvil sin recargar. Al reconectar, primero se vacía la cola, después se descarga el estado completo y se vuelven a aplicar encima los cambios que aún no han llegado al servidor. Así la interfaz nunca espera a la red ni pierde cambios.

**2. Stock sin conflictos entre móviles**
Si dos personas cambian el mismo producto a la vez, sobrescribir el valor perdería uno de los cambios. El stock se modifica con una función de PostgreSQL (`adjust_stock`) que suma o resta sobre el valor guardado, de forma atómica, en lugar de enviar el número final.

**3. Seguridad multi-hogar sin backend propio**
Cada tabla tiene **Row Level Security**: solo los miembros de un hogar ven y cambian sus datos. La comprobación está en una función `security definer`. Crear un hogar o unirse con un código se hace con funciones SQL que solo puede ejecutar un usuario autenticado.

**4. De un ticket a datos útiles**
Los tickets llegan en tres formatos (JSON de un asistente de IA, OCR con Tesseract.js y texto de PDF con pdf.js) y acaban en el mismo borrador revisable. Se comprueba que las líneas cuadren con el total. Cada línea se empareja con un producto por alias aprendidos o, si no, por parecido de palabras, tolerante a las abreviaturas de los tickets («TOM.TIPO RAF»).

**5. Comparar precios de forma justa**
Una lata de 140 g y un pack de 3 no se pueden comparar por precio. Con expresiones regulares se extraen del texto del ticket las unidades del envase y el tamaño de cada unidad, con unidades y decimales españoles («1,5 l», «33cl», «4x110 g»), evitando falsos positivos como «22 g de proteína». Si se conoce el tamaño de todos los precios de un producto, se compara por kilo o por litro; si no, por unidad. Los precios con más de 90 días de diferencia no se comparan.

**6. Un esquema que evoluciona sin romper nada**
`schema.sql` se puede volver a ejecutar en una base de datos con datos: todo usa `if not exists` y las políticas se recrean. El cliente tolera que falte una tabla nueva, así que la app sigue funcionando mientras se actualiza la base de datos.

## 🏗️ Arquitectura

```mermaid
flowchart LR
  subgraph Móvil["Móvil (PWA)"]
    UI["React + Tailwind"] --> Store["Almacén local<br/>(estado + outbox)"]
    Store <--> IDB[("IndexedDB")]
    SW["Service worker<br/>(Workbox)"]
  end
  Store -- "cola de cambios" --> API["Supabase<br/>REST + RPC"]
  API --> PG[("PostgreSQL<br/>con RLS")]
  PG -- "Realtime" --> Store
  UI -. "códigos de barras" .-> OFF["Open Food Facts"]
```

## 🛠️ Tecnologías

| Área | Herramientas |
|---|---|
| Frontend | React 19, TypeScript (modo estricto), Vite |
| Estilos | Tailwind CSS 4, iconos de Lucide |
| Backend | Supabase: PostgreSQL, Auth, Realtime, Row Level Security y funciones SQL |
| Offline y PWA | vite-plugin-pwa (Workbox), IndexedDB con idb-keyval y cola de cambios pendientes |
| Escáner | API BarcodeDetector y ZXing como alternativa (iPhone) |
| Tickets | Tesseract.js (OCR en el móvil) y pdf.js |
| Gráficas | Recharts |
| Datos externos | API de Open Food Facts |
| Despliegue | Render (sitio estático con despliegue continuo desde `main`) |

## 📁 Estructura del Proyecto

```
nuestradespensa/
├── public/                      # Logotipo (icon.svg) e iconos de la PWA
├── supabase/
│   └── schema.sql               # Tablas, seguridad por hogar, funciones y tiempo real
├── src/
│   ├── components/
│   │   ├── Main.tsx             # Cabecera, navegación, escáner y formularios
│   │   ├── Pantry.tsx           # Despensa por familias
│   │   ├── ShoppingList.tsx     # Lista por supermercado y terminar compra
│   │   ├── Favorites.tsx        # Favoritos por supermercado
│   │   ├── Tickets.tsx          # Importar tickets e historial
│   │   ├── TicketReview.tsx     # Revisión del ticket antes de guardar
│   │   ├── Stats.tsx            # Gasto, historial de precios y ahorro
│   │   ├── PriceNoteSheet.tsx   # Precios vistos en la tienda
│   │   ├── ProductForm.tsx      # Alta y edición de productos
│   │   ├── Settings.tsx         # Hogar, supermercados, familias, alérgenos y tema
│   │   └── ui.tsx               # Componentes comunes
│   ├── lib/
│   │   ├── store.ts             # Copia local, outbox y sincronización en tiempo real
│   │   ├── logic.ts             # Lista, envases y tamaños, precios y ahorro
│   │   ├── receipt.ts           # Lectura de tickets y emparejado con productos
│   │   ├── openfoodfacts.ts     # Búsqueda por código de barras
│   │   └── supabase.ts          # Cliente de Supabase
│   └── App.tsx                  # Sesión, elección de hogar y app principal
├── pwa-assets.config.ts         # Generación de iconos (npm run icons)
├── render.yaml                  # Sitio estático en Render
└── vite.config.ts               # Vite, Tailwind y PWA
```

## 🚀 Instalación

**Requisitos:** Node.js (LTS), npm y un proyecto de Supabase (plan gratuito).

```bash
git clone https://github.com/ecanalesn/nuestradespensa.git
cd nuestradespensa
npm install
cp .env.example .env
```

1. En Supabase, abrir **SQL Editor** y ejecutar `supabase/schema.sql`. Se puede volver a ejecutar cuando cambie: añade lo nuevo sin borrar datos.
2. En **Authentication → Sign In / Providers → Email**, desactivar **Confirm email**.
3. En **Authentication → URL Configuration**, poner como **Site URL** la dirección de la app (`http://localhost:5173` en local).
4. Rellenar en `.env` `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (Project Settings → API Keys).

```bash
npm run dev        # http://localhost:5173 (la cámara necesita HTTPS o localhost)
npm run build      # build de producción con service worker
npm run typecheck  # comprobación de tipos
npm run icons      # regenera los iconos de la PWA desde public/icon.svg
```

## 🌐 Despliegue

Render publica la app como **sitio estático**: ejecuta `npm ci && npm run build` y sirve `dist`. Cada cambio en `main` se publica solo. Las variables de Supabase se configuran en Render y se incorporan al construir. Una regla de reescritura `/*` → `/index.html` permite abrir la app desde cualquier ruta.

Para instalarla en el móvil: en Android, **Chrome → ⋮ → Instalar aplicación**; en iPhone, **Safari → Compartir → Añadir a pantalla de inicio**.

---

**Desarrollado por:** Estefanía Canales  **Fecha:** 26/11/2026
