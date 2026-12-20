# Mi perfil térmico

El **perfil térmico** resume cómo se comporta el usuario frente a la temperatura para cada prenda y lo compara contra el **promedio anónimo global** de todos los usuarios de la app.

Se calcula en [`getThermalProfileStats`](../lib/recommendation.ts) y se muestra en **`/app/respuestas`** (también disponible por MCP vía `qmp_thermal_profile`).

---

## 1. Qué datos calcula

Se ejecutan consultas agregadas (`prisma.report.groupBy`) en paralelo:
- **Usuario:** filtrado por `userId` (y opcionalmente `profileId` del perfil activo).
- **Global:** todos los reportes de la tabla `Report` sin filtro de usuario.

Prendas analizadas:
- **Superiores:** `jacket` (Campera), `hoodie` (Buzo), `shirt` (Remera).
- **Inferiores:** `pants` (Pantalón), `shorts` (Shorts).

Para cada prenda se devuelve (`GarmentStat`):

| Campo | Descripción |
| --- | --- |
| `userAvg` | Temperatura promedio (`temp`, redondeada a 1 decimal) en la que el usuario usó esa prenda (`null` si nunca la registró). |
| `userMin` / `userMax` | Rango histórico mínimo y máximo registrado por el usuario. |
| `userCount` | Cantidad de veces que el usuario registró esa prenda. |
| `globalAvg` | Temperatura promedio anónima global para esa prenda. |
| `globalCount` | Cantidad total de registros globales para esa prenda. |

> **Nota:** las estadísticas del perfil térmico usan la temperatura ambiente registrada (`Report.temp`) para facilitar la lectura intuitiva en el gráfico de barras comparativo. El motor de recomendación, en cambio, pondera por sensación térmica (`apparentTemp`).

---

## 2. Umbrales estimados de transición

Además de los promedios por prenda, el sistema estima los **puntos de cambio** entre prendas adyacentes calculando el **punto medio** (`midpoint`) entre sus promedios:

```ts
midpoint(a, b) = (a === null || b === null) ? null : round((a + b) / 2, 1)
```

| Umbral | Fórmula usuario | Fórmula global |
| --- | --- | --- |
| **Remera → Buzo** | `midpoint(shirt.userAvg, hoodie.userAvg)` | `midpoint(shirt.globalAvg, hoodie.globalAvg)` |
| **Buzo → Campera** | `midpoint(hoodie.userAvg, jacket.userAvg)` | `midpoint(hoodie.globalAvg, jacket.globalAvg)` |
| **Shorts → Pantalón** | `midpoint(shorts.userAvg, pants.userAvg)` | `midpoint(shorts.globalAvg, pants.globalAvg)` |

Si el usuario todavía no registró una de las dos prendas del par (p. ej. todavía no tiene registros de `jacket`), ese umbral devuelve `null` hasta que exista al menos un registro de ambas.

---

## 3. Ejemplo práctico

Supongamos un usuario que suele ser algo **más friolento que el promedio**:

| Prenda | Tu promedio (`userAvg`) | Rango (`min`–`max`) | Tus registros | Promedio global (`globalAvg`) |
| --- | --- | --- | --- | --- |
| Campera | `13.5°C` | `7° – 18°` | 8 | `11.0°C` |
| Buzo | `20.5°C` | `15° – 25°` | 14 | `18.0°C` |
| Remera | `26.5°C` | `22° – 33°` | 20 | `24.0°C` |
| Pantalón | `18.5°C` | `7° – 27°` | 24 | `17.5°C` |
| Shorts | `27.5°C` | `23° – 33°` | 18 | `25.5°C` |

Umbrales estimados resultantes:

| Cambio | Tu umbral | Promedio global | Lectura |
| --- | --- | --- | --- |
| **Remera → Buzo** | `23.5°C` | `21.0°C` | Pasás a buzo ~2.5°C antes que el promedio. |
| **Buzo → Campera** | `17.0°C` | `14.5°C` | Pasás a campera ~2.5°C antes que el promedio. |
| **Shorts → Pantalón** | `23.0°C` | `21.5°C` | Pasás a pantalón largo ~1.5°C antes que el promedio. |

---

## 4. Privacidad

El comparativo global solo ejecuta agregaciones estadísticas (`AVG` y `COUNT`) vía `groupBy`. Nunca expone registros individuales, fechas, ubicaciones ni identidades de otros usuarios.
