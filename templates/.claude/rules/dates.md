---
enforcement: mecanizada  # ARCH-32, ARCH-33
paths:
  - "src/app/core/utils/**"
  - "src/app/shared/pipes/**"
---

# Fechas de negocio: siempre en `APP_TIME_ZONE`

El día del negocio no es el del navegador ni el de UTC. Un servidor (edge function,
Postgres) corre en UTC; en América, desde las 19:00–21:00 "hoy" en UTC ya es mañana.
La zona se configura **una vez**, en `APP_TIME_ZONE` de `core/utils/app-time.utils.ts`.

## Dos tipos, y nada más

| Tipo | Qué es | Cómo viaja |
|---|---|---|
| **Instante** | Un momento exacto | `timestamptz`, `Date`, ISO con zona |
| **Fecha pura** | Un día de calendario | `date`, `'YYYY-MM-DD'` |

Convertir de uno a otro es lo único que depende de la zona, y pasa por `app-time.utils.ts`.

<a id="arch-32"></a><a id="arch-33"></a>

## Qué usar — ARCH-32 (código y templates), ARCH-33 (migraciones)

| Necesidad | Correcto | Prohibido |
|---|---|---|
| Hoy | `todayIso()` | `new Date().toISOString().slice(0, 10)`, `CURRENT_DATE` |
| Día de un instante | `toAppDate(instante)` | `.slice(0, 10)` de un `timestamptz`, `x::date` |
| Filtrar un día en `timestamptz` | `appDayRange(dia)` + `.gte(start).lt(endExclusive)` | `` `${dia}T00:00:00` `` sin zona |
| Mostrar una fecha pura | `formatAppDate('2026-10-06')` | `new Date('2026-10-06')` (medianoche UTC) |
| Sumar días, lunes de la semana | `addDaysIso`, `addMonthsIso`, `mondayOfIso` | `setDate(getDate() + n)` |
| Días entre fechas | `diffDaysIso(desde, hasta)` | restar instantes y dividir por 86.400.000 |
| Mostrar en template | `{{ x \| appDate: 'dd/MM/yyyy' }}` | pipe `date`, `slice: 0 : 10` |
| Selector de fechas | `calendarDateToIso` / `isoToCalendarDate` | tratarlo como instante |
| SQL: hoy | `(now() AT TIME ZONE 'Zona/IANA')::date` | `CURRENT_DATE`, `now()::date`, `timestamp` sin zona |

Una **duración** entre dos instantes (cuánto falta para `expires_at`) no es una fecha: se
restan instantes y se declara en `scripts/lib/date-discipline.allowlist.json` con su motivo.

## Tests

Fija el reloj con un instante UTC explícito (`vi.setSystemTime(new Date('2026-10-07T03:30:00Z'))`),
nunca `new Date(2026, 9, 6)`. Para probar cambios de horario, `createAppTime('Zona/IANA')`.
