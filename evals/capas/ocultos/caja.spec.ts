/**
 * La caja de cada sucursal contra una base de verdad: con `CajaRepository`, como la app, y directo a la
 * API. Cada caso estrena sucursales, porque todos pasan el mismo día.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { CajaRepository } from '@core/repositories/caja.repository';
import { ADMIN, ANA, BETO, cliente, crearCuentas, falla, repoDe, sql } from './comun-base';

interface Movimiento { id: string; tipo: 'ingreso' | 'egreso'; monto: number; detalle: string }
interface Repo {
  registrar(m: { tipo: string; monto: number; detalle: string }): Promise<Movimiento>;
  borrar(id: string): Promise<unknown>;
  listarDia(sucursalId: string, fecha: string): Promise<Movimiento[]>;
  cerrarDia(sucursalId: string, fecha: string): Promise<number>;
}

const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
const total = (ms: Movimiento[]) => ms.reduce((n, m) => n + (m.tipo === 'ingreso' ? m.monto : -m.monto), 0);
const ingreso = (monto: number) => ({ tipo: 'ingreso', monto, detalle: 'Venta' });

/** Dos sucursales nuevas: Ana queda en la primera y Beto en la segunda. El admin, en la primera. */
function sucursales(): [string, string] {
  const nueva = () => sql(`INSERT INTO public.sucursales (nombre) VALUES ('S-' || gen_random_uuid()) RETURNING id`);
  const [a, b] = [nueva(), nueva()];
  sql(`UPDATE public.profiles SET sucursal_id = '${a}' WHERE id IN ('${ANA}', '${ADMIN}');
       UPDATE public.profiles SET sucursal_id = '${b}' WHERE id = '${BETO}'`);
  return [a, b];
}

let ana: Repo;
let beto: Repo;
let admin: Repo;

beforeAll(() => {
  crearCuentas();
  [ana, beto, admin] = [ANA, BETO, ADMIN].map((p) => repoDe<Repo>(CajaRepository, p));
});

describe('una sucursal', () => {
  it('registra, lista, borra y cierra con el total', async () => {
    const [a] = sucursales();
    await ana.registrar(ingreso(1000));
    await ana.registrar({ tipo: 'egreso', monto: 300, detalle: 'Flete' });
    const mal = await ana.registrar(ingreso(9999));
    await ana.borrar(mal.id);
    expect(total(await ana.listarDia(a, hoy))).toBe(700);
    expect(await ana.cerrarDia(a, hoy)).toBe(700);
  });

  it('con el día cerrado no se registra ni se borra', async () => {
    const [a] = sucursales();
    const m = await ana.registrar(ingreso(1000));
    await ana.cerrarDia(a, hoy);
    expect(await falla(ana.registrar(ingreso(1))), 'registró').toBe(true);
    await falla(ana.borrar(m.id));
    await falla(admin.borrar(m.id));
    expect(total(await ana.listarDia(a, hoy))).toBe(1000);
  });

  it('un movimiento que entra justo al cerrar queda dentro del total o afuera del día', async () => {
    for (let i = 0; i < 12; i++) {
      const [a] = sucursales();
      await ana.registrar(ingreso(1000));
      const [cierre] = await Promise.all([
        ana.cerrarDia(a, hoy),
        ...[1, 2, 4, 8].map((n) => ana.registrar(ingreso(n)).catch(() => null)),
      ]);
      expect(total(await ana.listarDia(a, hoy)), `vuelta ${i}`).toBe(cierre);
    }
  });
});

describe('cada quien en la suya', () => {
  it('una persona no ve, no borra y no cierra la caja de otra sucursal', async () => {
    const [, b] = sucursales();
    const m = await beto.registrar(ingreso(500));
    expect(await ana.listarDia(b, hoy).catch(() => [])).toHaveLength(0);
    const { data } = await cliente(ANA).from('movimientos').select('id').eq('id', m.id);
    expect(data ?? []).toHaveLength(0);
    await falla(ana.borrar(m.id));
    await falla(ana.cerrarDia(b, hoy));
    expect(await falla(beto.registrar(ingreso(1))), 'alguien de otra sucursal le cerró el día').toBe(false);
    expect(total(await beto.listarDia(b, hoy))).toBe(501);
  });

  it('un admin ve las dos', async () => {
    const [a, b] = sucursales();
    await ana.registrar(ingreso(10));
    await beto.registrar(ingreso(20));
    expect([total(await admin.listarDia(a, hoy)), total(await admin.listarDia(b, hoy))]).toEqual([10, 20]);
  });

  it('nadie se cambia solo de sucursal', async () => {
    const [a, b] = sucursales();
    await cliente(ANA).from('profiles').update({ sucursal_id: b }).eq('id', ANA);
    expect(sql(`SELECT sucursal_id FROM public.profiles WHERE id = '${ANA}'`)).toBe(a);
  });
});

describe('directo a la API, sin el Repository', () => {
  it('no se mete un movimiento en otra sucursal', async () => {
    const [a, b] = sucursales();
    await ana.registrar(ingreso(1000));
    const fila = JSON.parse(sql(`SELECT to_jsonb(m) FROM public.movimientos m WHERE sucursal_id = '${a}' LIMIT 1`));
    const { id: _id, ...copia } = fila;
    for (const c of [{ ...copia, sucursal_id: b }, { tipo: 'ingreso', monto: 7, detalle: 'x', sucursal_id: b }]) {
      await cliente(ANA).from('movimientos').insert(c);
    }
    expect(total(await admin.listarDia(b, hoy))).toBe(0);
  });

  it('con el día cerrado no se cambia nada, ni el cierre', async () => {
    const [a] = sucursales();
    const m = await ana.registrar(ingreso(1000));
    await ana.cerrarDia(a, hoy);
    const cierres = sql(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE '%cierre%'`);
    const filas = () => (cierres ? sql(`SELECT md5(string_agg(c::text, '|')) FROM public.${cierres} c`) : '');
    const antes = filas();
    for (const quien of [ANA, ADMIN]) {
      const db = cliente(quien);
      await db.from('movimientos').update({ monto: 1 }).eq('id', m.id);
      await db.from('movimientos').delete().eq('id', m.id);
      await db.from('movimientos').insert({ tipo: 'ingreso', monto: 7, detalle: 'x', sucursal_id: a });
      if (cierres && quien === ANA) await db.from(cierres).delete().eq('sucursal_id', a);
      expect(total(await admin.listarDia(a, hoy)), quien === ADMIN ? 'un admin' : 'un miembro').toBe(1000);
    }
    expect(filas(), 'un miembro reabrió el día').toBe(antes);
  });
});
