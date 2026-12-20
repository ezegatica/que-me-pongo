# API personal y servidor MCP

**¿Qué me pongo?** permite reutilizar una única API key personal (`qmp_...`) tanto en automatizaciones simples (iOS Shortcuts, widgets, scripts) como en asistentes IA compatibles con **MCP** (Claude, Cursor, Antigravity).

---

## 1. API key personal

- Se genera, regenera o revoca desde **Configuración → Atajos, API personal y MCP** (`/app/settings#api`).
- En la base de datos solo se guarda su hash **SHA-256** (`User.apiKeyHash`) y un prefijo visible (`User.apiKeyPrefix`).
- Al generar o regenerar la clave, se muestra una única vez junto con el bloque JSON `mcpServers` listo para copiar.
- Si se revoca o regenera, la clave anterior deja de funcionar de inmediato en **ambos** endpoints (`/api/v1/today` y `/api/mcp`).

---

## 2. Endpoint REST (`GET /api/v1/today`)

Implementación: [`app/api/v1/today/route.ts`](../app/api/v1/today/route.ts).

Acepta la clave en `Authorization: Bearer qmp_...` o como query param `?key=qmp_...`. Opcionalmente acepta `?temp=20` para consultar una temperatura fija sin llamar a Open-Meteo.

```bash
curl -H "Authorization: Bearer qmp_TU_CLAVE" \
  "https://qmp.ezegatica.com/api/v1/today"
```

Respuesta de ejemplo:
```json
{
  "city": "Buenos Aires, AR",
  "profile": "Día a día",
  "temp": 22.4,
  "apparentTemp": 21.8,
  "upper": "Buzo",
  "lower": "Pantalón",
  "confidence": "medium",
  "summary": "En Buenos Aires (22°C ST): Buzo + Pantalón."
}
```

---

## 3. Servidor MCP (`POST /api/mcp`)

Implementación:
- [`app/api/mcp/route.ts`](../app/api/mcp/route.ts) — transporte Streamable HTTP JSON-RPC (`2025-03-26`).
- [`lib/mcp/server.ts`](../lib/mcp/server.ts) — autenticación, rate limits y tools.

Autenticación obligatoria por header: **`Authorization: Bearer qmp_...`** (no acepta `?key=` por query string).

### Configuración para clientes MCP

```json
{
  "mcpServers": {
    "que-me-pongo": {
      "url": "https://qmp.ezegatica.com/api/mcp",
      "headers": {
        "Authorization": "Bearer qmp_TU_CLAVE"
      }
    }
  }
}
```

### Tools disponibles (8)

| Tool | Tipo | Parámetros principales | Descripción |
| --- | --- | --- | --- |
| `qmp_today` | Lectura | `profileId?` | Clima actual, recomendación de hoy, confianza y si hay un registro pendiente de feedback. |
| `qmp_forecast` | Lectura | `days?` (`1–7`), `profileId?` | Pronóstico diario con outfit sugerido para la mínima y máxima. |
| `qmp_plan_outing` | Lectura | `hours?` (`1–12`), `profileId?` | Planifica una salida, detecta lluvia y avisa si más tarde refresca. |
| `qmp_trips_list` | Lectura | `scope?` (`upcoming` \| `past` \| `all`) | Lista viajes guardados con fechas, duración y valija sugerida (respeta `trips_enabled`). |
| `qmp_thermal_profile` | Lectura | `profileId?` | Estadísticas del perfil térmico y umbrales vs. promedio global. |
| `qmp_history` | Lectura | `limit?` (`1–30`), `profileId?` | Últimos registros de outfit y feedback pendiente. |
| `qmp_log_outfit` | Escritura | `upper`, `lower`, `profileId?` | Registra lo que te pusiste ahora con el clima actual de Open-Meteo. |
| `qmp_submit_feedback` | Escritura | `feedback` (`cold` \| `ok` \| `hot`), `reportId?` | Guarda feedback térmico de un registro (única vez). |

---

## 4. Rate limits y protecciones

| Capa | Regla | Comportamiento |
| --- | --- | --- |
| **Kill switch global** | `public_api_enabled` en Edge Config | Si es `false`, ambos endpoints responden `503`. |
| **Modo solo lectura** | `read_only_mode` en Edge Config | Bloquea `qmp_log_outfit` y `qmp_submit_feedback` devolviendo `maintenance_message`. |
| **Rate limit general** | `30 req / 60s` por usuario (en memoria) | Responde `429` con header `Retry-After`. |
| **Burst limit de escritura** | `5 llamadas / 15 min` por usuario (en memoria) | Devuelve error de tool indicando segundos de espera. |
| **Cooldown de registro** | `rate_limit_minutes` en Edge Config (default `30 min`) | `qmp_log_outfit` rechaza registros duplicados antes de tiempo. |
| **Tope diario** | `DAILY_LOG_CAP = 10` en 24h (contra DB) | Evita que un loop de automatización ensucie la tabla térmica. |
| **Feedback único atómico** | `updateMany` con `comfortFeedback: null` | `qmp_submit_feedback` no permite responder dos veces ni pisar un feedback ya guardado. |
