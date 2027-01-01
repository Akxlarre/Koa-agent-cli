#!/usr/bin/env node
/**
 * pre-write-guard.test.js — Contract tests del hook principal
 *
 * Verifica que el ARCHITECT GUARD bloquee correctamente cada regla.
 * Usa node:test nativo (Node 18+) y child_process para simular el hook.
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { enKoa } = require('./en-koa.js');

const HOOK = path.resolve(__dirname, '..', 'hooks', 'pre-write-guard.js');

let sessionCounter = 0;

/**
 * Ejecuta el hook con un payload simulado.
 *
 * Cada llamada usa un session_id unico para que el dedup de Context Injection
 * y el Circuit Breaker no arrastren estado entre tests.
 *
 * Migrado en la tanda 3: el session_id va en el PAYLOAD, no en una variable de
 * entorno, y el discovery flag vive en el proyecto, no en TMPDIR (HUE-002). El
 * fixture usa lib/session.js para escribirlo, o sea el mismo contrato que lee
 * el hook — si el formato cambia, el test se entera.
 *
 * Por defecto se pre-crea el flag de descubrimiento: las capas del hook corren
 * en orden y el Discovery Gate (capa 2) bloquearia antes de llegar al Architect
 * Guard (capa 3), haciendo intesteable todo lo que va despues. Los tests que
 * quieren verificar el Gate en si pasan { discovered: false }.
 *
 * @param {object} input - { tool_name, tool_input: { file_path, content|new_string } }
 * @param {{ discovered?: boolean }} [opts]
 * @returns {{ exitCode: number, stdout: string, stderr: string, sessionId: string }}
 */
/** Deja el discovery flag donde el hook lo busca, usando su mismo modulo. */
/** Proyectos temporales creados por los helpers, para borrarlos al final. */
const proyectosTemp = [];

function sembrarDescubrimiento(payload, linea = 'READ | indices/COMPONENTS.md') {
  const session = require(path.resolve(__dirname, '..', 'hooks', 'lib', 'session.js'));
  session.appendState(payload, 'discovery.flag', `${new Date().toISOString()} | ${linea}`);
}

/** Corre el hook con un flag sembrado a mano, para probar QUÉ satisface al Gate. */
function runHookConFlag(input, linea) {
  const proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-pwg-gate-'));
  proyectosTemp.push(proyecto);
  const payload = { ...input, session_id: `gate-${Date.now()}-${sessionCounter++}`, cwd: proyecto };
  if (linea) sembrarDescubrimiento(payload, linea);

  const r = spawnSync('node', [HOOK], { input: JSON.stringify(payload), encoding: 'utf8', cwd: proyecto });
  return { exitCode: r.status, stderr: r.stderr || '' };
}

function runHook(input, opts = {}) {
  const { discovered = true } = opts;
  const sessionId = `test-session-${Date.now()}-${sessionCounter++}`;
  const proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-pwg-'));
  proyectosTemp.push(proyecto);
  const payload = { ...input, session_id: sessionId, cwd: proyecto };

  if (discovered) {
    sembrarDescubrimiento(payload);
  }

  const result = spawnSync('node', [HOOK], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    cwd: proyecto,
  });
  return {
    exitCode: result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    sessionId
  };
}

/**
 * Ejecuta el hook una vez por entrada reusando la MISMA sesion — necesario para
 * probar el Circuit Breaker, que cuenta bloqueos identicos por sesion.
 */
function runHookSeries(inputs) {
  const sessionId = `test-breaker-${Date.now()}-${sessionCounter++}`;
  const proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-pwg-brk-'));
  proyectosTemp.push(proyecto);
  sembrarDescubrimiento({ ...inputs[0], session_id: sessionId, cwd: proyecto });

  return inputs.map((input) => {
    const result = spawnSync('node', [HOOK], {
      input: JSON.stringify({ ...input, session_id: sessionId, cwd: proyecto }),
      encoding: 'utf8',
      cwd: proyecto,
    });
    return { exitCode: result.status, stderr: result.stderr || '' };
  });
}

/** La misma escritura, N veces. */
function runHookRepeated(input, times) {
  return runHookSeries(Array(times).fill(input));
}

function makeInput(filePath, content, toolName = 'Write') {
  return {
    tool_name: toolName,
    tool_input: { file_path: filePath, content, new_string: content }
  };
}

// ─── Lo que controla al agente ──────────────────────────────────────────────
describe('LO QUE CONTROLA AL AGENTE — no se frena acá', () => {
  // Un proyecto cambia sus hooks y su linter de verdad. Por los hooks y settings.json pregunta
  // `permissions.ask` (settings.test.js); lo que el linter deja de marcar lo informa controles.test.js.
  for (const archivo of ['.claude/hooks/pre-write-guard.js', '.claude/settings.json', 'scripts/architect.js', 'scripts/lib/dates.js']) {
    test(`deja escribir ${archivo}`, () => {
      const r = runHook(makeInput(`/project/${archivo}`, 'const x = 1'));
      assert.equal(r.exitCode, 0, r.stderr);
    });
  }
});

// ─── ARCHITECT GUARD tests ──────────────────────────────────────────────────
describe('ARCHITECT GUARD — Angular', () => {
  const featurePath = '/project/src/app/features/dashboard/dashboard.component.ts';
  const sharedPath = '/project/src/app/shared/components/kpi-card/kpi-card.component.ts';
  const htmlPath = '/project/src/app/features/dashboard/dashboard.component.html';

  test('bloquea *ngIf en template TypeScript', () => {
    const r = runHook(makeInput(featurePath, 'template: `<div *ngIf="cond">x</div>`'));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('ngIf'));
  });

  test('permite @if en template TypeScript', () => {
    const r = runHook(makeInput(featurePath, 'template: `@if (cond) { <div>x</div> }`'));
    // No debe bloquear por ngIf (puede bloquear por OnPush si no lo tiene)
    assert.ok(r.exitCode !== 2 || !r.stderr.includes('ngIf'));
  });

  test('bloquea @Input() decorator', () => {
    const r = runHook(makeInput(featurePath, '@Input() public value: string;'));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('@Input'));
  });

  test('bloquea @Output() decorator', () => {
    const r = runHook(makeInput(featurePath, '@Output() public changed = new EventEmitter();'));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('@Output'));
  });

  test('bloquea un color de la paleta de Tailwind y dice cuál encontró', () => {
    const r = runHook(makeInput(featurePath, '<div class="text-red-500 bg-blue-200">x</div>'));
    assert.equal(r.exitCode, 2);
    assert.match(r.stderr, /\[ARCH-08\]/);
    assert.match(r.stderr, /Encontrado: text-red-500, bg-blue-200/);
  });

  // `text-gray-500` es el ejemplo de lo prohibido en architecture.md y visual-tokens.md, y pasaba.
  test('bloquea los grises, en una pantalla y en SCSS', () => {
    const pantalla = runHook(makeInput(featurePath, '<p class="text-xs text-gray-500 uppercase">Usuarios</p>'));
    assert.equal(pantalla.exitCode, 2);
    assert.match(pantalla.stderr, /\[ARCH-08\]/);

    const estilos = runHook(makeInput('/project/src/app/features/x/x.component.scss', '.a { @apply bg-slate-50; }'));
    assert.equal(estilos.exitCode, 2);
    assert.match(estilos.stderr, /\[ARCH-08\]/);
  });

  test('bloquea inject de Facade en Dumb component (shared/)', () => {
    const r = runHook(makeInput(sharedPath,
      'readonly facade = inject(AuthFacade); template: `<div>x</div>`',
      'Write'
    ));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('Dumb') || r.stderr.includes('Facade'));
  });

  test('LayoutDrawerFacadeService en shared/ es plomería de UI, no un Facade de dominio', () => {
    const r = runHook(makeInput(sharedPath,
      'private readonly drawer = inject(LayoutDrawerFacadeService); template: `<div>x</div>`',
      'Write'
    ));
    assert.equal(r.exitCode, 0, r.stderr);
  });

  test('un organismo declarado en el allowlist puede inyectar su Facade (ARCH-44)', () => {
    const proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-pwg-org-'));
    proyectosTemp.push(proyecto);
    const rel = 'src/app/shared/components/item-drawer/item-drawer.component.ts';
    fs.mkdirSync(path.join(proyecto, 'scripts', 'lib'), { recursive: true });
    fs.writeFileSync(path.join(proyecto, 'scripts', 'lib', 'shared-organisms.allowlist.json'),
      JSON.stringify({ organisms: { [rel]: { facade: 'ItemsFacade', why: 'se abre por open()' } } }));
    const correr = (archivo) => {
      const payload = {
        ...makeInput(path.join(proyecto, archivo), 'readonly f = inject(ItemsFacade); template: `<p>x</p>`', 'Write'),
        session_id: `org-${Date.now()}-${sessionCounter++}`, cwd: proyecto,
      };
      sembrarDescubrimiento(payload);
      return spawnSync('node', [HOOK], { input: JSON.stringify(payload), encoding: 'utf8', cwd: proyecto });
    };
    assert.equal(correr(rel).status, 0, 'el organismo declarado pasa');
    assert.equal(correr('src/app/shared/components/otro/otro.component.ts').status, 2, 'el resto sigue siendo Dumb');
  });

  test('bloquea @angular/animations', () => {
    const r = runHook(makeInput(featurePath, "import { animate } from '@angular/animations';"));
    assert.equal(r.exitCode, 2);
  });

  test('bloquea inject(MessageService) en componentes UI', () => {
    const r = runHook(makeInput(featurePath, 'inject(MessageService)'));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('MessageService') || r.stderr.includes('ToastService'));
  });
});

describe('la ruta se mira desde la raíz del proyecto', () => {
  const SERVICIO = `import { createClient } from '@supabase/supabase-js';\nexport class SupabaseService { db = createClient('', ''); }\n`;
  const enProyecto = (rel, { suelta = false } = {}) => {
    const padre = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-pwg-raiz-'));
    proyectosTemp.push(padre);
    const proyecto = path.join(padre, 'shared', 'features', 'miapp');
    fs.mkdirSync(proyecto, { recursive: true });
    const destino = suelta ? rel : path.join(proyecto, rel);
    const payload = { ...makeInput(destino, SERVICIO), session_id: `raiz-${Date.now()}-${sessionCounter++}`, cwd: proyecto };
    sembrarDescubrimiento(payload);
    return spawnSync('node', [HOOK], { input: JSON.stringify(payload), encoding: 'utf8', cwd: proyecto });
  };

  test('un proyecto guardado en una carpeta `shared/` no tiene todo en shared/', () => {
    const r = enProyecto('src/app/core/services/supabase.service.ts');
    assert.equal(r.status, 0, r.stderr);
  });

  test('y ahí adentro las reglas siguen frenando, con ruta absoluta o relativa', () => {
    for (const suelta of [false, true]) {
      assert.equal(enProyecto('src/app/shared/components/x/x.ts', { suelta }).status, 2);
    }
  });
});

describe('ARCHITECT GUARD — ARCH-12', () => {
  const facade = '/project/src/app/core/facades/ventas.facade.ts';
  const consultas = {
    'en una línea': "this.supabase.db.from('ventas').select('*');",
    'partida, como la deja Prettier': "const { data } = await this.supabase.db\n      .from('ventas')\n      .select('*');",
    'con client': "await this.supabase.client\n  .from('ventas').select('*');",
    'con encadenamiento opcional': "await this.supabase.db?.from('ventas').select('*');",
  };
  for (const [como, codigo] of Object.entries(consultas)) {
    test(`bloquea la consulta en un Facade: ${como}`, () => {
      const r = runHook(makeInput(facade, codigo));
      assert.equal(r.exitCode, 2);
      assert.match(r.stderr, /ARCH-12/);
    });
  }

  test('deja pasar Array.from y el Repository inyectado', () => {
    const r = runHook(makeInput(facade, "const ids = Array.from(new Set(filas));\nconst filas = await this.repo.findAll();"));
    assert.doesNotMatch(r.stderr, /ARCH-12/);
  });
});

describe('ARCHITECT GUARD — A11Y', () => {
  const htmlPath = '/project/src/app/features/dashboard/dashboard.component.html';

  test('bloquea <app-icon> que no dice si es decorativo', () => {
    const r = runHook(makeInput(htmlPath, '<app-icon name="trash-2" />'));
    assert.equal(r.exitCode, 2);
    assert.match(r.stderr, /A11Y-01/);
  });

  test('permite <app-icon> con aria-label', () => {
    const r = runHook(makeInput(htmlPath, `<app-icon name="trash-2" [attr.aria-label]="'Eliminar'" />`));
    assert.doesNotMatch(r.stderr, /A11Y-01/);
  });

  test('las dos salidas que propone el mensaje desbloquean', () => {
    // Antes proponía `ariaHidden="true"`, que ni desbloqueaba ni compilaba (TS2322).
    const { stderr } = runHook(makeInput(htmlPath, '<app-icon name="trash-2" />'));
    const salidas = stderr.match(/(\[ariaHidden\]="(?:true|false)"(?: ariaLabel="[^"]*")?)/g) ?? [];
    assert.equal(salidas.length, 2, `el mensaje tiene que mostrar dos salidas:\n${stderr}`);
    for (const s of salidas) {
      const r = runHook(makeInput(htmlPath, `<app-icon name="trash-2" ${s} />`));
      assert.equal(r.exitCode, 0, `${s} sigue bloqueado:\n${r.stderr}`);
    }
  });

  test('declararlo semántico sin ponerle nombre sigue bloqueado', () => {
    const r = runHook(makeInput(htmlPath, '<app-icon name="trash-2" [ariaHidden]="false" />'));
    assert.equal(r.exitCode, 2);
  });

  test('HUE-099: también en el template de un .ts, que es donde Koa lo escribe', () => {
    const ts = '/project/src/app/features/v/v.component.ts';
    const comp = (html) => `@Component({ changeDetection: ChangeDetectionStrategy.OnPush, template: \`${html}\` }) export class V {}`;
    const sin = runHook(makeInput(ts, comp('<table class="data-table"></table>')));
    assert.equal(sin.exitCode, 2);
    assert.match(sin.stderr, /A11Y-02/);
    for (const html of ['<table class="data-table" aria-label="Ventas"></table>', '<table class="data-table"><caption>Ventas</caption></table>', '<app-icon name="lock" />']) {
      assert.equal(runHook(makeInput(ts, comp(html))).exitCode, 0, html);
    }
    assert.equal(runHook(makeInput(ts, `/** Ej.: <table class="data-table"> */\n${comp('')}`)).exitCode, 0, 'un comentario no es markup');
    assert.equal(runHook(makeInput(ts.replace('.ts', '.spec.ts'), comp('<table class="data-table"></table>'))).exitCode, 0);
  });

  test('bloquea una .data-table sin nombre, y deja pasar la que lo tiene', () => {
    const tabla = (atributos, dentro = '') => runHook(makeInput(htmlPath, `<table${atributos}>${dentro}</table>`));
    for (const sin of [' class="data-table"', '\n  id="t"\n  class="card data-table data-table--compact"']) {
      const r = tabla(sin);
      assert.equal(r.exitCode, 2, sin);
      assert.ok(r.stderr.includes('A11Y-02'));
    }
    assert.equal(tabla(' class="data-table" aria-label="Facturas"').exitCode, 0);
    assert.equal(tabla(' aria-labelledby="titulo" class="data-table"').exitCode, 0);
    assert.equal(tabla(' class="data-table"', '<caption>Facturas</caption>').exitCode, 0);
  });
});

describe('ARCHITECT GUARD — SQL', () => {
  const migrationPath = '/project/supabase/migrations/20240101000000_auth_create_profiles.sql';

  test('bloquea CREATE TABLE sin RLS', () => {
    const r = runHook(makeInput(migrationPath, 'CREATE TABLE public.users (id uuid PRIMARY KEY);'));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('RLS') || r.stderr.includes('ROW LEVEL SECURITY'));
  });

  test('permite CREATE TABLE con RLS, politica y permisos', () => {
    // Desde SEC-RLS-01, activar RLS ya no alcanza: una tabla con RLS y cero
    // politicas queda inaccesible. Y desde SEC-RLS-04, sin GRANT tampoco se lee.
    const r = runHook(makeInput(migrationPath,
      'CREATE TABLE public.users (id uuid PRIMARY KEY);\n' +
      'ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;\n' +
      'CREATE POLICY "users_select_own" ON public.users FOR SELECT USING (auth.uid() = id);\n' +
      'GRANT SELECT ON TABLE public.users TO authenticated;'
    ));
    assert.notEqual(r.exitCode, 2);
  });
});

describe('ARCHITECT GUARD — ARCH-13', () => {
  test('bloquea edicion manual de supabase.types.ts', () => {
    const r = runHook(makeInput(
      '/project/src/app/core/models/supabase.types.ts',
      'export type Database = {};'
    ));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('ARCH-13') || r.stderr.includes('AUTO-GENERADO'));
  });
});

// ─── CIRCUIT BREAKER tests ────────────────────────────────────────────────
describe('CIRCUIT BREAKER', () => {
  const htmlPath = '/project/src/app/features/dashboard/dashboard.component.html';
  const badContent = '<div *ngIf="cond">x</div>';

  test('avisa del contador a partir del 2do intento identico', () => {
    const runs = runHookRepeated(makeInput(htmlPath, badContent), 2);
    assert.equal(runs[0].exitCode, 2);
    assert.ok(!runs[0].stderr.includes('Intento'), 'el 1er intento no debe mencionar contador');
    assert.ok(runs[1].stderr.includes('Intento 2/3'));
  });

  test('escala a CIRCUIT BREAKER al 3er intento identico', () => {
    const runs = runHookRepeated(makeInput(htmlPath, badContent), 3);
    assert.equal(runs[2].exitCode, 2);
    assert.ok(runs[2].stderr.includes('CIRCUIT BREAKER'));
    assert.ok(runs[2].stderr.includes('DETENTE'));
  });

  test('cambiar un color prohibido por otro es el mismo intento', () => {
    const runs = runHookSeries(['text-gray-500', 'text-slate-500', 'text-zinc-500']
      .map((c) => makeInput(htmlPath, `<p class="${c}">x</p>`)));
    assert.ok(runs[2].stderr.includes('CIRCUIT BREAKER'));
    assert.match(runs[2].stderr, /Encontrado: text-zinc-500/);
  });

  test('el contador es por sesion — otra sesion arranca limpia', () => {
    runHookRepeated(makeInput(htmlPath, badContent), 3);
    const fresh = runHook(makeInput(htmlPath, badContent));
    assert.equal(fresh.exitCode, 2);
    assert.ok(!fresh.stderr.includes('CIRCUIT BREAKER'));
  });

  test('no escala si el codigo es valido (no hay bloqueo que contar)', () => {
    const runs = runHookRepeated(
      makeInput(htmlPath, '@if (cond) { <div>x</div> }'),
      3
    );
    assert.ok(runs.every(r => r.exitCode !== 2));
  });
});

// ─── DISCOVERY GATE tests ─────────────────────────────────────────────────
describe('DISCOVERY GATE', () => {
  const featurePath = '/project/src/app/features/dashboard/dashboard.component.ts';

  test('bloquea escritura en src/app sin haber leido indices', () => {
    const r = runHook(makeInput(featurePath, 'export class X {}'), { discovered: false });
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('DISCOVERY GATE'));
  });

  test('permite pasar del Gate una vez leidos los indices', () => {
    const r = runHook(makeInput(featurePath, 'export class X {}'), { discovered: true });
    assert.ok(!r.stderr.includes('DISCOVERY GATE'));
  });

  // ── HUE-001: el Gate pide INDICES, y comprobaba solo que el flag existiera ──
  const escritura = () => makeInput(featurePath, 'export class X {}');

  test('CERRADO: leer solo context/ ya no levanta el Gate', () => {
    // discovery-tracker escribe el flag ante `indices/` Y ante `context/`. Abrir
    // context/brief.md levantaba un bloqueo cuyo texto dice, literalmente, «lee
    // los indices del proyecto».
    const r = runHookConFlag(escritura(), 'READ | context/brief.md');
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('DISCOVERY GATE'));
  });

  test('un indice si lo levanta, aunque haya context/ antes', () => {
    const proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-pwg-mix-'));
    proyectosTemp.push(proyecto);
    const payload = { ...escritura(), session_id: `mix-${Date.now()}`, cwd: proyecto };
    sembrarDescubrimiento(payload, 'READ | context/brief.md');
    sembrarDescubrimiento(payload, 'READ | indices/SERVICES.md');

    const r = spawnSync('node', [HOOK], { input: JSON.stringify(payload), encoding: 'utf8', cwd: proyecto });
    assert.ok(!(r.stderr || '').includes('DISCOVERY GATE'));
  });

  // ── DUP-004 / ADR-003 §2: el descubrimiento delegado SI cuenta ──
  test('una lectura de discovery-scout levanta el Gate del hilo principal', () => {
    // Estaba ocurriendo sin que nadie lo hubiera decidido, y es la ruta que el
    // propio session-start recomienda. Queda decidido y fijado: si mañana se
    // decide lo contrario, cambia este test, no el comportamiento por accidente.
    const r = runHookConFlag(escritura(), 'SUBAGENT:discovery-scout | indices/SERVICES.md');
    assert.ok(!r.stderr.includes('DISCOVERY GATE'),
      'delegar el descubrimiento es el ahorro de contexto que justifica los subagentes');
  });

  test('pero un subagente leyendo context/ tampoco alcanza', () => {
    const r = runHookConFlag(escritura(), 'SUBAGENT:discovery-scout | context/domain.md');
    assert.equal(r.exitCode, 2);
  });

  test('el flag registra quien descubrio: el origen esta en la linea', () => {
    // Sin el origen, ninguna de las dos decisiones de arriba se puede tomar.
    const tracker = fs.readFileSync(
      path.resolve(__dirname, '..', 'hooks', 'discovery-tracker.js'), 'utf-8');
    assert.match(tracker, /SUBAGENT:\$\{input\.agent_type\}/);
  });
});

// ─── RLS / migraciones SQL ────────────────────────────────────────────────
describe('ARCHITECT GUARD — RLS en migraciones', () => {
  const mig = '/project/supabase/migrations/20250101000000_pedidos_create.sql';
  const table = 'CREATE TABLE public.pedidos (id uuid);\nGRANT SELECT ON TABLE public.pedidos TO authenticated;\n';
  const rls = 'ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;\n';

  test('bloquea CREATE TABLE sin RLS', () => {
    const r = runHook(makeInput(mig, table));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('ROW LEVEL SECURITY'));
  });

  test('[SEC-RLS-01] bloquea RLS activado sin ninguna politica', () => {
    const r = runHook(makeInput(mig, table + rls));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('SEC-RLS-01'));
    assert.ok(r.stderr.includes('inaccesible'), 'debe explicar que el efecto es denegar todo');
  });

  test('permite tabla con RLS y politica acotada', () => {
    const sql = table + rls +
      'CREATE POLICY "pedidos_select_own" ON public.pedidos FOR SELECT USING (auth.uid() = user_id);\n';
    const r = runHook(makeInput(mig, sql));
    assert.notEqual(r.exitCode, 2);
  });

  test('acepta DROP POLICY IF EXISTS antes de crearla (CREATE POLICY no admite IF NOT EXISTS)', () => {
    const sql = table + rls +
      'DROP POLICY IF EXISTS "p" ON public.pedidos;\n' +
      'CREATE POLICY "p" ON public.pedidos FOR SELECT USING (auth.uid() = user_id);\n';
    const r = runHook(makeInput(mig, sql));
    assert.notEqual(r.exitCode, 2);
  });

  test('no exige politicas en una migracion que no crea tablas', () => {
    // Agregar politicas a una tabla existente es un cambio valido por si solo.
    const r = runHook(makeInput(
      '/project/supabase/migrations/20250101000001_pedidos_rls.sql',
      'CREATE POLICY "p2" ON public.pedidos FOR SELECT USING (auth.uid() = user_id);\n',
    ));
    assert.notEqual(r.exitCode, 2);
  });
});

describe('ARCHITECT GUARD — politicas RLS permisivas', () => {
  const mig = '/project/supabase/migrations/20250101000000_pedidos_create.sql';
  const base = 'CREATE TABLE public.pedidos (id uuid);\nALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;\n' +
    'GRANT SELECT ON TABLE public.pedidos TO authenticated;\n';

  const blocked = ['ALL', 'UPDATE', 'DELETE', 'INSERT'];
  for (const cmd of blocked) {
    test(`[SEC-RLS-02] bloquea FOR ${cmd} con USING (true)`, () => {
      const r = runHook(makeInput(mig, base + `CREATE POLICY "p" ON public.pedidos FOR ${cmd} USING (true);\n`));
      assert.equal(r.exitCode, 2);
      assert.ok(r.stderr.includes('SEC-RLS-02'));
      assert.ok(r.stderr.includes(`FOR ${cmd}`));
    });
  }

  test('permite FOR SELECT con USING (true) — tabla de catalogo publica', () => {
    const r = runHook(makeInput(mig, base + 'CREATE POLICY "p" ON public.pedidos FOR SELECT USING (true);\n'));
    assert.notEqual(r.exitCode, 2);
  });

  test('bloquea una politica sin clausula FOR (Postgres asume ALL)', () => {
    const r = runHook(makeInput(mig, base + 'CREATE POLICY "p" ON public.pedidos USING (true);\n'));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('SEC-RLS-02'));
  });

  test('permite WITH CHECK (false) — insercion solo via trigger', () => {
    const r = runHook(makeInput(mig, base + 'CREATE POLICY "p" ON public.pedidos FOR INSERT WITH CHECK (false);\n'));
    assert.notEqual(r.exitCode, 2);
  });

  test('bloquea WITH CHECK (true) en una escritura', () => {
    const r = runHook(makeInput(mig, base + 'CREATE POLICY "p" ON public.pedidos FOR INSERT WITH CHECK (true);\n'));
    assert.equal(r.exitCode, 2);
    assert.ok(r.stderr.includes('SEC-RLS-02'));
  });

  test('las migraciones que envia el blueprint pasan el guard', { skip: !enKoa }, () => {
    // Regresion: si un check nuevo rompe las migraciones propias, el proyecto
    // generado arranca bloqueado.
    const migDir = path.resolve(__dirname, '..', '..', 'supabase', 'migrations');
    const files = fs.readdirSync(migDir).filter(f => f.endsWith('.sql'));
    assert.ok(files.length > 0, 'deberia haber migraciones que verificar');
    for (const f of files) {
      const sql = fs.readFileSync(path.join(migDir, f), 'utf-8');
      const r = runHook(makeInput(`/project/supabase/migrations/${f}`, sql));
      assert.notEqual(r.exitCode, 2, `${f} quedo bloqueada: ${r.stderr}`);
    }
  });
});
