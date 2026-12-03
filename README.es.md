**[English](README.md) · [Español](README.es.md)**

---

# Finance Tracker

Finance Tracker es una app web de finanzas personales. Registras ingresos y gastos, los agrupas en categorías con un presupuesto mensual opcional, y el dashboard muestra a dónde se fue el dinero: el balance del mes comparado con el mes anterior, el gasto por categoría, los ingresos por fuente y la tendencia de ingresos vs gastos. Es una aplicación full-stack en Next.js: las páginas se renderizan en el servidor directo desde PostgreSQL, toda escritura pasa por una Server Action y cada consulta se filtra por el usuario de la sesión. Un demo de un clic con seis meses de data de ejemplo permite probarla sin registrarse.

**[Demo en vivo](https://finance-tracker-v2-seven.vercel.app/login)** · [Reportar bug](https://github.com/sebpost2/finance-tracker_v2/issues)

> Haz clic en **"Try demo"** en la pantalla de login. No necesitas cuenta.

## Features

- **Dashboard.** Ahorro neto histórico, más el balance, los ingresos y los gastos del mes seleccionado con el cambio frente al mes anterior y la tasa de ahorro. Gastos por categoría e ingresos por fuente, cada uno con vista de barras o de torta. Tendencia de ingresos vs gastos de la última semana, mes, seis meses, año o todo el historial.
- **Presupuestos.** Cada categoría puede tener un presupuesto mensual. La página de categorías muestra una barra de progreso por presupuesto, y el dashboard muestra una alerta cuando una categoría llega al 80% de su presupuesto o lo supera.
- **Transacciones.** Crear, editar y eliminar. Búsqueda por descripción o nombre de categoría, filtro por ingreso o gasto, navegación entre meses y export del mes seleccionado a CSV. El borrado usa `useOptimistic` de React 19, así que la fila desaparece antes de que responda el servidor.
- **Categorías.** Nombre, color y emoji elegidos de paletas predefinidas, y presupuesto opcional, con vistas separadas de Gastos e Ingresos. Una cuenta nueva empieza con seis categorías por defecto.
- **Resumen anual.** Ingresos, gastos, balance y tasa de ahorro de cada mes de un año, con totales.
- **Modo demo.** Cada clic en "Try demo" crea un usuario demo aparte, con diez categorías y transacciones del mes actual y de los cinco anteriores, así que ningún visitante ve la data de otro.
- **Cuentas.** Registro, login, cambio de nombre y de contraseña. El login, el registro y el cambio de contraseña están limitados a 5 intentos cada 15 minutos.
- **UI en inglés y español, tema dark y light.** Los dos se guardan en una cookie y se aplican en el render del servidor. La app abre en inglés y en dark mode por default.
- **Layout mobile.** Por debajo del breakpoint `md`, la navegación superior se reemplaza por una barra de tabs inferior.

## Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router), React 19 |
| Lenguaje | TypeScript |
| Estilos | Tailwind CSS v4 |
| Base de datos | PostgreSQL (Supabase) |
| ORM | Prisma v7 con el driver adapter de `pg` |
| Auth | JWT custom (jose) en una cookie HttpOnly, contraseñas hasheadas con bcryptjs |
| Validación | Zod v4 |
| Gráficos | Recharts |
| Testing | Vitest (unit) + Playwright (E2E) |
| CI / Deploy | GitHub Actions, Vercel (con un job de Vercel Cron) |

## Arquitectura

```
Navegador
   │  request de página
   ▼
proxy.ts             lee la cookie de sesión; redirige a /login si no hay sesión
   ▼
Server Components    verifySession() → queries de Prisma filtradas por userId → HTML
   ▼
Client Components    formularios, gráficos, filtros (los filtros solo cambian la URL)
   │  submit de formulario
   ▼
Server Actions       verifySession() → schema de Zod → escritura con Prisma → revalidatePath()
```

- **Lecturas.** Las páginas bajo `app/dashboard` son Server Components async que consultan Prisma directamente y corren sus queries en paralelo con `Promise.all`.
- **Escrituras.** Todas las escrituras a la base de datos son Server Actions en `app/actions`. Los únicos route handlers son dos endpoints GET: `/api/export` (descarga del CSV) y `/api/keepalive` (ping del cron).
- **Validación y errores.** El input de los formularios de auth, transacciones, categorías y settings se parsea con schemas de Zod (`lib/schemas.ts`) antes de cualquier query. Las actions de auth y settings devuelven `{ error }`, que el formulario muestra inline; las de transacciones y categorías lanzan un error si el input es inválido.
- **Sesiones.** `lib/session.ts` firma un JWT (HS256, 7 días) y lo guarda en una cookie HttpOnly, SameSite=Lax, con Secure en producción. No hay tabla de sesiones, así que una sesión no se puede revocar desde el servidor: el logout borra la cookie, y cambiar la contraseña no invalida los tokens ya emitidos.
- **Helpers de sesión.** `lib/dal.ts` expone `verifySession()` y `getUser()`, envueltos en `cache()` de React para que las llamadas repetidas en un mismo render hagan el trabajo una sola vez. `lib/session.ts`, `lib/dal.ts` y `lib/i18n-server.ts` importan `server-only`.
- **Tema e idioma.** El layout raíz lee las cookies `theme` y `lang` y renderiza la clase `dark` y el atributo `lang` en el HTML, así que la primera respuesta ya trae el tema y el idioma correctos.
- **Headers de seguridad.** `next.config.ts` define X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy y Strict-Transport-Security en todas las rutas.
- **Job programado.** `vercel.json` llama a `/api/keepalive` una vez al día a las 06:00 UTC; el handler corre `SELECT NOW()` contra la base de datos.

## Decisiones de diseño

**La autorización está junto a la data, no solo en el proxy.** `proxy.ts` redirige fuera de `/dashboard` los requests sin sesión válida, pero su matcher excluye `/api`, y un redirect no es una regla de acceso. Por eso cada página y cada Server Action que toca data del usuario llama a `verifySession()` y pone el `userId` devuelto en el `where` de Prisma. Los updates y deletes usan `where: { id, userId }`, así que un id de otro usuario no coincide con ninguna fila, y una transacción solo se puede asociar a una categoría del mismo usuario (`assertOwnsCategory`). La ruta del CSV verifica la sesión por su cuenta y responde 401 si no hay una.

**La URL guarda el estado de la vista.** El mes, el texto de búsqueda, el filtro de tipo, el período de la tendencia y la vista de categorías son parámetros del query string, por ejemplo `?month=2026-03&q=rent&type=expense`. Los client components solo actualizan la URL; el Server Component lee `searchParams` y corre la query filtrada. Una vista filtrada se puede recargar o compartir por link, y no hay fetching de data en el cliente que mantener sincronizado. Un `?month=` mal formado cae al mes actual.

**Las fechas de las transacciones son días calendario guardados en UTC.** El campo de fecha envía `YYYY-MM-DD`, y `z.coerce.date()` lo convierte en medianoche UTC. Todo lo que lee la fecha de una transacción la lee en UTC: rangos de mes, fechas de las listas, el formulario de edición, el gráfico de tendencia, el resumen anual y el seed del demo. Una transacción con fecha del día 1 se queda en ese mes y muestra la fecha que se ingresó, sin importar la zona horaria del servidor o del navegador.

## Correr localmente

### Requisitos

- Node.js 20 (la versión que usa el CI)
- Una base de datos PostgreSQL que acepte conexiones SSL. El proyecto está configurado para [Supabase](https://supabase.com); `lib/prisma.ts` siempre activa SSL en la conexión.

### Setup

```bash
git clone https://github.com/sebpost2/finance-tracker_v2.git
cd finance-tracker_v2
npm install
```

Crea un archivo `.env` en la raíz del proyecto. Usa `.env`, no `.env.local`: el CLI de Prisma lee su config a través de `dotenv`, que solo carga `.env`, y Next.js también lee `.env`.

```env
DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-1-[region].pooler.supabase.com:5432/postgres"
SESSION_SECRET="tu-string-aleatorio-minimo-32-caracteres"
```

Crea las tablas y levanta el servidor de desarrollo:

```bash
npx prisma db push
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

Para un build de producción: `npm run build` y luego `npm start`.

### Variables de entorno

| Variable | Requerida | Descripción |
|---|---|---|
| `DATABASE_URL` | Sí | Connection string de PostgreSQL, usado por la app y por el CLI de Prisma. En Supabase, usa el string del Session Pooler (puerto 5432). |
| `SESSION_SECRET` | Sí | Secreto para firmar el JWT de sesión. Usa un string aleatorio de al menos 32 caracteres. |
| `CRON_SECRET` | No | Si está definida, `/api/keepalive` exige el header `Authorization: Bearer <valor>`. Si no, el endpoint queda abierto. |
| `BASE_URL` | No | Destino de los tests de Playwright. Por default `http://localhost:3000`. |

Generar un secreto: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

## Testing

```bash
npm test -- --run     # Vitest, una sola corrida (`npm test` solo se queda en watch mode)
npx tsc --noEmit      # type check
npm run lint          # ESLint
```

`__tests__/` tiene 31 tests unitarios:

- 24 para `lib/utils.ts`: formato de moneda y fechas, rangos de mes (incluyendo años bisiestos y parámetros mal formados), el parámetro `?year=` del resumen anual, escape de celdas CSV.
- 3 para el JWT de sesión: firmar y verificar, token inválido, token vacío.
- 4 para el gráfico de tendencia (`lib/trendData.ts`, con Prisma mockeado): una transacción del día 1 del mes o de hoy cae en el grupo correcto, y un `?trend=` desconocido vuelve a 6M.

Las Server Actions, los schemas de Zod y el rate limiter todavía no tienen tests.

La config de Playwright no levanta un servidor, así que primero hay que correr la app:

```bash
npx playwright install chromium   # solo la primera vez
npm run dev                       # en otra terminal
npm run test:e2e                  # corre contra BASE_URL
```

`e2e/` tiene 11 tests: página de login, credenciales inválidas, login demo, redirect sin sesión, página de registro, tarjetas y gráfico del dashboard, navegación, buscador y logout. Cada uno corre en dos perfiles de Chromium, desktop y Pixel 5, en total 22 corridas. Los tests del dashboard entran con el modo demo, así que cada corrida agrega usuarios demo a la base de datos que use la app. El test de credenciales inválidas cuenta para el rate limit del login, así que una tercera corrida dentro de 15 minutos contra el mismo servidor hace fallar ese test.

El CI (`.github/workflows/ci.yml`) corre el type check, ESLint y los tests unitarios en Node 20 en cada push a `main`, `master` y `dev` y en los pull requests a `main` y `master`. El job de Playwright solo corre cuando la variable de repositorio `RUN_E2E` es `true`.

## Limitaciones conocidas

- **El rate limiting es en memoria** (`lib/rateLimit.ts`). Los contadores viven en una instancia del servidor y se pierden al reiniciar, así que con varias instancias el límite es por instancia. Para aplicarlo de forma global haría falta un store compartido como Redis.
- **Los usuarios demo nunca se borran.** Cada clic en "Try demo" agrega un usuario y su data a la base de datos.
- **La página de categorías solo lista las categorías que tienen presupuesto o movimiento en el mes actual.** Una categoría nueva sin presupuesto no aparece ahí hasta que tenga una transacción, aunque sí se puede elegir en el formulario de transacciones.
- **La traducción es parcial.** El resumen anual, los montos (siempre en USD), las fechas, las etiquetas de los ejes de los gráficos y los mensajes de error del servidor están solo en inglés.
## Estructura del proyecto

```
├── app/
│   ├── (auth)/            # Páginas de login y registro
│   ├── actions/           # Server Actions: auth, transactions, categories, settings, demo, i18n
│   ├── api/
│   │   ├── export/        # GET: CSV del mes seleccionado
│   │   └── keepalive/     # GET: ping diario del cron
│   └── dashboard/         # Páginas protegidas: resumen, transactions, categories, yearly, settings
├── components/            # Formularios, gráficos, listas, filtros, navegación, toasts
├── contexts/              # Contexto de toasts
├── lib/
│   ├── dal.ts             # verifySession() y getUser(), cacheados por render
│   ├── session.ts         # Cookie de sesión JWT (jose)
│   ├── schemas.ts         # Schemas de Zod para el input de formularios
│   ├── rateLimit.ts       # Limitador de intentos en memoria
│   ├── trendData.ts       # Agregación para el gráfico de tendencia
│   ├── i18n-dicts.tsx     # Diccionarios en inglés y español
│   ├── i18n-server.ts     # Lee la cookie de idioma en el servidor
│   ├── prisma.ts          # Singleton del cliente Prisma (adapter pg)
│   └── utils.ts           # Formato de moneda y fechas, rango de mes, escape de CSV
├── prisma/
│   └── schema.prisma      # Schema de la BD (User, Category, Transaction)
├── prisma.config.ts       # Config del CLI de Prisma (carga .env)
├── proxy.ts               # Protección de rutas (proxy de Next.js 16, antes middleware)
├── types/                 # Interfaces TS compartidas
├── __tests__/             # Tests unitarios de Vitest
├── e2e/                   # Specs de Playwright
├── .github/workflows/     # CI
└── vercel.json            # Schedule del cron para /api/keepalive
```
