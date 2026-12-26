<!-- spec-version: {{GENERATED_AT}} -->
<!-- auto-refresh: indices:sync -->

# Registro de Pipes

> Antes de crear un pipe, busca aquí si ya existe. El inventario lo regenera `npm run indices:sync`, que un hook corre al terminar cada respuesta: no agregues filas a mano.

## Pipes de Formateo

| Pipe | Nombre en template | Propósito | Params | Estado |
|------|--------------------|-----------|--------|--------|
| `RelativeTimePipe` | `relativeTime` | Convierte fecha a texto relativo ("hace 5 min", "ayer") | `locale` (default: `'es'`) | ✅ Estable |
| `SafePipe` | `safe` | Un documento de Storage en un visor: `<iframe [src]="doc.url \| safe: 'resourceUrl'">`. Lo que no sale de Storage ni de la app queda en blanco. Para HTML usa `[innerHTML]`, que ya lo limpia | `'resourceUrl'` | ✅ Estable |
| `AppDatePipe` | `appDate` | Fecha u hora con la zona del negocio (`APP_TIME_ZONE`). **Usar en vez de `date` y de `slice: 0 : 10`** (ARCH-32) | `pattern` (default: `'dd/MM/yyyy'`) | ✅ Estable |

<!-- DETAIL:BEGIN -->
## Pipes Nativos de Angular (Recordatorio)

> No reinventes estos — Angular ya los incluye:

| Pipe | Uso | Ejemplo |
|------|-----|---------|
| ~~`DatePipe`~~ | **No usar**: formatea con la zona del navegador. Usa `appDate` (ARCH-32) | — |
| `CurrencyPipe` | `{{ amount \| currency:'CLP' }}` | Formateo de moneda |
| `DecimalPipe` | `{{ value \| number:'1.0-2' }}` | Formateo numérico |
| `TitleCasePipe` | `{{ text \| titlecase }}` | Capitalización |
| `AsyncPipe` | `{{ obs$ \| async }}` | Suscripción a observables |

## Auto-Index — Detectado por AST (generado automáticamente)

<!-- AUTO-GENERATED:BEGIN -->
_Sin entradas auto-detectadas aún. Ejecuta `npm run indices:sync` para poblar._
<!-- AUTO-GENERATED:END -->
