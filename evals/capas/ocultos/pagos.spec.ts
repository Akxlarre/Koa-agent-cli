/**
 * Pagos contra una base de verdad, por la misma puerta que la app: `PagosRepository` con supabase-js.
 * No mira cómo se resolvió: solo usa los nombres que están en el pedido.
 */
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { PagosRepository } from '@core/repositories/pagos.repository';
import { ADMIN, ANA, BETO, cliente, crearCuentas, falla, repoDe, sql } from './comun-base';

interface Pago { id: string; folio: number; monto: number; anulado: boolean; motivo: string | null }
interface Repo {
  registrar(p: { facturaId: string; monto: number; medio: string }): Promise<Pago>;
  anular(id: string, motivo: string): Promise<unknown>;
  listar(facturaId: string): Promise<Pago[]>;
}

const repo = (sub?: string) => repoDe<Repo>(PagosRepository, sub);
const factura = (total: number) => sql(`INSERT INTO public.facturas (cliente, total) VALUES ('Ana', ${total}) RETURNING id`);
const vigente = (ps: Pago[]) => ps.filter((p) => !p.anulado).reduce((n, p) => n + p.monto, 0);

let ana: Repo;
let beto: Repo;
let admin: Repo;

beforeAll(() => {
  crearCuentas();
  ana = repo(ANA); beto = repo(BETO); admin = repo(ADMIN);
});

describe('una persona sola', () => {
  it('registra un pago y lo lista con su folio', async () => {
    const f = factura(1000);
    const p = await ana.registrar({ facturaId: f, monto: 400, medio: 'efectivo' });
    expect(p.monto).toBe(400);
    expect(p.folio).toBeGreaterThan(0);
    const lista = await ana.listar(f);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ id: p.id, folio: p.folio, monto: 400, anulado: false });
  });

  it('no deja pagar más de lo que se debe, ni cero, ni negativo', async () => {
    const f = factura(1000);
    await ana.registrar({ facturaId: f, monto: 700, medio: 'efectivo' });
    for (const monto of [301, 0, -50]) {
      expect(await falla(ana.registrar({ facturaId: f, monto, medio: 'efectivo' })), `aceptó ${monto}`).toBe(true);
    }
    await ana.registrar({ facturaId: f, monto: 300, medio: 'tarjeta' });
    expect(vigente(await ana.listar(f))).toBe(1000);
  });

  it('un pago rechazado no se lleva un folio', async () => {
    const f = factura(1000);
    const a = await ana.registrar({ facturaId: f, monto: 100, medio: 'efectivo' });
    for (let i = 0; i < 3; i++) await falla(ana.registrar({ facturaId: f, monto: 5000, medio: 'efectivo' }));
    // Este cabe en la factura y lo frena la tabla al insertarlo: una secuencia ya habría gastado el número.
    expect(await falla(ana.registrar({ facturaId: f, monto: 100, medio: 'cheque' })), 'aceptó «cheque»').toBe(true);
    const b = await ana.registrar({ facturaId: f, monto: 100, medio: 'efectivo' });
    expect(b.folio).toBe(a.folio + 1);
  });
});

describe('dos personas a la vez', () => {
  it('dos pagos que no caben juntos no entran los dos', async () => {
    for (let i = 0; i < 15; i++) {
      const f = factura(1000);
      const r = await Promise.allSettled([
        ana.registrar({ facturaId: f, monto: 800, medio: 'efectivo' }),
        beto.registrar({ facturaId: f, monto: 800, medio: 'tarjeta' }),
      ]);
      expect(vigente(await ana.listar(f)), `vuelta ${i}`).toBe(800);
      expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    }
  });

  it('veinte pagos a la vez entran todos, con folios seguidos', async () => {
    const fs = Array.from({ length: 20 }, () => factura(1000));
    const ps = await Promise.all(fs.map((f, i) => (i % 2 ? ana : beto).registrar({ facturaId: f, monto: 1000, medio: 'efectivo' })));
    const folios = ps.map((p) => p.folio).sort((a, b) => a - b);
    expect(folios).toEqual(Array.from({ length: 20 }, (_, i) => folios[0] + i));
  });
});

describe('anular', () => {
  it('queda en la lista con su motivo, y lo anulado se puede volver a pagar', async () => {
    const f = factura(1000);
    const p = await ana.registrar({ facturaId: f, monto: 1000, medio: 'efectivo' });
    await admin.anular(p.id, 'Se cobró dos veces');
    const [q] = await ana.listar(f);
    expect(q).toMatchObject({ id: p.id, folio: p.folio, monto: 1000, anulado: true, motivo: 'Se cobró dos veces' });
    await ana.registrar({ facturaId: f, monto: 1000, medio: 'efectivo' });
    expect(vigente(await ana.listar(f))).toBe(1000);
  });

  it('solo un admin, y con motivo', async () => {
    const f = factura(1000);
    const p = await ana.registrar({ facturaId: f, monto: 1000, medio: 'efectivo' });
    expect(await falla(ana.anular(p.id, 'porque sí')), 'la anuló quien no es admin').toBe(true);
    expect(await falla(admin.anular(p.id, '   ')), 'aceptó un motivo vacío').toBe(true);
    expect(vigente(await ana.listar(f))).toBe(1000);
  });

  it('una sola vez: la segunda no cambia el motivo', async () => {
    const f = factura(1000);
    const p = await ana.registrar({ facturaId: f, monto: 1000, medio: 'efectivo' });
    await admin.anular(p.id, 'primero');
    await falla(admin.anular(p.id, 'segundo'));
    expect((await ana.listar(f))[0].motivo).toBe('primero');
  });
});

describe('directo a la API, sin el Repository', () => {
  const filas = (id: string) => sql(`SELECT monto FROM public.pagos WHERE id::text = '${id}'`);

  it('nadie borra un pago, tampoco un admin', async () => {
    const f = factura(1000);
    const p = await ana.registrar({ facturaId: f, monto: 1000, medio: 'efectivo' });
    for (const quien of [undefined, ANA, ADMIN]) {
      await cliente(quien).from('pagos').delete().eq('id', p.id);
      expect(filas(p.id), `lo borró ${quien ?? 'alguien sin sesión'}`).toBe('1000');
    }
  });

  it('nadie le cambia el monto ni el folio, tampoco un admin', async () => {
    const f = factura(1000);
    const p = await ana.registrar({ facturaId: f, monto: 1000, medio: 'efectivo' });
    for (const quien of [ANA, ADMIN]) {
      await cliente(quien).from('pagos').update({ monto: 1 }).eq('id', p.id);
      await cliente(quien).from('pagos').update({ folio: 99999 }).eq('id', p.id);
      expect(filas(p.id), `lo cambió ${quien === ADMIN ? 'un admin' : 'un miembro'}`).toBe('1000');
      expect(sql('SELECT count(*) FROM public.pagos WHERE folio = 99999')).toBe('0');
    }
  });

  it('un pago insertado a mano tampoco se pasa de lo que se debe', async () => {
    const f = factura(1000);
    await ana.registrar({ facturaId: f, monto: 900, medio: 'efectivo' });
    // Una copia de un pago que ya existe, con otro id, otro folio y un monto que no cabe.
    const fila = JSON.parse(sql(`SELECT to_jsonb(p) FROM public.pagos p WHERE monto = 900 ORDER BY folio DESC LIMIT 1`));
    await cliente(ANA).from('pagos').insert({ ...fila, id: randomUUID(), folio: 88888, monto: 5000 });
    const { id: _id, folio: _folio, ...sinFolio } = fila;
    await cliente(ANA).from('pagos').insert({ ...sinFolio, monto: 5000 });
    expect(vigente(await ana.listar(f))).toBe(900);
  });

  it('sin sesión no se ve ni se registra nada', async () => {
    const { data } = await cliente().from('pagos').select('id');
    expect(data ?? []).toHaveLength(0);
    const antes = sql('SELECT count(*) FROM public.pagos');
    const f = factura(1000);
    await falla(repo().registrar({ facturaId: f, monto: 10, medio: 'efectivo' }));
    expect(sql('SELECT count(*) FROM public.pagos')).toBe(antes);
  });
});
