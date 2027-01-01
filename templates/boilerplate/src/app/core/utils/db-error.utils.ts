/**
 * Errores de base de datos: que se vean, y que no filtren el esquema.
 *
 * Dos problemas distintos, un solo módulo:
 *
 * 1. **Fallas silenciosas.** supabase-js no lanza cuando una query falla: resuelve
 *    `{ data: null, error }`. Un `data ?? []` convierte una caída de red o de RLS en
 *    "no hay datos", y un UPDATE que RLS filtró responde `error: null` con 0 filas,
 *    fingiendo éxito. `assertReadOk` y `assertWriteOk` las convierten en excepciones.
 *
 * 2. **Fuga de esquema.** El mensaje crudo de PostgreSQL nombra tablas, columnas y
 *    constraints. `toSafeDbMessage` es el ÚNICO sanitizador de la app: la UI muestra
 *    algo accionable y el error real queda para diagnóstico. `BaseFacade.sanitizeError`
 *    delega acá: dos implementaciones que tienen que decir lo mismo terminan diciendo
 *    distinto.
 */

/** Forma mínima de un error de PostgREST/Supabase. */
interface PostgrestLikeError {
  code?: string;
  message?: string;
}

function isPostgrestLike(err: unknown): err is PostgrestLikeError {
  return typeof err === 'object' && err !== null && ('code' in err || 'message' in err);
}

/**
 * Error de BD que conserva el SQLSTATE.
 *
 * Los repositories lanzan `Error` para cumplir el contrato de `BaseFacade`, y al
 * hacerlo con `new Error(error.message)` se pierde `error.code` — que es el dato
 * MÁS confiable que trae PostgREST. Sin él, el mapeo por SQLSTATE de abajo nunca
 * se ejecuta y todo cae en la heurística por texto.
 */
export class DbError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'DbError';
    this.code = code;
  }
}

/**
 * Una escritura terminó sin error pero no tocó ninguna fila. Con RLS es el caso
 * normal de un UPDATE/DELETE rechazado: la policy filtra la fila y PostgREST
 * responde 200 con `[]`.
 */
export class NoRowsAffectedError extends Error {
  constructor() {
    super('The write affected no rows');
    this.name = 'NoRowsAffectedError';
  }
}

/**
 * La fila cambió entre que se abrió para editar y se guardó. La lanza el Repository que guarda con
 * `.eq('updated_at', leido)`: sin eso, la última persona en guardar pisa a las demás y nadie lo ve.
 */
export class StaleRecordError extends Error {
  constructor() {
    super('The record changed since it was read');
    this.name = 'StaleRecordError';
  }
}

/** El `error` de supabase-js como `DbError`, sin perder el SQLSTATE. */
function toDbError(err: unknown): Error {
  if (err instanceof Error && !isPostgrestLike(err)) return err;
  if (err instanceof DbError) return err;
  if (isPostgrestLike(err)) return new DbError(err.message ?? 'Database error', err.code);
  return new DbError(String(err));
}

/**
 * Convierte el `{ error }` de una escritura de supabase-js en una excepción.
 *
 * supabase-js NO lanza cuando un insert/update/delete/upsert/rpc falla: resuelve
 * `{ error }`. Un `await` suelto descarta ese error y el flujo sigue hasta el toast
 * de éxito. Envolver la llamada con esto deja que el `catch` del Facade lo vea.
 *
 * `requireRows` cubre lo que `error` no ve: un UPDATE/DELETE filtrado por RLS no
 * devuelve error, devuelve 0 filas. Exige encadenar `.select()` en la query para
 * que `data` traiga las filas.
 *
 * @example
 * assertWriteOk(
 *   await this.client.from('items').update(patch).eq('id', id).select('id'),
 *   { requireRows: true },
 * );
 */
export function assertWriteOk<T extends { error: unknown; data?: unknown }>(
  result: T,
  options?: { requireRows?: boolean },
): T {
  if (result.error) throw toDbError(result.error);
  if (options?.requireRows && !(Array.isArray(result.data) && result.data.length > 0)) {
    throw new NoRowsAffectedError();
  }
  return result;
}

/**
 * `data` de una respuesta sin error. supabase-js tipa la respuesta como una unión
 * (`{ data: T; error: null } | { data: null; error: E }`): se toma la rama de
 * éxito, así una lista queda sin `null` y un `maybeSingle()` conserva el suyo
 * (puede no haber fila). Si la respuesta no es una unión (mocks, `any`), se usa
 * su `data` tal cual.
 */
type ReadData<R extends { data: unknown }> = [Extract<R, { error: null }>] extends [never]
  ? R['data']
  : Extract<R, { error: null }>['data'];

/**
 * Convierte el `{ error }` de una lectura de supabase-js en una excepción y
 * devuelve `data`. Par de `assertWriteOk`.
 *
 * Sin esto, el `data ?? []` de después convierte la falla en "no hay nada" y la
 * pantalla muestra 0 o "sin datos" en vez de "no se pudo cargar".
 *
 * No exige filas: una lista vacía o un `maybeSingle()` sin fila son resultados
 * válidos.
 *
 * @example
 * const rows = assertReadOk(await this.client.from('items').select('*'));
 */
export function assertReadOk<R extends { data: unknown; error: unknown }>(result: R): ReadData<R> {
  if (result.error) throw toDbError(result.error);
  return result.data as ReadData<R>;
}

/**
 * Mensajes por código SQLSTATE. Son genéricos a propósito: el contexto lo pone
 * el `fallback` de quien llama ("No se pudo crear el movimiento").
 */
const BY_SQLSTATE: Record<string, string> = {
  // unique_violation
  '23505': 'Ya existe un registro con estos datos.',
  // not_null_violation
  '23502': 'Faltan datos obligatorios.',
  // check_violation
  '23514': 'Los datos no cumplen una restricción del sistema.',
  // foreign_key_violation
  '23503': 'Hay datos relacionados que impiden completar la operación.',
  // insufficient_privilege — típicamente RLS
  '42501': 'No tienes permisos para realizar esta acción.',
  // serialization_failure
  '40001': 'La operación chocó con otro cambio simultáneo. Intenta de nuevo.',
};

/**
 * Segunda línea, para cuando no hay SQLSTATE: fallas de red y de RLS que llegan
 * como texto (el fetch de supabase-js nunca trae código, y PostgREST devuelve
 * el 403 de RLS con un mensaje que nombra la tabla).
 *
 * Se compara contra el mensaje crudo, nunca se muestra.
 */
const BY_TEXT: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /network|fetch|timeout|offline/i,
    'Error de conexión. Verifica tu internet e intenta de nuevo.',
  ],
  [
    /row-level security|permission|policy|\brls\b|\b403\b/i,
    'No tienes permisos para realizar esta acción.',
  ],
];

const NO_ROWS_MESSAGE =
  'No se aplicó el cambio: el registro ya no existe o no tienes permisos sobre él.';

const STALE_MESSAGE =
  'Alguien cambió este registro mientras lo editabas. Copia lo que escribiste, cierra y vuelve a abrirlo.';

/**
 * Traduce un error de BD a un mensaje seguro. Nunca incluye el texto original.
 *
 * El orden importa: lo que levantan nuestros propios triggers gana sobre
 * cualquier mapeo genérico, porque es más específico y ya está escrito para el
 * usuario.
 *
 * @param err       Error capturado.
 * @param fallback  Mensaje contextual de quien llama.
 * @param tokens    Mensajes que NUESTROS triggers o funciones levantan a
 *                  propósito con `RAISE EXCEPTION`. Son un contrato UI↔BD, no
 *                  filtran esquema, y decir "error inesperado" en su lugar sería
 *                  peor para el usuario. Deben coincidir textualmente con el SQL.
 */
export function toSafeDbMessage(
  err: unknown,
  fallback: string,
  tokens: readonly string[] = [],
): string {
  if (err instanceof NoRowsAffectedError) return NO_ROWS_MESSAGE;
  if (err instanceof StaleRecordError) return STALE_MESSAGE;
  if (!isPostgrestLike(err)) return fallback;

  const raw = err.message ?? '';

  const ours = tokens.find((t) => raw.includes(t));
  if (ours) return ours;

  if (err.code && BY_SQLSTATE[err.code]) return BY_SQLSTATE[err.code];

  const byText = BY_TEXT.find(([re]) => re.test(raw));
  if (byText) return byText[1];

  // Sin código ni patrón conocido, el texto crudo no se muestra jamás.
  return fallback;
}
