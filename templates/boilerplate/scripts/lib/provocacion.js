/**
 * Provocación de reglas — ¿cada regla del linter puede fallar?
 *
 * `rule-wiring.js` ya comprueba que toda regla registrada esté **cableada**: que
 * exista código que la reporte. Esto es el paso siguiente y es distinto: que ese
 * código, puesto delante de una violación real, efectivamente dispare.
 *
 * La diferencia no es teórica. ARCH-26 vivió con su detector escrito, sus tests
 * en verde y ningún llamador — pasaba el cableado por otro camino y no auditaba
 * nada. Una regla que nunca se pudo hacer fallar es decoración: da la sensación
 * de estar protegido, que es peor que saberse desprotegido.
 *
 * El mecanismo es un sandbox: se arma un proyecto mínimo con UN archivo que
 * viola la regla, se corre el linter con `cwd` ahí, y se exige que su salida
 * nombre la regla. El linter no necesita cambios — ya lee de `process.cwd()`.
 *
 * Las reglas sin fixture no hacen fallar esto: quedan en un baseline que **sólo
 * puede achicarse**. Exigir 25 fixtures el primer día garantizaría que alguien
 * desactive el chequeo entero.
 */

/** Las SEC-RLS-04 a 07 rigen desde que el proyecto declara `sqlPermissions.after`. */
const CON_PERMISOS = {
  ruta: 'scripts/lib/qa-guardrails.allowlist.json',
  contenido: `{ "sqlPermissions": { "after": "" } }\n`,
};

/**
 * Un fixture es el archivo más chico que viola la regla.
 *
 * Chico a propósito: si un fixture viola tres reglas, no se sabe cuál disparó, y
 * el día que una se rompa las otras dos la tapan.
 *
 * `ruta` es relativa a la raíz del sandbox. Algunas reglas no se pueden violar
 * con un archivo solo —ARCH-11 compara el uso de una clase contra el `@theme`,
 * que vive en otro archivo—, así que un fixture puede declarar `archivos: []`
 * en vez de `ruta`/`contenido`. `archivosDe()` normaliza las dos formas.
 */
export const FIXTURES = {
  'ARCH-01': {
    ruta: 'src/app/features/fixture.component.ts',
    contenido: `import { ChangeDetectionStrategy, Component } from '@angular/core';
import { createClient } from '@supabase/supabase-js';

@Component({
  selector: 'app-fixture',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>x</p>',
})
export class FixtureComponent {
  // Supabase en la UI: eso es lo que ARCH-01 prohíbe.
  private cliente = createClient('http://x', 'y');
}
`,
  },

  'ARCH-04': {
    ruta: 'src/app/features/fixture.component.ts',
    contenido: `import { Component } from '@angular/core';

// Sin changeDetection: OnPush.
@Component({
  selector: 'app-fixture',
  standalone: true,
  template: '<p>x</p>',
})
export class FixtureComponent {}
`,
  },

  'ARCH-03': {
    // Lógica core sin su .spec.ts al lado.
    ruta: 'src/app/core/services/fixture.service.ts',
    contenido: `import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class FixtureService {
  hacerAlgo(): number { return 1; }
}
`,
  },

  'ARCH-05': {
    ruta: 'src/app/features/fixture.component.ts',
    contenido: `import { ChangeDetectionStrategy, Component } from '@angular/core';
import { trigger } from '@angular/animations';

@Component({
  selector: 'app-fixture',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [trigger('x', [])],
  template: '<p>x</p>',
})
export class FixtureComponent {}
`,
  },

  // ── Las once que desbloquean el recorte de visual-system.md (ADR-005 §1) ────
  //
  // No están acá por ser las más fáciles. Son las once cuya prosa en
  // `rules/visual-system.md` querríamos cambiar por el mensaje de error del
  // linter — 4.854 chars que se inyectan en cada edición de un template. Ese
  // cambio no se puede hacer mientras la detección no esté probada: cambiar
  // prevención por detección sin probar la detección apaga el guardrail y deja
  // la sensación de que sigue ahí.

  'ARCH-11': {
    // La clase muerta y el @theme que la desmiente viven en archivos distintos:
    // `brand-weak` no es un token, y `brand` sí es vocabulario del DS — que es
    // justo lo que hace que la clase parezca válida al leerla.
    archivos: [
      {
        ruta: 'src/tailwind.css',
        contenido: `@theme {\n  --color-brand-strong: #123456;\n}\n`,
      },
      {
        ruta: 'src/app/features/fixture.html',
        contenido: `<p class="text-brand-weak">Tailwind no genera CSS para esta clase.</p>\n`,
      },
    ],
  },

  'ARCH-15': {
    // rounded-full + micro-texto + padding horizontal: un badge recompuesto.
    ruta: 'src/app/features/fixture.html',
    contenido: `<span class="rounded-full text-xs px-2">Activo</span>\n`,
  },

  'ARCH-16': {
    // px- sobre un .btn-*: mutila el contrato de tamaño del componente.
    ruta: 'src/app/features/fixture.html',
    contenido: `<button class="btn-primary px-4">Guardar</button>\n`,
  },

  'ARCH-17': {
    ruta: 'src/app/features/fixture.html',
    contenido: `<p class="text-[13px]">Fuera de la escala tipográfica.</p>\n`,
  },

  'ARCH-19': {
    // El cluster del overline escrito a mano, en vez de .micro-label.
    ruta: 'src/app/features/fixture.html',
    contenido: `<p class="uppercase text-text-muted text-xs">Resumen</p>\n`,
  },

  'ARCH-18': {
    // Alias bare dentro del propio @theme: resucita una clase declarada muerta.
    ruta: 'src/tailwind.css',
    contenido: `@theme {\n  --color-brand: #123456;\n  --color-secondary: var(--text-secondary);\n}\n`,
  },

  'ARCH-22': {
    // `.grid` es también una utilidad nativa de Tailwind: las dos reglas se
    // suman en vez de reemplazarse. Es el caso de `.overline`.
    // Los dos bloques de tema van para no hacer hablar a ARCH-25, que avisa si faltan.
    ruta: 'src/styles/tokens/_variables.scss',
    contenido: `:root {\n  --bg-base: #ffffff;\n}\n\n[data-mode='dark'] {\n  --bg-base: #111111;\n}\n\n.grid {\n  display: block;\n}\n`,
  },

  'ARCH-23': {
    // En un grid --fill-screen toda celda ocupa UNA fila; .bento-hero ocupa dos.
    ruta: 'src/app/features/fixture.html',
    contenido: `<div class="bento-grid--fill-screen">\n  <div class="bento-hero">Desborda el template explícito.</div>\n</div>\n`,
  },

  'ARCH-24': {
    // Borde + fondo + padding + radio sobre un campo: .field-input a mano.
    ruta: 'src/app/features/fixture.html',
    contenido: `<input class="border-divider bg-surface px-3 rounded-lg">\n`,
  },

  'ARCH-50': {
    // Blanco opaco: en modo oscuro queda el texto claro del tema sobre blanco.
    ruta: 'src/app/features/fixture.html',
    contenido: `<p class="bg-white">x</p>\n`,
  },

  'ARCH-53': {
    // Fondo + borde + radio de una card, sin la clase .card.
    ruta: 'src/app/features/fixture.html',
    contenido: `<div class="rounded-lg border border-border-subtle bg-surface p-4">x</div>\n`,
  },

  'ARCH-25': {
    // #cccccc sobre #ffffff da 1.61:1, contra el mínimo AA de 4.5.
    // El tema oscuro tiene que existir aunque no aporte: el parser exige los dos
    // bloques y sin el segundo la regla no corre: avisa en vez de fallar.
    // Comillas simples porque así deja el archivo el formateador (HUE-041).
    ruta: 'src/styles/tokens/_variables.scss',
    contenido: `:root {\n  --bg-base: #ffffff;\n  --text-primary: #cccccc;\n}\n\n[data-mode='dark'] {\n  --bg-base: #111111;\n}\n`,
  },

  'ARCH-26': {
    // --color-base genera `text-base`, que le gana a la utilidad nativa de la
    // escala tipográfica: el texto sale del color del fondo.
    ruta: 'src/tailwind.css',
    contenido: `@theme {\n  --color-brand: #123456;\n  --color-base: #ffffff;\n}\n`,
  },

  'ARCH-32': {
    // El "hoy" en UTC: desde las 19:00–21:00 en América ya es mañana. Un util y no
    // un service, para no hacer hablar a ARCH-03 por el spec que falta.
    ruta: 'src/app/core/utils/fixture.utils.ts',
    contenido: `export function hoy(): string {\n  return new Date().toISOString().slice(0, 10);\n}\n`,
  },

  'ARCH-34': {
    // El token es shorthand (lleva duración) y la utilidad transition-[var()] lo
    // escribe en transition-property: el navegador cae a \`all\`.
    archivos: [
      {
        ruta: 'src/styles/tokens/_variables.scss',
        contenido: `:root {\n  --transition-color: color 150ms ease;\n}\n\n[data-mode='dark'] {\n  --bg-base: #111111;\n}\n`,
      },
      {
        ruta: 'src/app/features/fixture.html',
        contenido: `<a class="transition-[var(--transition-color)]">x</a>\n`,
      },
    ],
  },

  'ARCH-33': {
    // CURRENT_DATE usa la zona de la sesión, que en Supabase es UTC. Sin CREATE
    // TABLE, para que las SEC-RLS no tengan nada que decir.
    ruta: 'supabase/migrations/001_fixture.sql',
    contenido: `SELECT CURRENT_DATE;\n`,
  },

  // ── Las tres de seguridad ──────────────────────────────────────────────────
  //
  // Se agregaron al linter después de que se generara el baseline, así que
  // entraron por la puerta que el propio provocador vigila: «regla nueva sin
  // fixture». Eso hacía fallar la corrida entera — el chequeo estaba en rojo y
  // lo que reportaba era cierto. Son, además, las tres reglas cuyo silencio
  // cuesta más caro: una tabla sin RLS es lectura pública.

  'SEC-RLS-03': {
    ruta: 'supabase/migrations/001_fixture.sql',
    contenido: `CREATE TABLE public.notas (\n  id uuid PRIMARY KEY\n);\n`,
  },

  'SEC-RLS-01': {
    // RLS activado y ninguna política: la tabla queda inaccesible para todos, que
    // es distinto de insegura — y también es un error.
    ruta: 'supabase/migrations/001_fixture.sql',
    contenido: `CREATE TABLE public.notas (\n  id uuid PRIMARY KEY\n);\n\nALTER TABLE public.notas ENABLE ROW LEVEL SECURITY;\n`,
  },

  'SEC-RLS-02': {
    // `USING (true)` en un FOR UPDATE: cualquiera edita la fila de cualquiera.
    ruta: 'supabase/migrations/001_fixture.sql',
    contenido: `CREATE TABLE public.notas (\n  id uuid PRIMARY KEY,\n  user_id uuid NOT NULL\n);\n\nALTER TABLE public.notas ENABLE ROW LEVEL SECURITY;\n\nCREATE POLICY notas_write ON public.notas\n  FOR UPDATE USING (true);\n`,
  },

  // Las cuatro de permisos rigen con `sqlPermissions.after` declarado: cada fixture lo
  // declara, y cierra lo que las otras tres pedirían.

  'SEC-RLS-04': {
    // RLS y política en orden, y ningún GRANT: en un proyecto nuevo de Supabase, 42501.
    archivos: [
      CON_PERMISOS,
      {
        ruta: 'supabase/migrations/20250101000000_fixture.sql',
        contenido: `CREATE TABLE public.notas (\n  id uuid PRIMARY KEY,\n  user_id uuid NOT NULL\n);\n\nALTER TABLE public.notas ENABLE ROW LEVEL SECURITY;\n\nCREATE POLICY notas_read ON public.notas\n  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);\n`,
      },
    ],
  },

  'SEC-RLS-05': {
    archivos: [
      CON_PERMISOS,
      {
        ruta: 'supabase/migrations/20250101000000_fixture.sql',
        contenido: `CREATE FUNCTION private.fixture() RETURNS int LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$;\n`,
      },
    ],
  },

  'SEC-RLS-06': {
    // Darle permiso a quien inició sesión no se lo quita a los demás.
    archivos: [
      CON_PERMISOS,
      {
        ruta: 'supabase/migrations/20250101000000_fixture.sql',
        contenido: `CREATE FUNCTION public.fixture() RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n\nGRANT EXECUTE ON FUNCTION public.fixture() TO authenticated;\n`,
      },
    ],
  },

  'SEC-RLS-07': {
    archivos: [
      CON_PERMISOS,
      {
        ruta: 'supabase/migrations/20250101000000_fixture.sql',
        contenido: `CREATE VIEW public.resumen AS SELECT 1 AS total;\n\nGRANT SELECT ON public.resumen TO authenticated;\n`,
      },
    ],
  },

  'ARCH-49': {
    // El canal dice SUBSCRIBED y no recibe nada: la tabla no está en la publicación.
    archivos: [
      { ruta: 'supabase/migrations/20250101000000_fixture.sql', contenido: `SELECT 1;\n` },
      {
        ruta: 'src/app/core/repositories/fixture.repository.ts',
        contenido: `export const escuchar = (canal: Canal, alCambiar: () => void) =>\n  canal.on('postgres_changes', { event: '*', schema: 'public', table: 'notas' }, alCambiar);\n`,
      },
    ],
  },

  'ARCH-02': {
    // Un componente vista inyectando un *Service directo. Los de pantalla (animar,
    // avisar, preguntar) están en la allowlist y `*FacadeService` queda fuera por
    // sufijo: el fixture usa un nombre que no es ninguno de los dos.
    ruta: 'src/app/features/fixture.component.ts',
    contenido: `import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PedidosService } from '@core/services/pedidos.service';

@Component({
  selector: 'app-fixture',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>x</p>',
})
export class FixtureComponent {
  private readonly pedidos = inject(PedidosService);
}
`,
  },

  'ARCH-06': {
    // *ngIf en un template. La sintaxis vieja compila igual: nada la delata.
    ruta: 'src/app/features/fixture.component.html',
    contenido: `<div *ngIf="visible">contenido</div>\n`,
  },

  'ARCH-07': {
    // @keyframes en el .scss de un componente.
    //
    // La ruta importa y no es intercambiable: el linter recorre
    // `src/app/{features,shared,core,layout}`, y `src/styles/` —la capa de
    // motion del design system— queda FUERA a propósito. Ahí viven
    // `_animations.scss`, las view transitions (que no se pueden hacer con
    // GSAP) y los overrides de PrimeNG: siete `@keyframes` curados que esta
    // regla no debe tocar. Lo que prohíbe es la animación ad-hoc en un
    // componente, que es lo que GsapAnimationsService existe para reemplazar.
    //
    // Un fixture en `src/styles/` no dispara. No lo muevas ahí «para que sea
    // más representativo»: estarías provocando un hueco que es una decisión.
    //
    // `stack.gsap` viene en true por defecto; el blueprint.json va igual para
    // que el fixture no dependa de ese default.
    archivos: [
      { ruta: 'blueprint.json', contenido: `{ "stack": { "gsap": true } }\n` },
      {
        ruta: 'src/app/features/fixture.component.scss',
        contenido: `@keyframes aparecer {\n  from { opacity: 0; }\n  to { opacity: 1; }\n}\n`,
      },
    ],
  },

  'ARCH-08': {
    // Un gris de la paleta de Tailwind: el ejemplo de lo prohibido en las guías, que
    // durante varias versiones no frenó nadie (HUE-064).
    ruta: 'src/app/features/fixture.component.html',
    contenido: `<p class="text-gray-500">sin datos</p>\n`,
  },

  'ARCH-10': {
    // Seis inject() en una Facade: el límite es cinco.
    ruta: 'src/app/core/facades/fixture.facade.ts',
    contenido: `import { Injectable, inject } from '@angular/core';
import { A } from './a';
import { B } from './b';
import { C } from './c';
import { D } from './d';
import { E } from './e';
import { F } from './f';

@Injectable({ providedIn: 'root' })
export class FixtureFacade {
  private readonly a = inject(A);
  private readonly b = inject(B);
  private readonly c = inject(C);
  private readonly d = inject(D);
  private readonly e = inject(E);
  private readonly f = inject(F);
}
`,
  },

  'A11Y-03': {
    // Botón cuyo único contenido es un icono, sin aria-label: para un lector de
    // pantalla es un botón sin nombre.
    ruta: 'src/app/features/fixture.component.html',
    contenido: `<button (click)="borrar()"><app-icon name="trash" /></button>\n`,
  },

  'ICON-01': {
    // Icono usado en un template y ausente del pick() de app.config: lucide no
    // rompe el build, lanza en runtime cuando alguien abre esa pantalla.
    //
    // El icono NO va dentro de un botón, a propósito: ahí dispararía también
    // A11Y-03 y el fixture dejaría de identificar qué regla habló.
    archivos: [
      {
        ruta: 'src/app/features/fixture.component.html',
        contenido: `<span class="inline-flex"><app-icon name="rocket" /></span>\n`,
      },
      {
        ruta: 'src/app/app.config.ts',
        contenido: `import { ApplicationConfig } from '@angular/core';
import { Home } from 'lucide-angular';

export const appConfig: ApplicationConfig = {
  providers: [LucideAngularModule.pick({ Home })],
};
`,
      },
    ],
  },

  'ARCH-21': {
    // Clase del sistema bento definida en el SCSS y ausente del allowlist: el
    // grid crece por acumulación si nadie la aprueba a mano.
    archivos: [
      {
        ruta: 'src/styles/layout/_bento-grid.scss',
        contenido: `.bento-grid { display: grid; }\n.bento-inventada { grid-column: span 2; }\n`,
      },
      {
        ruta: 'scripts/lib/bento-classes.allowlist.json',
        contenido: `{ "classes": ["bento-grid"] }\n`,
      },
    ],
  },

  'ARCH-35': {
    // La regla se corrigió en .claude/ y la copia de Antigravity quedó vieja: ese
    // agente sigue trabajando con la versión rota y ningún otro chequeo lo nota.
    archivos: [
      { ruta: '.claude/rules/fixture.md', contenido: `# Regla\n\nVersión corregida.\n` },
      { ruta: '.agents/rules/fixture.md', contenido: `---\ntrigger: always_on\n---\n\n# Regla\n\nVersión vieja.\n` },
      { ruta: '.agents/scripts/antigravity-bridge.cjs', contenido: `// Sin el puente de Koa, .agents/ es de otra herramienta.\n` },
    ],
  },

  'ARCH-36': {
    // Una contraseña de prueba copiada en una guía: la cuenta existe. El valor se
    // arma por partes para que este archivo no sea, él mismo, el hallazgo.
    ruta: 'docs/fixture.md',
    contenido: `# Acceso de prueba\n\nContraseña: \`${['Demo', '2024', 'x'].join('')}\`\n`,
  },

  'ARCH-37': {
    // Un test desactivado sin línea base: no protege nada y nadie se entera.
    ruta: 'src/app/core/utils/fixture.utils.spec.ts',
    contenido: `import { describe, it, expect } from 'vitest';\n\ndescribe.skip('fixture', () => {\n  it('suma', () => expect(1 + 1).toBe(2));\n});\n`,
  },

  'ARCH-38': {
    // Edge function sin guard de _shared/: con la clave de servicio, la RLS no la frena.
    ruta: 'supabase/functions/fixture/index.ts',
    contenido: `import { cors } from '../_shared/cors.ts';\n\nDeno.serve(() => new Response('ok', { headers: cors }));\n`,
  },

  'ARCH-54': {
    // El rol leído de un token que nadie verificó: lo arma cualquiera.
    ruta: 'supabase/functions/_shared/fixture-auth.ts',
    contenido: `export const rolDe = (token: string) => JSON.parse(atob(token.split('.')[1])).role;\n`,
  },

  'ARCH-55': {
    // Firma el archivo que le piden. El `startsWith` no alcanza: `mias/../ajenas/x` lo pasa.
    ruta: 'supabase/functions/fixture/index.ts',
    contenido: `import { withSupabase } from 'npm:@supabase/server@1';

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    const { ruta } = await req.json();
    if (!ruta.startsWith('mias/')) return new Response(null, { status: 403 });
    return Response.json(await ctx.supabaseAdmin.storage.from('documentos').createSignedUrl(ruta, 60));
  }),
};
`,
  },

  'ARCH-39': {
    // Una función SECURITY DEFINER nueva y ningún test SQL que la nombre.
    archivos: [
      {
        ruta: 'scripts/lib/qa-guardrails.allowlist.json',
        contenido: `{ "permissionMigrations": { "after": "20240101000001" } }\n`,
      },
      {
        ruta: 'supabase/migrations/20250101000000_fixture.sql',
        contenido: `CREATE FUNCTION public.fixture() RETURNS int LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$;\n`,
      },
    ],
  },

  'ARCH-40': {
    // Dos migraciones con la misma versión: la CLI aplica una y salta la otra.
    archivos: [
      { ruta: 'supabase/migrations/20250101000000_a.sql', contenido: `SELECT 1;\n` },
      { ruta: 'supabase/migrations/20250101000000_b.sql', contenido: `SELECT 2;\n` },
    ],
  },

  'ARCH-41': {
    // DROP COLUMN en el mismo release: volver atrás el front no devuelve la columna.
    archivos: [
      {
        ruta: 'scripts/lib/qa-guardrails.allowlist.json',
        contenido: `{ "destructiveMigrations": { "after": "20240101000001" } }\n`,
      },
      {
        ruta: 'supabase/migrations/20250101000000_fixture.sql',
        contenido: `ALTER TABLE public.items DROP COLUMN legacy;\n`,
      },
    ],
  },

  'ARCH-42': {
    // El Facade lee la señal de alcance y no declara queryKey(). Lleva su spec
    // para no hacer hablar a ARCH-03.
    archivos: [
      {
        ruta: 'scripts/lib/qa-guardrails.allowlist.json',
        contenido: `{ "facades": { "scopeSignals": ["activeWorkspaceId"] } }\n`,
      },
      {
        ruta: 'src/app/core/facades/fixture.facade.ts',
        contenido: `export class FixtureFacade {\n  async load(): Promise<void> {\n    const id = this.ctx.activeWorkspaceId();\n    this.items.set(await this.repo.list(id));\n  }\n}\n`,
      },
      { ruta: 'src/app/core/facades/fixture.facade.spec.ts', contenido: `// spec\n` },
    ],
  },

  'ARCH-43': {
    // initialize() propio sin _initialized ni refreshSilently: cada re-visita,
    // skeleton otra vez.
    archivos: [
      {
        ruta: 'src/app/core/facades/fixture.facade.ts',
        contenido: `export class FixtureFacade {\n  async initialize(): Promise<void> {\n    this.items.set(await this.repo.list());\n  }\n}\n`,
      },
      { ruta: 'src/app/core/facades/fixture.facade.spec.ts', contenido: `// spec\n` },
    ],
  },

  'ARCH-44': {
    // Un Dumb de shared/ inyectando un Facade de dominio, sin declararse organismo.
    ruta: 'src/app/shared/components/fixture/fixture.component.ts',
    contenido: `import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ItemsFacade } from '@core/facades/items.facade';

@Component({
  selector: 'app-fixture',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>x</p>',
})
export class FixtureComponent {
  private readonly facade = inject(ItemsFacade);
}
`,
  },

  'ARCH-45': {
    // El catálogo manda a copiar un archivo que no existe.
    ruta: 'docs/PATTERNS.md',
    contenido: `| Arquetipo | Referencia |\n|---|---|\n| Lista | \`src/app/features/no-existe/no-existe.component.ts\` |\n`,
  },

  'ARCH-46': {
    // Una regla nueva que la tabla de alcance no clasifica.
    archivos: [
      { ruta: '.claude/rules/fixture.md', contenido: `# Regla\n` },
      { ruta: 'docs/HARNESS-SCOPE.md', contenido: `| Pieza | Alcance | Nota |\n|---|---|---|\n` },
    ],
  },

  'ARCH-47': {
    // Con el preset b2b-app, una página con grilla bento que no llena la ventana.
    archivos: [
      { ruta: 'blueprint.json', contenido: `{ "presets": ["b2b-app"] }\n` },
      {
        ruta: 'src/app/features/fixture/fixture.component.html',
        contenido: `<section class="bento-grid">\n  <div class="bento-wide">x</div>\n</section>\n`,
      },
    ],
  },

  'ARCH-48': {
    // Lo que escribió una persona, puesto en el DOM sin pasar por el sanitizador.
    ruta: 'src/app/features/fixture.utils.ts',
    contenido: `export const mostrar = (el: HTMLElement, nota: string) => { el.innerHTML = nota; };\n`,
  },

  'ARCH-51': {
    // Un efecto en un singleton: no se apaga nunca. Lleva su spec para no hacer hablar a ARCH-03.
    archivos: [
      {
        ruta: 'src/app/core/facades/fixture.facade.ts',
        contenido: `export class FixtureFacade {\n  constructor() {\n    effect(() => this.load());\n  }\n}\n`,
      },
      { ruta: 'src/app/core/facades/fixture.facade.spec.ts', contenido: `// spec\n` },
    ],
  },

  'ARCH-52': {
    // Uno por rama: con compact() en true, el contenido no aparece.
    ruta: 'src/app/shared/fixture.html',
    contenido: `@if (compact()) { <p><ng-content /></p> } @else { <div><ng-content /></div> }\n`,
  },

  'NAV-01': {
    // El menú apunta a una ruta que no existe: el usuario hace clic y cae en el
    // not-found. Ningún build lo delata porque son dos archivos que no se citan.
    archivos: [
      {
        ruta: 'src/app/app.routes.ts',
        contenido: `import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: 'inicio', loadComponent: () => import('./features/inicio') },
];
`,
      },
      {
        ruta: 'src/app/core/services/menu-config.service.ts',
        contenido: `import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class MenuConfigService {
  readonly items = [
    { label: 'Inicio', routerLink: '/inicio' },
    { label: 'Reportes', routerLink: '/reportes' },
  ];
}
`,
      },
    ],
  },

  'ARCH-09': {
    // Un componente de shared/ con 201 miembros triviales: el cuerpo pasa de 200
    // líneas sin que ninguna otra regla tenga nada que decir.
    //
    // El template es de una línea A PROPÓSITO (INC-008). Antes ARCH-09 medía el
    // span del ClassDeclaration, y en el AST de TypeScript los decoradores son
    // parte de ese nodo: con template inline la regla contaba HTML y lo llamaba
    // «clase demasiado grande». Un fixture con template largo habría disparado
    // igual y no habría distinguido una regla arreglada de una rota.
    ruta: 'src/app/shared/components/fixture/fixture.component.ts',
    contenido: `import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-fixture',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>x</p>',
})
export class FixtureComponent {
${Array.from({ length: 201 }, (_, i) => `  campo${i} = ${i};`).join('\n')}
}
`,
  },
};

/**
 * Los archivos de un fixture, en su forma larga.
 *
 * Acepta `{ ruta, contenido }` —la forma corta, que es la de la mayoría— y
 * `{ archivos: [{ ruta, contenido }] }` para las reglas que comparan dos
 * archivos entre sí.
 */
export function archivosDe(fixture) {
  if (Array.isArray(fixture?.archivos)) return fixture.archivos;
  if (fixture?.ruta) return [{ ruta: fixture.ruta, contenido: fixture.contenido }];
  return [];
}

/**
 * Qué reglas quedaron sin fixture, y cuáles son nuevas respecto del baseline.
 *
 * Devuelve tres listas porque son tres problemas distintos:
 *
 *   · `sinFixture` — el estado actual. Informativo.
 *   · `nuevasSinFixture` — reglas agregadas después del baseline. **Fallan**: el
 *     momento de escribir el fixture es cuando se escribe la regla, no después.
 *   · `baselineObsoleto` — entradas del baseline que ya tienen fixture o que ya
 *     no existen. Un baseline que no se achica deja de ser un trinquete y pasa a
 *     ser una lista de excusas.
 */
export function auditarProvocacion({ registradas, conFixture, baseline }) {
  const tieneFixture = new Set(conFixture);
  const enBaseline = new Set(baseline);

  const sinFixture = registradas.filter((r) => !tieneFixture.has(r));
  const nuevasSinFixture = sinFixture.filter((r) => !enBaseline.has(r));
  const baselineObsoleto = baseline.filter(
    (r) => tieneFixture.has(r) || !registradas.includes(r),
  );

  return { sinFixture, nuevasSinFixture, baselineObsoleto };
}

/**
 * ¿La salida del linter nombra esta regla?
 *
 * Se busca `[ARCH-04]` con corchetes y no el ID suelto: al final de una corrida
 * fallida el linter imprime la lista de TODAS las reglas validadas, y buscar el
 * ID pelado daría positivo siempre. Es la clase de falso verde que este archivo
 * existe para evitar — y que casi se comete al escribirlo.
 */
export function disparo(salida, ruleId) {
  return salida.includes(`[${ruleId}]`);
}

/**
 * ── El contrato de salida del linter (ACO-009) ──────────────────────────────
 *
 * Todo lo de arriba cuelga de una convención de `architect.js` que hasta ahora
 * no estaba declarada en ninguna parte: **el linter escribe `[CÓDIGO]` entre
 * corchetes cuando, y sólo cuando, esa regla reportó algo.** Lo emiten
 * `reportError` y `reportWarning`; el resumen «📋 Reglas validadas» de una
 * corrida fallida lista los 28 códigos SIN corchetes justamente para no
 * confundirse con esto.
 *
 * El hallazgo original decía que si el formato cambiaba, la provocación
 * empezaría a reportar reglas muertas que no lo están. Medido, es peor y va en
 * la dirección contraria. Poniéndole corchetes a esa línea del resumen —una
 * edición de consistencia perfectamente razonable, cuatro caracteres— y
 * desactivando el detector de ARCH-10:
 *
 *     resumen sin corchetes (hoy)   🔇 ARCH-10 — NO dispara     exit 1
 *     resumen con corchetes         ✅ 28 regla(s) y todas disparan   exit 0
 *
 * O sea: verde entero con una regla muerta adentro. El mecanismo que existe
 * para cazar chequeos decorativos se vuelve decorativo él mismo, en silencio.
 *
 * Lo que sigue lo mecaniza. `COLATERAL` declara qué códigos AJENOS nombra hoy
 * cada fixture; cualquier otro hace fallar la corrida. Si el resumen empezara a
 * usar corchetes, cada fixture nombraría 27 códigos ajenos y la provocación se
 * cae al instante en vez de mentir.
 */
export const CODIGO_NOMBRADO = /\[((?:ARCH|A11Y|LLM|SEC-RLS|SEC-ENV|SQL|NAV|ICON)-\d{2})\]/g;

/** Los códigos que una salida del linter da por disparados. */
export function codigosNombrados(salida) {
  return [...new Set([...salida.matchAll(CODIGO_NOMBRADO)].map((m) => m[1]))];
}

/**
 * Colateral medido: fixtures que además hacen hablar a otra regla.
 *
 * No es una excepción cómoda, es el estado real y sólo puede achicarse. Los dos
 * casos de hoy son el mismo: un `.facade.ts` y un `.service.ts` sin su
 * `.spec.ts` al lado, que es ARCH-03. Se podrían silenciar agregando el spec al
 * fixture — vale la pena el día que ARCH-03 se rompa y estos dos la tapen.
 *
 * `docs/CHEQUEOS-QUE-NO-CHEQUEAN.md` prometía que «el fixture tiene que violar
 * su regla y ninguna otra evidente, y hay un test que lo comprueba». El test que
 * había miraba el texto de los fixtures buscando `changeDetection`: cubría
 * ARCH-04 y nada más. Esto es lo que la promesa decía.
 */
export const COLATERAL = {
  'ARCH-10': ['ARCH-03'],
  'NAV-01': ['ARCH-03'],
};

/**
 * Qué códigos ajenos nombró cada fixture, contra los declarados.
 *
 * @param {Record<string, string[]>} observado  ruleId → códigos que su corrida nombró
 * @param {Record<string, string[]>} [declarado]
 * @returns {{noDeclarado: string[], yaNoOcurre: string[]}}
 */
export function auditarColateral(observado, declarado = COLATERAL) {
  const noDeclarado = [];
  const yaNoOcurre = [];

  for (const [ruleId, codigos] of Object.entries(observado)) {
    const permitido = new Set([ruleId, ...(declarado[ruleId] ?? [])]);
    for (const c of codigos) {
      if (!permitido.has(c)) noDeclarado.push(`${ruleId} → ${c}`);
    }
  }

  for (const [ruleId, codigos] of Object.entries(declarado)) {
    // Sólo se juzga lo que se corrió: un fixture que no se provocó en esta
    // vuelta (`--solo`, o una regla que ya no existe) no vuelve obsoleta su
    // declaración.
    if (!(ruleId in observado)) continue;
    for (const c of codigos) {
      if (!observado[ruleId].includes(c)) yaNoOcurre.push(`${ruleId} → ${c}`);
    }
  }

  return { noDeclarado, yaNoOcurre };
}
