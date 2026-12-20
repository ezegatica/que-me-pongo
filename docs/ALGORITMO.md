# Algoritmo de recomendación

Este documento explica cómo **¿Qué me pongo?** decide qué ropa recomendar en Inicio, Pronóstico, Planificar salida, Viajes, Push matutinas y el servidor MCP.

El código fuente vive en:
- [`lib/recommendation.ts`](../lib/recommendation.ts) — cálculo en servidor y generación de la tabla térmica.
- [`lib/recommendation-client.ts`](../lib/recommendation-client.ts) — lookups instantáneos en cliente, salidas y valijas de viaje.

---

## 1. Arquitectura: tabla térmica precalculada (SSR + cliente)

En lugar de consultar la base de datos cada vez que el usuario mueve un slider (p. ej. horas de salida) o mira un pronóstico de 16 días, el servidor precalcula una **tabla térmica (`ThermalLookupTable`)** con la recomendación exacta para cada grado entero entre **`-10°C` y `45°C`** de sensación térmica (`apparentTemp`).

```text
Servidor (SSR)                                 Cliente
buildThermalLookupTable(user, profileId)  -->  lookupOutfit(table, apparentTemp)
  (lee hasta 400 reportes recientes)             O(1), sin pegarle al servidor
```

`lookupOutfit` redondea la sensación térmica al entero más cercano, la acota a `[-10, 45]` y devuelve la entrada correspondiente (con fallback seguro a `20°C` si faltara alguna clave).

---

## 2. Ponderación por kernel gaussiano (`computeWeightedRecommendation`)

Para cada temperatura objetivo `T` (`-10` … `45`), el algoritmo recorre los reportes del perfil y acumula puntaje para cada prenda superior (`shirt`, `hoodie`, `jacket`) e inferior (`shorts`, `pants`).

### Paso a paso por cada reporte `r`

1. **Temperatura base:**
   Se prioriza la sensación térmica sobre la temperatura seca:
   ```ts
   baseTemp = r.apparentTemp ?? r.rawReport.apparent_temp ?? r.temp
   ```

2. **Ajuste por feedback (`feedbackShift`):**
   Si el usuario respondió cómo se sintió después (`comfortFeedback`), se corre la temperatura efectiva de ese registro:
   | Feedback | Significado | `feedbackShift` |
   | --- | --- | --- |
   | `cold` | Tuve frío | **`+2.5°C`** |
   | `hot` | Tuve calor | **`-2.5°C`** |
   | `ok` | Estuve bien | `0°C` |
   | `null` | Sin responder | `0°C` |

   ```ts
   effectiveTemp = baseTemp + feedbackShift
   ΔT = T - effectiveTemp
   ```

   Si `|ΔT| <= 3.5°C`, se incrementa `nearbyCount` (usado para calcular la confianza).

3. **Peso térmico (kernel gaussiano con `σ = 2.5°C`):**
   ```ts
   thermalWeight = exp(-(ΔT²) / (2 × 2.5²)) = exp(-(ΔT²) / 12.5)
   ```
   Si `thermalWeight < 0.04` (aproximadamente `|ΔT| > 6.3°C`), el reporte se descarta por estar demasiado lejos.

   Referencia rápida:
   | `|ΔT|` | `thermalWeight` |
   | --- | --- |
   | `0.0°C` | `1.000` |
   | `1.0°C` | `0.923` |
   | `1.5°C` | `0.835` |
   | `2.5°C` | `0.607` |
   | `3.5°C` | `0.375` |
   | `5.0°C` | `0.135` |
   | `6.5°C` | `0.034` *(descartado)* |

4. **Decaimiento temporal (`recencyWeight`):**
   Los registros más nuevos pesan más, pero nunca bajan de `0.25` (piso alcanzado aproximadamente a los ~506 días):
   ```ts
   recencyWeight = max(0.25, exp(-daysAgo / 365))
   ```

   Referencia rápida:
   | Antigüedad | `recencyWeight` |
   | --- | --- |
   | `0 días` | `1.000` |
   | `30 días` | `0.921` |
   | `180 días` | `0.611` |
   | `365 días` | `0.368` |
   | `≥ 506 días` | `0.250` *(piso)* |

5. **Bonus de confirmación (`feedbackBoost`):**
   ```ts
   feedbackBoost = r.comfortFeedback === 'ok' ? 1.25 : 1
   ```

6. **Peso final:**
   ```ts
   w = thermalWeight × recencyWeight × feedbackBoost
   ```
   El puntaje `w` se suma a `upperScores[r.upper]` y a `lowerScores[r.lower]`.

### Condición mínima y selección
- Si `totalWeight < 0.25` o `nearbyCount === 0`, se devuelve `null` (no hay evidencia suficiente para `T`).
- De lo contrario, ganan la prenda superior e inferior con mayor puntaje acumulado.

---

## 3. Ejemplos numéricos

### Ejemplo 1: cálculo completo para `T = 20°C`
Supongamos 3 registros cercanos a `20°C`:

| Registro | Prenda superior | `effectiveTemp` | Antigüedad | Feedback | `thermalWeight` | `recencyWeight` | `feedbackBoost` | Peso final `w` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | `hoodie` (Buzo) | `20.0°C` | 5 días | `ok` | `1.000` | `0.986` | `1.25` | **`1.233`** |
| B | `shirt` (Remera) | `21.5°C` | 10 días | `null` | `0.835` | `0.973` | `1.00` | **`0.812`** |
| C | `shirt` (Remera) | `20.0°C` | 400 días | `null` | `1.000` | `0.334` | `1.00` | **`0.334`** |

Puntajes acumulados:
- **`hoodie`**: `1.233`
- **`shirt`**: `0.812 + 0.334 = 1.146`

Resultado: gana **`hoodie` (Buzo)** con `nearbyCount = 3` (`totalWeight = 2.379`) y confianza **`medium`**.

> Fijate que aunque había 2 remeras contra 1 buzo, el algoritmo no hace un conteo simple: gana el buzo porque es más reciente y fue confirmado como `ok`.

### Ejemplo 2: cómo actúa `Tuve frío` (`cold`)
Saliste con **`shirt` (Remera)** cuando había `20.0°C` de sensación térmica y al día siguiente marcás **`Tuve frío`**.

- Antes del feedback: `effectiveTemp = 20.0°C` → en `T = 20°C` tenía peso térmico máximo **`1.000`**.
- Después del feedback: `effectiveTemp = 20.0 + 2.5 = 22.5°C`:
  - En `T = 20°C`, `ΔT = -2.5°C` → el peso térmico baja a **`0.607`** (pierde fuerza para recomendar remera a `20°C`).
  - En `T = 22.5°C`, `ΔT = 0°C` → pasa a tener peso **`1.000`** (empuja esa remera hacia días más cálidos).

Con `Tuve calor` (`hot`) ocurre el efecto simétrico: resta `2.5°C` (`effectiveTemp = 17.5°C`), haciendo que esa prenda pese más en días más frescos.

---

## 4. Niveles de confianza

| Nivel | Criterio | Significado |
| --- | --- | --- |
| `high` | `nearbyCount >= 8` | Recomendación muy sólida con varios registros a `±3.5°C`. |
| `medium` | `nearbyCount` entre `3` y `7` | Buena referencia, sigue refinándose. |
| `low` | `nearbyCount` entre `1` y `2` | Pocos registros cerca de esa temperatura. |
| `initial` | `0` (fallback heurístico) | Todavía no hay datos personales; usa la sensibilidad inicial. |

---

## 5. Perfiles y fallbacks

El orden de decisión en `buildTableFromReports` para cada grado `T` es:

1. **Perfil activo:** si es el perfil principal (`Día a día`), usa cualquier resultado válido. Si es un perfil secundario (p. ej. *Gym*, *Salida*), exige que tenga al menos **3 registros totales** antes de dejar de apoyarse en el principal.
2. **Fallback al perfil principal:** si un perfil secundario todavía no alcanza 3 registros (o no tiene datos cerca de `T`), usa la tabla del perfil principal y marca `usedFallbackProfile = true` para avisar en la UI.
3. **Fallback heurístico (`heuristicOutfit`):** cuando tampoco hay registros suficientes, usa `thermalSensitivity` del usuario (`cold: +2.5°C`, `normal: 0°C`, `warm: -2.5°C`):
   ```ts
   adjusted = apparentTemp - sensitivityOffset(sensitivity)
   upper = adjusted >= 22 ? 'shirt' : adjusted >= 14 ? 'hoodie' : 'jacket'
   lower = adjusted >= 23 ? 'shorts' : 'pants'
   ```
   - Ejemplo para un usuario **friolento** (`+2.5°C`) con `23°C` ST: `adjusted = 20.5°C` → sugiere **Buzo + Pantalón** (en vez de Remera + Shorts).
   - Ejemplo para un usuario **caluroso** (`-2.5°C`) con `23°C` ST: `adjusted = 25.5°C` → sugiere **Remera + Shorts**.

---

## 6. Planificar salida (`computeOutingClient`)

1. Toma el rango horario desde la hora actual hasta `hoursOut` horas adelante (`1–12h`, `hourly.slice(0, hoursOut + 1)`).
2. Si no hay lecturas horarias válidas, devuelve `null` (la UI muestra reintento en lugar de datos inventados).
3. Calcula:
   - `outfitStart`: outfit para la sensación térmica actual.
   - `outfitLowest`: outfit para el momento más fresco (`minSegment.apparentTemp`).
   - `outfitHighest`: outfit para el momento más cálido (`maxSegment.apparentTemp`).
   - `maxPrecipProb`: probabilidad máxima de lluvia en la ventana.
4. Si `outfitLowest.upper !== outfitStart.upper` o `outfitLowest.lower !== outfitStart.lower`, la UI resalta la alerta *"Más tarde refresca: considerá sumar..."*.

---

## 7. Valija sugerida en Viajes (`computeTripPackingClient`)

Para cada día válido del viaje (los días en `missingDates` se excluyen):
- `outfitMin = lookupOutfit(table, day.apparentMin)`
- `outfitMax = lookupOutfit(table, day.apparentMax)`
- **Prenda superior del día:** la más abrigada entre `outfitMin` y `outfitMax` (`shirt < hoodie < jacket`).
- **Prenda inferior del día:** `shorts` si ambos coinciden en `shorts` o si la máxima pide `shorts` y `day.apparentMin >= 15°C`; en caso contrario `pants`.
- **Regla de capas:** si un día necesita `jacket`, también suma a `hoodieDays` (porque se asume capa intermedia debajo de la campera).
- **Lluvia:** un día cuenta como lluvioso si `day.precipProbMax >= 40`.

Cantidades sugeridas (si `N = cantidad de días`):

| Prenda | Fórmula | Tope |
| --- | --- | --- |
| Remeras | `min(totalDays, 10)` | `10` |
| Buzos | `hoodieDays === 0 ? 0 : min(4, max(1, ceil(hoodieDays / 3)))` | `4` |
| Camperas | `jacketDays === 0 ? 0 : min(2, ceil(jacketDays / 5))` | `2` |
| Shorts | `shortsDays === 0 ? 0 : min(4, max(1, ceil(shortsDays / 2)))` | `4` |
| Pantalones | `pantsDays === 0 ? 0 : min(4, max(1, ceil(pantsDays / 3)))` | `4` |
