# 🥫 NuestraDespensa: Despensa y Lista de la Compra Compartida

![Render](https://img.shields.io/badge/Render-000000?logo=render&logoColor=white)
![React 19](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-5A0FC8?logo=pwa&logoColor=white)

🌐 **Ver la app:** desplegada en [Render](https://nuestradespensa.onrender.com).

## 📋 Descripción del Proyecto

**NuestraDespensa** es la app con la que llevamos en casa la despensa y la lista de la compra. Cuando se acaba un producto, se escanea su código de barras: el stock baja y, si queda por debajo del mínimo, el producto pasa solo a la lista. La despensa cuenta unidades, así que un pack de 6 leches suma 6 y vuelve a la lista cuando queda una. La lista se divide por supermercado y por familia, y al terminar la compra la despensa se repone. Con los tickets y los precios vistos en la tienda se guardan los precios, lo que permite ver cómo cambian, en qué supermercado sale más barato cada producto (por kilo, por litro o por unidad) y cuánto se gasta cada mes. En favoritos se apunta lo que conviene mirar en cada supermercado.

> [!NOTE]
> Es una web app instalable (PWA) que funciona en Android y en iPhone sin pasar por las tiendas de aplicaciones. No tiene servidor propio: los datos están en Supabase, protegidos por hogar con Row Level Security, y se sincronizan en tiempo real entre los móviles. Todo funciona con los planes gratuitos de Render y Supabase.

## ✨ Características Principales

- 📦 **Despensa por Familias:** stock y stock mínimo de cada producto, familias plegables y en el orden que quieras, y una sección de productos ocasionales sin control de stock.
- 🥛 **Stock en Unidades y Packs:** cada producto sabe cuántas unidades trae su envase. Un pack de 6 suma 6 al reponer y pasa a la lista cuando queda 1; lo que se compra suelto, al llegar a 0.
- 🚫 **No Reponer:** lo que se ha acabado y no se quiere volver a comprar se borra de la despensa o pasa a ocasionales, sin quedarse en la lista.
- 📷 **Escáner de Códigos de Barras:** con la cámara del móvil. Si el producto es nuevo, el nombre, la foto y los alérgenos se rellenan desde Open Food Facts.
- 🛒 **Lista Automática por Supermercado:** cada producto que baja de su mínimo entra solo en la lista, con los packs que hay que comprar («1 pack de 6»). Se agrupa por supermercado y por familia, con una barra de progreso del carro, y se puede escanear en la tienda para meter productos en el carro.
- 🏠 **Hogar Compartido:** varios móviles con la misma despensa y la misma lista, sincronizadas al momento.
- 📴 **Modo sin Conexión:** la app abre y funciona sin cobertura; los cambios se envían al recuperar la red.
- 🧾 **Lectura de Tickets:** pegando la lectura que hace un asistente de IA, leyendo la foto o el PDF en el propio móvil (OCR) o a mano. Se comprueba que las líneas sumen el total, la despensa se repone de golpe y los productos que no existían se crean desde el ticket.
- 🧠 **Emparejado Automático:** la app recuerda cómo aparece cada producto en los tickets («LECHE ENT. 1L» → Leche entera) para reconocerlo la próxima vez. Si una línea es de un favorito que aún no está en la despensa, el producto se crea con su nombre y queda enlazado.
- 📈 **Historial de Precios:** gráfica por producto y supermercado, con el último precio, el precio medio y el mínimo.
- 💶 **Supermercado más Barato:** para cada producto, y como forma de agrupar la lista de la compra.
- 📏 **Comparación por Kilo, Litro o Unidad:** de cada precio se saca el envase («3U», «X 6», «6 ud.») y el tamaño («lata 140 g», «4x110 g», «1,5 l»). Si se sabe el tamaño de todos, se compara por kilo o por litro; si no, por unidad. Así una lata y un pack de 3 se comparan bien. Lo que el ticket no dice se completa a mano.
- 🏷️ **Precios Vistos en la Tienda:** se puede anotar un precio sin comprar. Cuenta para comparar supermercados y para el «habríais ahorrado», pero no para el gasto.
- ⭐ **Favoritos por Supermercado:** lo que os gusta mirar en cada súper aunque no falte en casa, por orden alfabético, con notas, el último precio y dónde sale más barato. Pasan a la lista con un toque.
- 📊 **Gasto de la Casa:** por mes, por supermercado y por familia, con comparación con el mes anterior. Cada línea de ticket guarda su familia, así que lo que no es de la despensa (una bolsa, un regalo) también se clasifica y lo de un producto borrado sigue contando donde estaba. Los descuentos se muestran aparte.
- ⚠️ **Avisos de Alérgenos:** los 14 alérgenos de la UE; se marcan los productos que contienen los que evitáis.
- 🌗 **Modo Claro y Oscuro:** automático según el sistema o elegido a mano.
- 📱 **Diseño Mobile-First:** pensado para usarlo con una mano en el súper.

## 🛠️ Tecnologías Utilizadas

- **Frontend:** React 19 y TypeScript, con Vite
- **Estilos:** Tailwind CSS 4 e iconos de Lucide
- **Backend:** Supabase (PostgreSQL, Auth con correo y contraseña, Realtime y Row Level Security)
- **PWA y modo sin conexión:** vite-plugin-pwa (Workbox), con copia local en IndexedDB (idb-keyval) y cola de cambios pendientes
- **Escáner:** API BarcodeDetector del navegador y ZXing cuando no está disponible (iPhone)
- **Lectura de tickets:** Tesseract.js (OCR en el móvil) y pdf.js (texto de los PDF)
- **Gráficas:** Recharts
- **Datos de productos:** API de Open Food Facts
- **Despliegue:** Render (sitio estático)
- **Control de versiones:** Git

## 📦 Requisitos Previos

- Node.js (LTS) y npm
- Git
- Un proyecto de Supabase (plan gratuito)

## 📁 Estructura del Proyecto

```
nuestradespensa/
├── public/
│   ├── icon.svg                 # Logotipo, origen de todos los iconos
│   └── *.png, favicon.ico       # Iconos de la PWA (npm run icons)
├── supabase/
│   └── schema.sql               # Tablas, seguridad por hogar, funciones y tiempo real
├── src/
│   ├── components/
│   │   ├── Main.tsx             # Cabecera, navegación inferior, escáner y formularios
│   │   ├── Pantry.tsx           # Despensa por familias
│   │   ├── ShoppingList.tsx     # Lista por supermercado y terminar compra
│   │   ├── Favorites.tsx        # Favoritos por supermercado
│   │   ├── PriceNoteSheet.tsx   # Anotar un precio visto en la tienda
│   │   ├── Tickets.tsx          # Importar tickets e historial
│   │   ├── TicketReview.tsx     # Revisión del ticket antes de guardar
│   │   ├── Stats.tsx            # Gasto, historial de precios y supermercado más barato
│   │   ├── Settings.tsx         # Hogar, supermercados, familias, alérgenos y tema
│   │   ├── Scanner.tsx          # Lector de códigos de barras
│   │   ├── ProductForm.tsx      # Alta y edición de productos
│   │   ├── Login.tsx            # Entrada con correo y contraseña
│   │   └── ui.tsx               # Botones, hojas, avisos y otros componentes comunes
│   ├── lib/
│   │   ├── store.ts             # Copia local, cola sin conexión y sincronización en tiempo real
│   │   ├── receipt.ts           # Lectura de tickets y emparejado con productos
│   │   ├── logic.ts             # Lista de la compra, envases y tamaños, precios y supermercado más barato
│   │   ├── openfoodfacts.ts     # Búsqueda por código de barras
│   │   └── supabase.ts          # Cliente de Supabase
│   └── App.tsx                  # Sesión, elección de hogar y app principal
├── render.yaml                  # Configuración del sitio estático en Render
├── vite.config.ts               # Vite, Tailwind y PWA (manifest y caché)
└── .env.example                 # Variables de entorno necesarias
```

## 🗄️ Datos

Todo se guarda en Supabase, en tablas que cuelgan de un **hogar**: supermercados, familias, productos, tickets, líneas de ticket, alias de producto, favoritos y precios vistos en la tienda. El stock de los productos se guarda en unidades, junto con las unidades por envase y el tamaño de cada unidad («140 g»). Cada línea de ticket guarda también su familia para el gasto. Cada tabla tiene **Row Level Security**, de modo que solo los miembros de un hogar pueden ver y cambiar sus datos. Crear un hogar, unirse con su código y sumar o restar stock se hacen con funciones de PostgreSQL. El stock se suma sobre el valor guardado, así que dos móviles que cambian el mismo producto a la vez no se pisan.

## 🔄 Sincronización y Modo sin Conexión

- **Copia local:** al abrir la app se cargan los datos guardados en el móvil (IndexedDB), así que se ve todo al instante, con o sin conexión.
- **Cambios al momento:** cada cambio se aplica primero en el móvil y se guarda en una cola. La cola se envía a Supabase en orden cuando hay red y se conserva si se cierra la app.
- **Tiempo real:** Supabase Realtime avisa de los cambios hechos en el otro móvil y se aplican sin recargar.
- **Puesta al día:** al recuperar la conexión o volver a la app, primero se envían los cambios pendientes y después se descarga el estado completo del hogar.

## 🚀 Instalación y Ejecución

**1. Clonar el repositorio**

```bash
git clone https://github.com/ecanalesn/nuestradespensa.git
cd nuestradespensa
```

**2. Preparar Supabase**

1. Crear un proyecto en una región europea.
2. En **SQL Editor**, ejecutar `supabase/schema.sql`. Se puede volver a ejecutar cuando cambie: añade las tablas y columnas nuevas sin borrar datos.
3. En **Authentication → Sign In / Providers → Email**, desactivar **Confirm email**.
4. En **Authentication → URL Configuration**, poner como **Site URL** la dirección de la app (`http://localhost:5173` en local).

**3. Variables de entorno**

```bash
cp .env.example .env
```

Rellenar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` con la URL del proyecto y su clave *publishable* (Project Settings → API Keys).

**4. Instalar dependencias**

```bash
npm install
```

**5. Ejecutar en modo desarrollo**

```bash
npm run dev
```

App disponible en http://localhost:5173. La cámara solo funciona con HTTPS o en `localhost`.

**6. Generar la build de producción**

```bash
npm run build      # genera dist/ con la app y el service worker
npm run typecheck  # comprobación de tipos con TypeScript
npm run icons      # regenera los iconos de la PWA a partir de public/icon.svg
```

## 🌐 Despliegue en Render

Render publica la app como **sitio estático**: ejecuta `npm ci && npm run build` y sirve la carpeta `dist`. Las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` se configuran en Render y se incorporan a la app al construirla, así que si cambian hay que volver a desplegar. Una regla de reescritura `/*` → `/index.html` hace que la app abra desde cualquier dirección. Cada cambio en la rama `main` se publica solo.

Para instalarla en el móvil: en Android, **Chrome → ⋮ → Instalar aplicación**; en iPhone, **Safari → Compartir → Añadir a pantalla de inicio**.

---

**Desarrollado por:** Estefanía Canales  **Fecha:** 26/11/2026
