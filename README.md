# [¿Qué me pongo?](https://qmp.ezegatica.com)

Una aplicación para ayudarte a elegir qué ponerte según el clima real y tus preferencias personales.

## Descripción

¿Cansado de no saber si hace calor o frío? Registrá qué prendas usás en cada clima y la app aprende cómo sentís la temperatura para recomendarte mejor la próxima vez.

Cada persona es distinta: si sos más friolento, normal o caluroso, el algoritmo se calibra con tu sensibilidad inicial, tu historial de respuestas y tu feedback posterior.

## Funcionalidades principales

- **Recomendación personalizada:** calcula la prenda superior (`Remera`, `Buzo`, `Campera`) e inferior (`Shorts`, `Pantalón`) a partir de la sensación térmica actual y tu historial.
- **Feedback rápido sobre registros pasados:** entre 2h y 48h después de registrar un outfit, te pregunta si tuviste frío, calor o estuviste bien para recalibrar tu tabla térmica al instante.
- **Perfiles múltiples:** hasta 5 perfiles por cuenta (*Día a día*, *Gym*, *Salida*, *Playa*, etc.). Si un perfil nuevo tiene pocos registros, usa temporalmente el perfil principal.
- **Planificar salida (`/app/salida`):** elegí cuántas horas vas a estar afuera (1–12h) y mirá si refresca o llueve más tarde, con alerta destacada si conviene sumar abrigo.
- **Pronóstico (`/app/pronostico`):** vista diaria con recomendación por día y comparador de días o ciudades.
- **Mis viajes (`/app/viajes`):** guardá viajes futuros o pasados con caché de clima en DB, edición, valija sugerida con checklist interactivo y enlaces públicos para compartir (`/viaje/[token]`). Usa pronóstico real hasta 16 días y estimación histórica (Open-Meteo Archive) para fechas más lejanas.
- **Mi perfil térmico (`/app/respuestas`):** historial con filtros y paginación + gráfico comparativo de tu temperatura promedio por prenda frente al promedio anónimo global.
- **Notificaciones Push matutinas:** suscripción Web Push desde la PWA con selector de hora y zona horaria, disparada por un cron horario en Cloudflare Workers (`skyler.eze.net.ar`).
- **API personal y servidor MCP:** misma API key personal (`qmp_...`) para consultar desde iOS Shortcuts/widgets (`GET /api/v1/today`) o conectar asistentes IA como Claude, Cursor o Antigravity (`POST /api/mcp`).
- **Exportación de datos:** descarga de respuestas, perfiles y viajes en JSON o CSV (`/api/export`).
- **Modo claro / oscuro** y **PWA instalable**.

## Cómo funciona

### Clima (Open-Meteo, sin API key)
Las consultas de clima y geocoding se realizan desde el cliente contra [Open-Meteo](https://open-meteo.com/) con caché local (`localStorage`) y validación estricta de temperaturas + reintentos automáticos:
- **Clima actual y horario:** `api.open-meteo.com/v1/forecast` (sensación térmica, temperatura, humedad, viento, presión, probabilidad de lluvia y códigos WMO).
- **Viajes lejanos:** `archive-api.open-meteo.com/v1/archive` (fallback al año anterior).
- **Búsqueda de ciudades:** `geocoding-api.open-meteo.com/v1/search`.

### Algoritmo de recomendación (`lib/recommendation.ts`)
El servidor precalcula una tabla térmica (`-10°C` a `45°C`) usando un **kernel gaussiano** sobre la sensación térmica (`apparentTemp`):
- Los registros más cercanos a la temperatura objetivo y los más recientes pesan más.
- **`comfortFeedback`**:
  - `cold` (tuve frío): corre la temperatura efectiva del registro **+2.5°C**.
  - `hot` (tuve calor): corre la temperatura efectiva **-2.5°C**.
  - `ok` (estuve bien): suma **+25%** de peso (`1.25×`).
- Si todavía no hay suficientes datos, usa un fallback heurístico según la sensibilidad térmica del usuario (`cold` / `normal` / `warm`).

## API personal y MCP

Desde **Configuración → Atajos, API personal y MCP** (`/app/settings#api`) podés generar o revocar tu API key (`qmp_...`, almacenada como hash SHA-256).

- **REST (Shortcuts / widgets):**
  - `GET /api/v1/today` (acepta `Authorization: Bearer qmp_...` o `?key=qmp_...`, opcional `?temp=20`).
- **MCP (Streamable HTTP JSON-RPC):**
  - `POST /api/mcp` (solo `Authorization: Bearer qmp_...`).
  - **Lectura:** `qmp_today`, `qmp_forecast`, `qmp_plan_outing`, `qmp_trips_list`, `qmp_thermal_profile`, `qmp_history`.
  - **Escritura:** `qmp_log_outfit` y `qmp_submit_feedback` (protegidos con `read_only_mode`, cooldown `rate_limit_minutes`, tope de **10 registros / 24h**, rate limits y guardado atómico anti-duplicado para feedback).

## Stack técnico

- **Framework:** Next.js 16 (App Router + Turbopack) · React 19 · TypeScript
- **UI:** Tailwind CSS · Shadcn UI / Radix · `lucide-react` · Recharts · Sonner · `next-themes`
- **Base de datos:** PostgreSQL (Neon) + Prisma 6
- **Auth:** Gati Auth SSO (`@gati/auth`)
- **Configuración en caliente:** Vercel Edge Config (`aviso_qmp`, `read_only_mode`, `maintenance_message`, `rate_limit_minutes`, `trips_enabled`, `push_enabled`, `public_api_enabled`), administrada desde `admin.ezegatica.com/dashboard/qmp`.
- **Cron y push admin:** Cloudflare Worker `qmp` (`skyler.eze.net.ar`) con cron horario `0 * * * *` y validación SSO admin.
- **Hosting:** Vercel (`iad1`).

## Desarrollo local

```bash
npm install
npm run generate
npm run dev
```

### Scripts útiles
- `npm run dev` — servidor de desarrollo con Turbopack.
- `npm run build` — `prisma generate`, `next build` y `prisma migrate deploy`.
- `npm run migrate:add` — crear una migración local con Prisma.
- `npm run migrate:deploy` — aplicar migraciones pendientes.
- `npm run lint` — ESLint.

### Variables de entorno principales
- `DATABASE_URL` / `DIRECT_URL` — conexión PostgreSQL (Neon).
- `NEXT_PUBLIC_SSO_URL`, `NEXT_PUBLIC_SSO_UI_URL`, `NEXT_PUBLIC_SSO_APP_NAME` — Gati Auth SSO.
- `EDGE_CONFIG` — Vercel Edge Config.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` — claves Web Push.
- `CRON_SECRET` — secreto compartido entre Vercel y el Cloudflare Worker `qmp` para `/api/cron/morning-push`.

## Checklist histórico

- [x] Soporte para diferentes ciudades y onboarding de ubicación
- [x] Planificar salida (`1–12h`) con alerta de cambio de temperatura y lluvia
- [x] Mis viajes con valija sugerida, caché en DB y enlace para compartir
- [x] Pronóstico diario en la app y comparador
- [x] Perfiles múltiples y perfil térmico comparativo
- [x] Feedback rápido sobre registros pasados
- [x] Landing page, logo y PWA con Web Push
- [x] API personal REST y servidor MCP

## Documentación detallada

- [Algoritmo de recomendación](./docs/ALGORITMO.md) — fórmula gaussiana, decaimiento temporal, ejemplos numéricos, fallbacks, salidas y cálculo de valija.
- [Mi perfil térmico](./docs/PERFIL_TERMICO.md) — promedios por prenda, umbrales de transición, ejemplo comparativo y privacidad.
- [API personal y servidor MCP](./docs/MCP_Y_API.md) — endpoints, configuración JSON, tabla de tools y rate limits.
