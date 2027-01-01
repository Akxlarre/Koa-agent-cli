/**
 * El historial, escrito para leerse (Functional Core): la base guarda nombres de tablas y columnas, y
 * quien lo mira no los conoce.
 */
import type { AccionHistorial, CampoCambiado } from '@core/models/ui/historial.model';
import type { HistorialRow } from '@core/repositories/historial.repository';
import { capitalize } from '@core/utils/date.utils';
import { formatAppPattern } from '@core/utils/app-time.utils';

/**
 * Cómo se llama cada tabla o columna en la pantalla. Lo que falta sale de su nombre: `fecha_pago` es
 * «Fecha pago» y `cliente_id`, «Cliente». Agrega las que queden raras o lleven tilde.
 */
const NOMBRES: Record<string, string> = {
  profiles: 'Cuentas',
  display_name: 'Nombre',
  role: 'Rol',
  created_at: 'Creación',
};

/** Columnas que nombran un registro, en orden de preferencia. */
const COLUMNAS_NOMBRE = ['nombre', 'display_name', 'titulo', 'folio', 'numero', 'codigo'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const MAX_EN_RESUMEN = 2;
const MAX_LARGO = 60;

export function nombreVisible(tecnico: string): string {
  return NOMBRES[tecnico] ?? capitalize(tecnico.replace(/_id$/, '').replace(/_/g, ' '));
}

/** Un valor de la base como texto. */
export function valorVisible(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return 'vacío';
  if (typeof valor === 'boolean') return valor ? 'sí' : 'no';
  if (typeof valor === 'object') return JSON.stringify(valor);
  const texto = String(valor);
  if (FECHA.test(texto)) return formatAppPattern(texto, 'dd/MM/yyyy') ?? texto;
  if (INSTANTE.test(texto)) return formatAppPattern(texto, 'dd/MM/yyyy HH:mm') ?? texto;
  return texto;
}

/**
 * «Facturas 12 «1042»»: la clave va siempre, porque en un cambio el nombre no viene y las líneas de un
 * mismo registro tienen que reconocerse. De un uuid se muestra el comienzo.
 */
export function nombreDelRegistro(
  row: Pick<HistorialRow, 'tabla' | 'fila' | 'antes' | 'despues'>,
): string {
  const datos = row.despues ?? row.antes ?? {};
  const nombre = COLUMNAS_NOMBRE.map((c) => datos[c]).find(
    (v) => v !== null && v !== undefined && v !== '',
  );
  const clave = UUID.test(row.fila) ? row.fila.slice(0, 8) : row.fila;
  const partes = [nombreVisible(row.tabla), clave];
  if (nombre !== undefined) partes.push(`«${recortar(valorVisible(nombre))}»`);
  return partes.join(' ');
}

/** Las columnas de un cambio. Al crear o borrar se sacan las vacías, que solo hacen ruido. */
export function camposCambiados({ accion, antes, despues }: HistorialRow): CampoCambiado[] {
  const columnas = Object.keys({ ...antes, ...despues });
  if (accion === 'UPDATE') {
    return columnas.map((c) => ({
      nombre: nombreVisible(c),
      antes: valorVisible(antes?.[c]),
      despues: valorVisible(despues?.[c]),
    }));
  }
  const datos = despues ?? antes ?? {};
  return columnas
    .filter((c) => c !== 'id' && c !== 'updated_at' && datos[c] !== null && datos[c] !== '')
    .map((c) => ({
      nombre: nombreVisible(c),
      antes: accion === 'DELETE' ? valorVisible(datos[c]) : null,
      despues: accion === 'INSERT' ? valorVisible(datos[c]) : null,
    }));
}

/** Sigue al nombre de quien lo hizo: «Ana» + «cambió Estado: pendiente → pagada». */
export function resumenDelCambio(accion: AccionHistorial, campos: CampoCambiado[]): string {
  if (accion === 'INSERT') return 'lo creó';
  if (accion === 'DELETE') return 'lo borró';
  const primeros = campos
    .slice(0, MAX_EN_RESUMEN)
    .map((c) => `${c.nombre}: ${recortar(c.antes ?? '')} → ${recortar(c.despues ?? '')}`);
  const resto = campos.length - primeros.length;
  return `cambió ${primeros.join(', ')}${resto > 0 ? ` y ${resto} más` : ''}`;
}

function recortar(texto: string): string {
  return texto.length > MAX_LARGO ? `${texto.slice(0, MAX_LARGO).trimEnd()}…` : texto;
}
