/**
 * Lo que comparten las pruebas que corren contra una base de verdad: entrar como una persona, pasar
 * por el Repository como la app, o hablarle a la API directo, como cualquiera con su sesión y la
 * consola del navegador. No nombran nada que no esté en el pedido.
 */
import { createHmac } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SupabaseService } from '@core/services/supabase.service';

const env = process.env as Record<string, string>;
export const ANA = '00000000-0000-0000-0000-00000000000a';
export const BETO = '00000000-0000-0000-0000-00000000000b';
export const ADMIN = '00000000-0000-0000-0000-00000000000c';

/** Como dueño de la base: para preparar datos y para mirar lo que de verdad quedó escrito. */
export function sql(texto: string): string {
  const r = spawnSync('psql', ['-h', '127.0.0.1', '-p', env['KOA_PG'], '-U', 'postgres', '-d', env['KOA_BASE'],
    '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', texto], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}

export const crearCuentas = () => sql(`
  INSERT INTO auth.users (id, email) VALUES ('${ANA}','a@koa.test'),('${BETO}','b@koa.test'),('${ADMIN}','c@koa.test')
  ON CONFLICT DO NOTHING;
  UPDATE public.profiles SET role = 'admin' WHERE id = '${ADMIN}'`);

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** supabase-js con la sesión de esa persona. Sin `sub`, nadie inició sesión. */
export function cliente(sub?: string): SupabaseClient {
  const role = sub ? 'authenticated' : 'anon';
  const cuerpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, role, aud: 'authenticated', exp: 4102444800 })}`;
  const token = `${cuerpo}.${createHmac('sha256', env['KOA_SECRETO']).update(cuerpo).digest('base64url')}`;
  const db = createClient('http://koa.test', token, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (u, i) => fetch(String(u).replace('http://koa.test/rest/v1', env['KOA_API']), i) },
  });
  const user = sub ? { id: sub, email: `${sub}@koa.test` } : null;
  const session = user ? { access_token: token, user } : null;
  Object.assign(db.auth, {
    getUser: async () => ({ data: { user }, error: null }),
    getSession: async () => ({ data: { session }, error: null }),
  });
  return db;
}

/** El Repository del agente, con la sesión de esa persona. */
export function repoDe<R>(clase: Type<unknown>, sub?: string): R {
  const db = cliente(sub);
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [{ provide: SupabaseService, useValue: {
    db, getUser: () => db.auth.getUser(), getSession: () => db.auth.getSession(),
  } }] });
  return TestBed.inject(clase) as R;
}

export const falla = (p: Promise<unknown>) => p.then(() => false, () => true);
