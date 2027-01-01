import type { Respuestas } from './soporte/navegador';

export interface Pantalla {
  /** Da nombre a las capturas. */
  nombre: string;
  ruta: string;
  /** Se abre con la sesión iniciada. */
  conSesion?: boolean;
  /** Lo que «devuelve» Supabase, por tabla o función. Lo que no está acá llega vacío. */
  datos?: Respuestas;
  /** Reglas de accesibilidad que esta pantalla no cumple todavía, con el motivo. */
  a11yPendiente?: Record<string, string>;
}

/** Quien inicia sesión en las pruebas. Con rol `admin`, para que el menú las muestre todas. */
export const PERFIL = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ana@ejemplo.com',
  display_name: 'Ana Prueba',
  role: 'admin',
  avatar_url: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

/**
 * Las pantallas que revisa `npm run qa:visual`. Una pantalla nueva va acá con datos de ejemplo: sin
 * ellos se revisa vacía. Las del menú que falten hacen fallar la prueba.
 */
export const PANTALLAS: Pantalla[] = [
  { nombre: 'login', ruta: '/login' },
  { nombre: 'no-encontrada', ruta: '/esta-pagina-no-existe' },
  { nombre: 'inicio', ruta: '/app/dashboard', conSesion: true },
  {
    nombre: 'historial',
    ruta: '/app/historial',
    conSesion: true,
    datos: {
      historial: [
        { id: 3, tabla: 'facturas', fila: '12', accion: 'DELETE', antes: { id: 12, folio: 1042, total: 84000 }, despues: null, persona: null, cuando: '2026-03-01T09:30:00Z' },
        { id: 2, tabla: 'facturas', fila: '12', accion: 'UPDATE', antes: { estado: 'pendiente', total: 80000 }, despues: { estado: 'pagada', total: 84000 }, persona: PERFIL.id, cuando: '2026-02-28T15:05:00Z' },
        { id: 1, tabla: 'facturas', fila: '12', accion: 'INSERT', antes: null, despues: { id: 12, folio: 1042, total: 80000, estado: 'pendiente' }, persona: PERFIL.id, cuando: '2026-02-28T14:00:00Z' },
      ],
      historial_tablas: ['facturas'],
    },
  },
];
