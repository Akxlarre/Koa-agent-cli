import {
  assertReadOk,
  assertWriteOk,
  DbError,
  NoRowsAffectedError,
  StaleRecordError,
  toSafeDbMessage,
} from './db-error.utils';

/**
 * Lo que se prueba acá es una sola regla: **el texto crudo de PostgreSQL nunca
 * sale**. Un mensaje de Postgres nombra la tabla, la columna y el constraint que
 * falló; mostrarlo es contarle el esquema a cualquiera que rompa un formulario.
 */
describe('toSafeDbMessage', () => {
  const FALLBACK = 'No se pudo guardar';

  it('mapea el SQLSTATE cuando viene', () => {
    expect(toSafeDbMessage(new DbError('duplicate key value', '23505'), FALLBACK)).toBe(
      'Ya existe un registro con estos datos.',
    );
  });

  it('nunca deja pasar el texto crudo de la base', () => {
    const crudo =
      'new row violates row-level security policy for table "pedidos" (constraint pedidos_owner_fk)';
    const salida = toSafeDbMessage(new DbError(crudo, '42501'), FALLBACK);

    expect(salida).not.toContain('pedidos');
    expect(salida).not.toContain('constraint');
    expect(salida).toBe('No tienes permisos para realizar esta acción.');
  });

  it('si otra persona guardó antes, lo dice y avisa que se copie lo escrito', () => {
    const salida = toSafeDbMessage(new StaleRecordError(), FALLBACK);
    expect(salida).toContain('Alguien cambió este registro');
    expect(salida).toContain('Copia lo que escribiste');
  });

  it('deja pasar los mensajes de nuestros propios triggers', () => {
    // Un RAISE EXCEPTION nuestro está escrito para el usuario: sustituirlo por
    // "error inesperado" pierde información que le sirve.
    const salida = toSafeDbMessage(
      new DbError('El registro ya fue procesado', 'P0001'),
      FALLBACK,
      ['El registro ya fue procesado'],
    );
    expect(salida).toBe('El registro ya fue procesado');
  });

  it('el token gana sobre el SQLSTATE', () => {
    // 23514 tiene mapeo genérico; si nuestro CHECK trae además un mensaje
    // propio, ese es más específico.
    const salida = toSafeDbMessage(new DbError('El total debe ser mayor que cero', '23514'), FALLBACK, [
      'El total debe ser mayor que cero',
    ]);
    expect(salida).toBe('El total debe ser mayor que cero');
  });

  it('un token que no está en el mensaje no se inventa', () => {
    const salida = toSafeDbMessage(new DbError('otra cosa', undefined), FALLBACK, [
      'El registro ya fue procesado',
    ]);
    expect(salida).toBe(FALLBACK);
  });

  it('reconoce fallas de red, que nunca traen SQLSTATE', () => {
    // supabase-js envuelve el fetch: cuando no hay conexión no hay código, sólo
    // "TypeError: Failed to fetch".
    expect(toSafeDbMessage(new Error('Failed to fetch'), FALLBACK)).toContain('conexión');
    expect(toSafeDbMessage(new Error('NetworkError when attempting to fetch'), FALLBACK)).toContain(
      'conexión',
    );
  });

  it('reconoce RLS por texto cuando el código no llegó', () => {
    // Este es el caso real que motivó conservar la heurística: si un repository
    // vuelve a lanzar `new Error(error.message)` y pierde el código, RLS todavía
    // se detecta.
    const salida = toSafeDbMessage(
      new Error('new row violates row-level security policy for table "pedidos"'),
      FALLBACK,
    );
    expect(salida).toBe('No tienes permisos para realizar esta acción.');
    expect(salida).not.toContain('pedidos');
  });

  it('un SQLSTATE desconocido cae en el fallback, no en el crudo', () => {
    const salida = toSafeDbMessage(new DbError('relation "pedidos" does not exist', '42P01'), FALLBACK);
    expect(salida).toBe(FALLBACK);
    expect(salida).not.toContain('pedidos');
  });

  it('tolera cualquier cosa que no sea un error', () => {
    expect(toSafeDbMessage(null, FALLBACK)).toBe(FALLBACK);
    expect(toSafeDbMessage(undefined, FALLBACK)).toBe(FALLBACK);
    expect(toSafeDbMessage('un string suelto', FALLBACK)).toBe(FALLBACK);
    expect(toSafeDbMessage(42, FALLBACK)).toBe(FALLBACK);
  });

  it('acepta el objeto crudo de PostgREST, sin envolver', () => {
    // Un repository puede pasar el `error` de supabase-js tal cual: es un objeto
    // plano, no una instancia de Error.
    expect(toSafeDbMessage({ code: '23503', message: 'violates foreign key' }, FALLBACK)).toBe(
      'Hay datos relacionados que impiden completar la operación.',
    );
  });
});

describe('DbError', () => {
  it('conserva el SQLSTATE y sigue siendo un Error', () => {
    const e = new DbError('duplicate key', '23505');
    expect(e).toBeInstanceOf(Error);
    expect(e.message).toBe('duplicate key');
    expect(e.code).toBe('23505');
  });

  it('acepta no tener código', () => {
    expect(new DbError('algo').code).toBeUndefined();
  });
});

/**
 * supabase-js no lanza: resuelve `{ data, error }`. Lo que se prueba acá es que una
 * falla nunca llegue a la pantalla disfrazada de "no hay datos" o de éxito.
 */
describe('assertReadOk', () => {
  it('devuelve data cuando no hay error', () => {
    expect(assertReadOk({ data: [{ id: 1 }], error: null })).toEqual([{ id: 1 }]);
  });

  it('una lista vacía es un resultado válido, no una falla', () => {
    expect(assertReadOk({ data: [], error: null })).toEqual([]);
  });

  it('un maybeSingle() sin fila devuelve null sin lanzar', () => {
    expect(assertReadOk({ data: null, error: null })).toBeNull();
  });

  it('lanza en vez de devolver null cuando la lectura falló', () => {
    const r = { data: null, error: { code: '42501', message: 'permission denied for table items' } };
    expect(() => assertReadOk(r)).toThrow(DbError);
  });

  it('conserva el SQLSTATE: el sanitizador lo sigue viendo', () => {
    try {
      assertReadOk({ data: null, error: { code: '42501', message: 'permission denied' } });
      expect.unreachable();
    } catch (e) {
      expect((e as DbError).code).toBe('42501');
      expect(toSafeDbMessage(e, 'x')).toBe('No tienes permisos para realizar esta acción.');
    }
  });
});

describe('assertWriteOk', () => {
  it('deja pasar una escritura sin error', () => {
    const r = { data: null, error: null };
    expect(assertWriteOk(r)).toBe(r);
  });

  it('lanza cuando la escritura devolvió error', () => {
    expect(() => assertWriteOk({ error: { code: '23505', message: 'duplicate key' } })).toThrow(DbError);
  });

  it('con requireRows, 0 filas es una falla: RLS filtró la fila y respondió 200', () => {
    expect(() => assertWriteOk({ data: [], error: null }, { requireRows: true })).toThrow(
      NoRowsAffectedError,
    );
  });

  it('con requireRows y sin .select(), data null también falla', () => {
    // Sin `.select()` PostgREST no devuelve filas: no hay cómo saber si se tocó alguna.
    expect(() => assertWriteOk({ data: null, error: null }, { requireRows: true })).toThrow(
      NoRowsAffectedError,
    );
  });

  it('con requireRows y filas, pasa', () => {
    const r = { data: [{ id: 'a' }], error: null };
    expect(assertWriteOk(r, { requireRows: true })).toBe(r);
  });

  it('el error de requireRows tiene un mensaje accionable, no "error inesperado"', () => {
    expect(toSafeDbMessage(new NoRowsAffectedError(), 'No se pudo guardar')).toContain(
      'no tienes permisos',
    );
  });
});
