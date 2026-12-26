#!/usr/bin/env node
/**
 * scripts/set-env.js — Inyecta variables de entorno en environment.prod.ts antes del build.
 *
 * Uso en CI/CD:
 *   node scripts/set-env.js && ng build --configuration=production
 *
 * Variables requeridas en el entorno:
 *   SUPABASE_URL              — URL del proyecto Supabase (ej: https://xxxx.supabase.co)
 *   SUPABASE_PUBLISHABLE_KEY  — La clave pública: `sb_publishable_…`, o la `anon` de un proyecto
 *                               anterior (SUPABASE_ANON_KEY se sigue leyendo)
 *
 * Sale con 1 si falta alguna, y también si la clave es la del servidor: lo que se escribe acá lo baja
 * cualquier visitante de la app, y con esa clave se lee y se borra toda la base sin pasar por la RLS.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isServerKey } from './lib/versioned-credentials.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envProdPath = path.join(__dirname, '..', 'src', 'environments', 'environment.prod.ts');

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.error('❌  set-env.js: faltan variables de entorno requeridas.');
  console.error('   SUPABASE_URL:', url ? '✓' : '✗ MISSING');
  console.error('   SUPABASE_PUBLISHABLE_KEY:', anonKey ? '✓' : '✗ MISSING');
  console.error('');
  console.error('   Configura estas variables en tu CI/CD o en un archivo .env antes de hacer build.');
  process.exit(1);
}

if (isServerKey(anonKey)) {
  console.error('❌  set-env.js: esa es la clave del servidor, no la pública. No se escribió nada.');
  console.error('   Con ella se lee y se borra toda la base sin pasar por la RLS, y este archivo lo baja');
  console.error('   cualquier visitante. Usa la que empieza con sb_publishable_ (o la "anon").');
  console.error('   Panel de Supabase → Settings → API Keys. Si ya salió en un build, cámbiala ahí.');
  process.exit(1);
}

const content = `export const environment = {
  production: true,
  supabase: {
    url: '${url}',
    anonKey: '${anonKey}',
  },
};
`;

fs.writeFileSync(envProdPath, content, 'utf8');
console.log('✅  environment.prod.ts configurado correctamente.');
console.log('   SUPABASE_URL:', url);
console.log('   Clave pública:', anonKey.slice(0, 18) + '...');
