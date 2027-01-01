import type { HistorialRow } from '@core/repositories/historial.repository';
import {
  camposCambiados,
  nombreDelRegistro,
  nombreVisible,
  resumenDelCambio,
  valorVisible,
} from './historial.utils';

const fila = (datos: Partial<HistorialRow>): HistorialRow => ({
  id: 1,
  tabla: 'facturas',
  fila: '12',
  accion: 'UPDATE',
  antes: null,
  despues: null,
  persona: null,
  cuando: '2026-03-02T12:00:00Z',
  ...datos,
});

describe('historial.utils', () => {
  it('nombreVisible() no muestra nombres de la base', () => {
    expect(nombreVisible('detalle_facturas')).toBe('Detalle facturas');
    expect(nombreVisible('cliente_id')).toBe('Cliente');
    expect(nombreVisible('display_name')).toBe('Nombre');
  });

  it('valorVisible() escribe cada tipo de dato para leerse', () => {
    expect([null, undefined, '', true, false, 0].map(valorVisible)).toEqual([
      'vacío',
      'vacío',
      'vacío',
      'sí',
      'no',
      '0',
    ]);
    // Una fecha pura no se corre de día, sea cual sea la zona.
    expect(valorVisible('2026-03-02')).toBe('02/03/2026');
    expect(valorVisible('2026-03-02T12:00:00+00:00')).toMatch(/^0[23]\/03\/2026 \d{2}:\d{2}$/);
    expect(valorVisible({ a: 1 })).toBe('{"a":1}');
    expect(valorVisible('pagada')).toBe('pagada');
  });

  it('nombreDelRegistro() lleva siempre la clave, y el nombre si viene', () => {
    expect(nombreDelRegistro(fila({ antes: { total: 1 }, despues: { total: 2 } }))).toBe(
      'Facturas 12',
    );
    expect(nombreDelRegistro(fila({ despues: { folio: 1042 } }))).toBe('Facturas 12 «1042»');
    expect(nombreDelRegistro(fila({ antes: { nombre: 'Ana' } }))).toBe('Facturas 12 «Ana»');
    expect(nombreDelRegistro(fila({ despues: { nombre: null } }))).toBe('Facturas 12');
    expect(nombreDelRegistro(fila({ fila: '5f0c1e2a-0000-4000-8000-000000000001' }))).toBe(
      'Facturas 5f0c1e2a',
    );
  });

  it('un cambio trae lo que había y lo que quedó, también si quedó vacío', () => {
    expect(camposCambiados(fila({ antes: { nota: 'x' }, despues: { nota: null } }))).toEqual([
      { nombre: 'Nota', antes: 'x', despues: 'vacío' },
    ]);
  });

  it('al crear o borrar van los datos del registro, sin los vacíos', () => {
    const datos = { id: 12, total: 0, nota: null, updated_at: '2026-03-02T12:00:00Z' };
    expect(camposCambiados(fila({ accion: 'INSERT', despues: datos }))).toEqual([
      { nombre: 'Total', antes: null, despues: '0' },
    ]);
    expect(camposCambiados(fila({ accion: 'DELETE', antes: datos }))).toEqual([
      { nombre: 'Total', antes: '0', despues: null },
    ]);
  });

  it('resumenDelCambio() nombra dos datos y cuenta el resto', () => {
    const campo = (nombre: string) => ({ nombre, antes: 'a', despues: 'b' });
    expect(resumenDelCambio('UPDATE', [campo('Estado')])).toBe('cambió Estado: a → b');
    expect(resumenDelCambio('UPDATE', ['Uno', 'Dos', 'Tres', 'Cuatro'].map(campo))).toBe(
      'cambió Uno: a → b, Dos: a → b y 2 más',
    );
    expect(
      resumenDelCambio('UPDATE', [{ nombre: 'Nota', antes: 'x'.repeat(500), despues: 'b' }]).length,
    ).toBeLessThan(100);
    expect(resumenDelCambio('DELETE', [campo('Estado')])).toBe('lo borró');
  });
});
