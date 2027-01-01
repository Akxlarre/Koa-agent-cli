/**
 * architect.js — Linter Arquitectónico (Guardrails) v2.0
 *
 * Analiza el código fuente usando el AST real de TypeScript en lugar de Regex.
 * Esto elimina falsos positivos por imports comentados, strings, etc.
 *
 * Reglas activas (AST):
 *   1. Ningún archivo en la capa UI puede importar '@supabase/supabase-js' directamente.
 *   2. Ningún *.component.ts en features/ o shared/ puede inyectar un *Service directamente
 *      (solo Facades están permitidos en los componentes vista).
 *   3. Todo *.facade.ts y *.service.ts dentro de core/ debe tener su .spec.ts compañero.
 *   4. Todo *.component.ts debe usar ChangeDetectionStrategy.OnPush.
 *   5. Ningún archivo puede importar desde '@angular/animations'.
 *
 * Reglas activas (Regex sobre templates .html):
 *   6. Prohibido *ngIf, *ngFor, [ngClass], [ngStyle] en templates.
 *
 * Reglas activas (Regex sobre estilos .scss):
 *   7. Prohibido @keyframes en SCSS de componente (src/app/). src/styles/ —la capa
 *      de motion curada del DS— queda fuera a propósito.
 *
 * Regla activa (Regex sobre .ts, .html y .scss):
 *   8. Prohibidos los colores de la paleta de Tailwind (text-gray-500, bg-blue-200, etc.).
 *
 * Uso: npm run lint:arch
 *
 * ── Al agregar una regla ─────────────────────────────────────────────────────
 * Registrarla en RULES **y** enchufarla hasta un reportError/reportWarning. Si es
 * del ratchet, el circuito completo es: add() → dsCounts → DS_RULES.
 *
 * `scripts/lib/rule-wiring.test.mjs` falla mientras la regla no esté conectada.
 * No es burocracia: una regla desconectada se ve idéntica a una que pasa —cero
 * hallazgos, build limpio— y así fue como ARCH-24 y ARCH-26 estuvieron muertas
 * sin que nadie lo notara.
 */

import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import { cargarTypescript } from './lib/typescript-guard.mjs';
import { medirAlcance } from './lib/scan-scope.js';

import { parseThemeTokens, findDeadTokenClasses, findForbiddenThemeAliases } from './lib/theme-tokens.js';
import { kebabToPascal, collectUsedIcons, parseRegisteredIcons } from './lib/icon-registry.js';
import { findIconOnlyButtonsWithoutLabel } from './lib/a11y-guardrails.js';
import { findReservedTailwindClassCollisions, findThemeTokenCollisions } from './lib/tailwind-bare-utilities.js';
import { findFillScreenRowViolations } from './lib/bento-fill-rows.js';
import { findDestinosHuerfanos } from './lib/nav-integrity.js';
import { extractBentoClasses, diffBentoClasses } from './check-bento-classes.js';
import {
    isPillWhitelisted, isTypographyWhitelisted,
    findAdhocPills, findButtonSizeOverrides, findArbitraryTextSizes, findAdhocTypography,
    findAdhocInputClusters, findAdhocCards,
    buildBaseline, compareWithBaseline,
} from './lib/class-discipline.js';
import { findPaletteColors, findFixedColors } from './lib/hardcoded-colors.js';
import { findSanitizerBypasses } from './lib/unsafe-html.js';
import { findRepeatedSlots } from './lib/content-projection.js';
import { parsearTemas, verificarPares } from './lib/contrast-check.js';
import { findShorthandTransitionTokens, findShorthandUtilityUsages } from './lib/transition-shorthand-tokens.js';
import { checkMirrors } from './lib/agents-mirror.js';
import { findCredentialLiterals, isUnitTestFixture, isLocalState, compareCredentialCounts } from './lib/versioned-credentials.js';
import {
    countUnitSkips, countFocused, countFixedWaits, countE2eSkips, countVitestExcludedSpecs, compareHygiene,
    findUntestedPermissionMigrations, findDuplicateMigrationVersions, findDestructiveMigrations,
} from './lib/test-discipline.js';
import { findUnguardedFunctions, findStaleGuardExemptions, readsUnverifiedToken, requestPathsInStorage } from './lib/edge-functions.js';
import { scopeSignalsWithoutGuard, swrGaps, hasGridWithoutFillScreen } from './lib/pattern-guards.js';
import { findSharedRoleViolations, findStaleOrganisms, loadOrganismAllowlist } from './lib/shared-roles.js';
import { findMissingReferences, parseScopeTable, findScopeGaps, SCOPES } from './lib/harness-scope.js';
import { parseMigrations, splitStatements } from './lib/sql-schema.js';
import { findPermissionGaps, findStalePermissionExemptions, findUnpublishedRealtimeTables } from './lib/sql-permissions.js';
import {
    findCodeDateViolations, findTemplateDateViolations, findSqlDateViolations,
    fixHint as dateFixHint, SQL_KINDS, isAllowed as isDateAllowed, validateAllowlist as validateDateAllowlist,
} from './lib/date-discipline.js';

// HUE-018: el require pelado moria con un stack trace de Node cuando el
// paquete no estaba, y con un TypeError en medio del AST con TypeScript 7.
// El guard distingue los dos casos y dice que hacer en cada uno.
const ts = cargarTypescript({ quienLlama: '`npm run lint:arch`' });

// ─── Colores de consola ───────────────────────────────────────────────────────
const red    = '\x1b[31m%s\x1b[0m';
const green  = '\x1b[32m%s\x1b[0m';
const yellow = '\x1b[33m%s\x1b[0m';
const cyan   = '\x1b[36m%s\x1b[0m';

console.log(yellow, '🔍 Iniciando Auditoría Arquitectónica (AST Mode v2.0)...');
console.log('');

// ─── Stack flags (lee blueprint.json para saltar reglas según configuración) ──
//
// HUE-005: antes era `{ ...STACK, ...bp.stack }`, que acepta cualquier cosa. Un
// `{ supabase: null }` o `{ supabase: 0 }` apagaba SEC-RLS-01/02/03 en silencio,
// y un `{ supabase: "false" }` las dejaba activas pese a la intención contraria.
//
// La lista de claves es la misma que declara .claude/hooks/lib/blueprint.js —
// este archivo vive en otro árbol y no puede importarla, así que un test
// verifica que las dos no diverjan.
const STACK_KEYS = ['angular', 'tailwind', 'primeng', 'supabase'];
const STACK = { angular: true, tailwind: true, primeng: true, supabase: true };
try {
    const blueprintPath = path.join(process.cwd(), 'blueprint.json');
    if (fs.existsSync(blueprintPath)) {
        const bp = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8'));
        const crudo = bp && bp.stack;
        if (crudo && typeof crudo === 'object' && !Array.isArray(crudo)) {
            for (const k of STACK_KEYS) {
                if (typeof crudo[k] === 'boolean') STACK[k] = crudo[k];
            }
        }
    }
} catch { /* fail-open: usar defaults */ }

const RULES = {
    'ARCH-11': {
        name: 'Dead token classes',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'La clase no existe en @theme (src/tailwind.css) — Tailwind no genera CSS para ella. Usa un token real o agrégalo al @theme.',
    },
    'ARCH-18': {
        name: 'Forbidden bare aliases in @theme',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Un alias "pelado" en @theme colisiona con utilidades nativas de Tailwind. Renombra el token.',
    },
    'ARCH-21': {
        name: 'Unreviewed .bento-* class',
        doc: 'indices/STYLES.md',
        fix: 'Antes de sumar la clase al allowlist, verificá que no se resuelva con una proporción existente ni con los data-attributes de placement. El bento describe FORMAS, no contenidos: una clase nombrada por la sección que la usa es señal de que falta un data-col-span.',
    },
    'ARCH-22': {
        name: 'DS class collides with bare Tailwind utility',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Renombra la clase del design system: Tailwind genera su propia regla homónima en @layer utilities y se SUMA a la tuya (no la reemplaza).',
    },
    'ARCH-15': {
        name: 'Ad-hoc pill/badge',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Usa el componente de badge del proyecto en vez de recomponer rounded-full + micro-texto + px- a mano.',
    },
    'ARCH-16': {
        name: 'Size utilities over btn-*',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'No pises el tamaño de un .btn-* con px-/py-/text-*/rounded-*. Si hace falta otra medida, es una variante del DS.',
    },
    'ARCH-17': {
        name: 'Arbitrary font size',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Reemplaza text-[NNpx] por un token de la escala tipográfica.',
    },
    'ARCH-19': {
        name: 'Ad-hoc typography cluster',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Usa .micro-label / .item-title / .section-eyebrow / .kpi-value en vez de recomponer el cluster de utilities.',
    },
    'ARCH-24': {
        name: 'Ad-hoc input cluster',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Usa .field-input (y .field-label) en vez de recomponer el cluster de borde + fondo + padding + radio sobre un campo.',
    },
    'ARCH-50': {
        name: 'Fixed white, black or raw color value',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Un color fijo no cambia con el tema: en modo oscuro queda texto claro sobre blanco. Fondo: bg-surface. Texto sobre la marca: text-brand-text. Suavizado: el mismo color con alfa (border-current/30). Un velo (bg-black/50) no cuenta. Si el blanco es el correcto, como el papel de un PDF, fíjalo con `npm run lint:arch -- --update-ds-baseline`.',
    },
    'ARCH-53': {
        name: 'Hand-made card',
        doc: '.claude/rules/visual-patterns.md',
        fix: 'Usa .card y cambia con utilidades solo lo que haga falta: `card p-4`, `card p-0 overflow-hidden`, `card shadow-none`. Dentro de otra card sobra bg-surface, que ya es el fondo.',
    },
    'ARCH-23': {
        name: 'Fill-screen bento cell spanning 2 rows',
        doc: '.claude/rules/visual-patterns.md',
        fix: 'En un grid App-like toda celda hija ocupa UNA fila: usa .bento-banner y anida adentro (las cifras van en [kpis] de app-section-hero). .bento-hero/.bento-feature/.bento-tall ocupan 2 filas y desbordan el template explícito.',
    },
    'ARCH-25': {
        name: 'Contrast below WCAG AA',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Ajusta el token de texto o el de fondo hasta 4.5:1 (3.0:1 si el texto es grande). Que un token exista en los dos temas no significa que se pueda leer.',
    },
    'ARCH-26': {
        name: 'Theme token collides with a native Tailwind utility',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Renombra el token: un --color-X donde X es un valor de una escala nativa (base, sm, lg, xl…) genera una utilidad de COLOR que le gana a la nativa. `--color-base` hacía que `text-base` pintara texto del color del fondo.',
    },
    'ARCH-32': {
        name: 'Business date computed outside the app time zone',
        doc: '.claude/rules/dates.md',
        fix: 'Usa src/app/core/utils/app-time.utils.ts: el día del negocio no es el del navegador ni el de UTC.',
    },
    'ARCH-33': {
        name: 'Migration derives a day from the session time zone',
        doc: '.claude/rules/dates.md',
        fix: "Convierte con AT TIME ZONE 'Zona/IANA' y usa timestamptz/date: la sesión de Supabase corre en UTC.",
    },
    'ARCH-34': {
        name: 'Transition shorthand token used as a property list',
        doc: '.claude/rules/visual-tokens.md',
        fix: 'Usa la propiedad arbitraria [transition:var(--token)] (o transition: var(--token) en SCSS). transition-(--token) escribe transition-property, y un shorthand con duraciones ahí es inválido: el navegador cae a transition-property: all.',
    },
    'ARCH-35': {
        name: 'Antigravity mirror out of sync with .claude/',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Corre `npm run agents:sync`: .agents/rules y .agents/skills se generan desde .claude/, no son una segunda fuente. Un huérfano (solo en .agents/) se resuelve a mano: se borra, se agrega en .claude/ o se declara con «!» en `managedPaths` de blueprint.json.',
    },
    'ARCH-36': {
        name: 'Credential written in a versioned file',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Una credencial no se escribe en un archivo versionado, tampoco una de prueba: la cuenta existe. Léela de una variable de entorno y, en la documentación, nombra la variable.',
    },
    'ARCH-37': {
        name: 'Disabled, focused or clock-waiting tests',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Un test desactivado no protege nada y un .only apaga el resto del archivo. Arréglalo o bórralo; en e2e espera la condición (expect(locator).toBeVisible(), expect.poll), no el reloj.',
    },
    'ARCH-38': {
        name: 'Edge function that does not check its caller',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: "Comprueba a quien llama: `withSupabase({ auth: 'user' }, …)` de npm:@supabase/server ('secret' para un cron o un webhook tuyo), o un guard de supabase/functions/_shared/ (un módulo *auth*, *authz* o *guard*). 'none', 'publishable' y `verify_jwt` a secas dejan pasar a cualquiera. Si la función valida de otra forma o no toca datos, decláralo con su motivo en edgeFunctions.withoutSharedGuard de scripts/lib/qa-guardrails.allowlist.json.",
    },
    'ARCH-54': {
        name: 'Token read without verifying its signature',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: "Leer un token no prueba quién lo mandó: cualquiera arma uno con el `role` que quiera. Una persona: `withSupabase({ auth: 'user' }, …)` de npm:@supabase/server, o `auth.getUser(token)`. Un cron o un webhook tuyo: `auth: 'secret'`, que compara la clave secreta. No cuentes con que `verify_jwt` ya lo miró: Supabase pide apagarlo en una función que se llama con la clave secreta. Si lo verifica otro archivo, decláralo con su motivo en edgeFunctions.unverifiedToken de scripts/lib/qa-guardrails.allowlist.json.",
    },
    'ARCH-55': {
        name: 'Storage path taken from the request',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: "`mia/../de-otra/foto` pasa un `startsWith('mia/')` y llega a Storage como `de-otra/foto`: con la clave de servicio se firma, o se pisa, el archivo de otra persona. Arma la ruta en la función con el id de quien llama, un `crypto.randomUUID()` o un dato que validaste entero (`/^[\\w-]+$/`, una lista cerrada). El nombre de un archivo subido también lo elige quien lo sube. O usa `ctx.supabase.storage`: corre con la sesión de quien llama, y decide la policy del bucket. Si la valida otro archivo, decláralo con su motivo en edgeFunctions.requestPaths de scripts/lib/qa-guardrails.allowlist.json.",
    },
    'ARCH-39': {
        name: 'Permission migration without an SQL test',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Agrega un test en supabase/tests/ que pruebe el permiso (también lo que NO se puede hacer) y nombre la migración por su timestamp. Si el cambio no altera quién accede a qué, decláralo en permissionMigrations.exempt de scripts/lib/qa-guardrails.allowlist.json.',
    },
    'ARCH-40': {
        name: 'Two migrations share a version',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Renombra la que va después con otro timestamp (un segundo más) y actualiza los tests de supabase/tests que nombraban la versión vieja.',
    },
    'ARCH-41': {
        name: 'Destructive DDL without expand/contract',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Expand/contract: primero agrega lo nuevo y publica el front que ya no lee lo viejo; recién en un release posterior borra o renombra, declarando la migración con su motivo en destructiveMigrations.exempt de scripts/lib/qa-guardrails.allowlist.json.',
    },
    'ARCH-42': {
        name: 'Scope-dependent Facade without queryKey()',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Sobreescribe queryKey() con esa señal (.claude/rules/facades.md, sección 9). Si el Facade no extiende BaseFacade, usa createRequestGuard() de core/utils/request-guard.utils.ts. Si no aplica, decláralo en facades.withoutRequestGuard.',
    },
    'ARCH-43': {
        name: 'Facade initialize() without SWR',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Extiende BaseFacade y, si necesitas sumar algo (un canal de Realtime), llama a super.initialize() (.claude/rules/swr-pattern.md). Sin BaseFacade, necesita la bandera _initialized y refreshSilently(). Si no aplica, decláralo en facades.withoutSwr.',
    },
    'ARCH-44': {
        name: 'Shared component role violated',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Un Dumb de shared/ recibe sus datos por input(). Si de verdad es un organismo (se abre con LayoutDrawerFacadeService.open() y no tiene padre que le pase inputs), declaralo en scripts/lib/shared-organisms.allowlist.json; un organismo inyecta el Facade de SU dominio, no uno transversal.',
    },
    'ARCH-45': {
        name: 'Pattern catalog cites a missing file',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Si el archivo se movió, actualiza la ruta en docs/PATTERNS.md. Si se borró, elige otra referencia o deja la fila diciendo que no hay una limpia.',
    },
    'ARCH-46': {
        name: 'Harness piece without a declared scope',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: `Clasifica la pieza en docs/HARNESS-SCOPE.md con uno de: ${SCOPES.join(', ')}. Quita las filas de piezas que ya no existen.`,
    },
    'ARCH-47': {
        name: 'Page without the fill-screen layout (b2b-app preset)',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Aplica bento-grid--fill-screen (o -2 / -kpi) con su celda que crece (.claude/rules/visual-patterns.md §Patrón App-like). Si es una excepción justificada (una grilla interna, un listado editorial), decláralo con su motivo en appLike.exceptions de scripts/lib/qa-guardrails.allowlist.json.',
    },
    'ARCH-48': {
        name: 'Angular sanitizer bypassed',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'Un dato que guardó una persona correría como código en la sesión de otra. HTML: [innerHTML] ya le saca los scripts. Un HTML ajeno con sus estilos, como un correo: srcdoc en un <iframe sandbox="">. Un documento: el pipe safe (core/pipes/safe.pipe.ts). Un icono: <app-icon>. Si no hay otra forma y el valor no viene de una persona, declara el archivo con su motivo en sanitizer.exempt de scripts/lib/qa-guardrails.allowlist.json.',
    },
    'ARCH-49': {
        name: 'Realtime channel on an unpublished table',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'En una migración: ALTER PUBLICATION supabase_realtime ADD TABLE public.tabla; Sin eso el canal dice SUBSCRIBED y no llega nada, tampoco de las otras tablas que escucha.',
    },
    'ARCH-51': {
        name: 'effect() inside a Facade',
        doc: '.claude/rules/facades.md',
        fix: 'Un Facade vive toda la sesión: el efecto no se apaga nunca y corre aunque nadie esté mirando esos datos. Va en el constructor del Smart Component (.claude/rules/facades.md, sección 8).',
    },
    'ARCH-52': {
        name: 'Two identical <ng-content> slots',
        doc: 'docs/HOOKS-SYSTEM.md',
        fix: 'El contenido llega solo al último. Pon un <ng-content> dentro de <ng-template #body> y, en cada lugar, <ng-container [ngTemplateOutlet]="body" />.',
    },
    'NAV-01': {
        name: 'Menu entry without a declared route',
        doc: '.claude/rules/screen-contract.md',
        fix: 'Toda entrada del menú tiene que resolver a una ruta de app.routes.ts. Si el módulo todavía no existe, la entrada NO va: un menú de promesas hace que el usuario entre a pantallas vacías y deje de abrir la app.',
    },
    'A11Y-03': {
        name: 'Icon-only button without accessible name',
        doc: '.claude/rules/a11y-spec.md',
        fix: 'Un botón cuyo único contenido es un icono necesita aria-label (o texto visible con sr-only).',
    },
    'ICON-01': {
        name: 'Icon used but not registered',
        doc: '.claude/skills/design-system/SKILL.md',
        fix: 'Agrega el icono al LucideAngularModule.pick({...}) de app.config.ts — si falta, lucide lanza en RUNTIME.',
    },
    'ARCH-01': {
        name: 'No Supabase in UI',
        doc: 'docs/TECH-STACK-RULES.md#arch-01',
        fix: 'Mueve la lógica de datos a un FacadeService (@Injectable).',
    },
    'ARCH-02': {
        name: 'Facade-only injection',
        doc: 'docs/TECH-STACK-RULES.md#arch-02',
        fix: 'Los componentes vista solo deben inyectar clases tipo Facade (*FacadeService).',
    },
    'ARCH-03': {
        name: 'TDD required for core logic',
        doc: 'docs/TECH-STACK-RULES.md#arch-03',
        fix: 'Escribe el archivo .spec.ts compañero (Agentic TDD obligatorio).',
    },
    'ARCH-04': {
        name: 'OnPush required',
        doc: 'docs/TECH-STACK-RULES.md#arch-04',
        fix: 'Agrega changeDetection: ChangeDetectionStrategy.OnPush al decorador @Component.',
    },
    'ARCH-05': {
        name: 'No @angular/animations',
        doc: 'docs/TECH-STACK-RULES.md#arch-05',
        fix: 'En un @if, animate.enter y animate.leave con una clase de src/styles/_animations.scss. Para lo demás, MotionService.',
    },
    'ARCH-06': {
        name: 'No legacy template directives',
        doc: 'docs/TECH-STACK-RULES.md#arch-06',
        fix: 'Usa Control Flow nativo (Angular 17+): @if/@for y bindings directos.',
    },
    'ARCH-07': {
        name: 'No @keyframes in component styles',
        doc: 'docs/TECH-STACK-RULES.md#arch-07',
        fix: 'Lleva el @keyframes a src/styles/_animations.scss, o usa una directiva o MotionService. La capa de motion curada del DS vive en src/styles/ y esta regla no la mira.',
    },
    'ARCH-08': {
        name: 'No hardcoded Tailwind colors',
        doc: 'docs/TECH-STACK-RULES.md#arch-08',
        fix: 'Usa tokens semánticos: text-text-primary, text-text-muted, bg-surface, bg-canvas, var(--ds-brand).',
    },
    'ARCH-09': {
        name: 'Complexity warning (shared components)',
        doc: 'docs/TECH-STACK-RULES.md#arch-09',
        fix: 'Divide el componente en subcomponentes o extrae lógica a servicios/utilidades. Mantén shared/ simple.',
    },
    'ARCH-10': {
        name: 'Complexity warning (facades)',
        doc: 'docs/TECH-STACK-RULES.md#arch-10',
        fix: 'Extrae lógica a helpers/servicios y reduce inject() y métodos largos. Mantén la Facade como orquestador.',
    },
    'SEC-RLS-01': {
        name: 'Table without RLS policies',
        doc: 'indices/ANTI-PATTERNS.md#ap-012',
        fix: 'Agrega al menos una CREATE POLICY por operación necesaria. RLS activado sin políticas deniega todo: la tabla queda inaccesible.',
    },
    'SEC-RLS-02': {
        name: 'Permissive RLS policy on a write operation',
        doc: 'indices/ANTI-PATTERNS.md#ap-012',
        fix: 'Acota la condición al dueño del dato o al rol: USING (auth.uid() = user_id). `true` solo es defendible en FOR SELECT de una tabla pública.',
    },
    'SEC-RLS-03': {
        name: 'Table without RLS enabled',
        doc: 'docs/TECH-STACK-RULES.md#database',
        fix: 'ALTER TABLE public.tabla ENABLE ROW LEVEL SECURITY;',
    },
    'SEC-RLS-04': {
        name: 'Table or view without explicit permissions',
        doc: 'docs/TECH-STACK-RULES.md#sec-rls-04',
        fix: 'Ciérrala y da solo lo que la app usa: REVOKE ALL ON TABLE public.tabla FROM anon, authenticated; GRANT SELECT, INSERT, UPDATE ON TABLE public.tabla TO authenticated; y GRANT ALL ON TABLE public.tabla TO service_role; si la usa una edge function. Si no la toca nadie por la API, deja solo el REVOKE.',
    },
    'SEC-RLS-05': {
        name: 'SECURITY DEFINER function without a fixed search_path',
        doc: 'docs/TECH-STACK-RULES.md#sec-rls-05',
        fix: "Agrega SET search_path = '' a la función y nombra todo con su esquema (public.tabla). CREATE OR REPLACE no lo conserva: hay que repetirlo cada vez.",
    },
    'SEC-RLS-06': {
        name: 'SECURITY DEFINER function anyone can call',
        doc: 'docs/TECH-STACK-RULES.md#sec-rls-06',
        fix: 'Si la usan solo políticas o triggers, créala en el esquema private. Si la llama la app: REVOKE EXECUTE ON FUNCTION public.f(args) FROM PUBLIC, anon; y GRANT EXECUTE … TO authenticated; y que valide adentro quién la llama. Si es pública a propósito, dilo: GRANT EXECUTE … TO anon;',
    },
    'SEC-RLS-07': {
        name: 'View that bypasses RLS',
        doc: 'docs/TECH-STACK-RULES.md#sec-rls-07',
        fix: 'CREATE VIEW public.vista WITH (security_invoker = true) AS … CREATE OR REPLACE VIEW no lo conserva: hay que repetirlo cada vez.',
    },
};

const targetDirs = [
    path.join(process.cwd(), 'src', 'app', 'features'),
    path.join(process.cwd(), 'src', 'app', 'shared'),
    path.join(process.cwd(), 'src', 'app', 'core'),
    path.join(process.cwd(), 'src', 'app', 'layout'),
];

let errors = 0;
let warnings = 0;

// ─── @theme (ARCH-11 / ARCH-18) ───────────────────────────────────────────────
// Vocabulario de clases válidas derivado de src/tailwind.css. Si no se puede
// leer, los checks que dependen de él se saltan (fail-open).
let THEME = null;
try {
    THEME = parseThemeTokens(path.join(process.cwd(), 'src', 'tailwind.css'));
} catch {
    THEME = null;
}

// ─── Iconos (ICON-01) ─────────────────────────────────────────────────────────
// Se acumulan durante el barrido y se cruzan al final contra el pick() de
// app.config.ts. Un icono usado y no registrado revienta en runtime, no compila mal.
const iconsUsed = new Set();
const iconDynamicFiles = new Set();

// ─── ARCH-15/16/17/19/24/50/53: disciplina de clases del DS, con ratchet ──────
// El baseline registra la deuda tolerada por archivo. Solo se reporta una
// REGRESIÓN (un archivo supera su cuota); así el proyecto solo puede mejorar.
// Tras limpiar deuda, re-baselinear con `npm run lint:arch -- --update-ds-baseline`.
const DS_BASELINE_PATH = path.join(process.cwd(), 'scripts', 'lib', 'class-discipline.baseline.json');
const UPDATE_DS_BASELINE = process.argv.includes('--update-ds-baseline');
const dsCounts = {
    'ARCH-15': new Map(),
    'ARCH-16': new Map(),
    'ARCH-17': new Map(),
    'ARCH-19': new Map(),
    'ARCH-24': new Map(),
    'ARCH-50': new Map(),
    'ARCH-53': new Map(),
};

const relToRoot = (filePath) => path.relative(process.cwd(), filePath).replace(/\\/g, '/');

/** Suma al trinquete lo que una regla encontró en un archivo. */
function add(rule, filePath, count, sample) {
    if (count > 0) dsCounts[rule].set(relToRoot(filePath), { count, sample });
}

function trackClassDiscipline(filePath, content) {
    const rel = relToRoot(filePath);

    if (!isPillWhitelisted(rel)) {
        const pills = findAdhocPills(content);
        add('ARCH-15', filePath, pills.length, pills[0]);
    }

    const overrides = findButtonSizeOverrides(content);
    add('ARCH-16', filePath, overrides.length,
        overrides[0] ? `${overrides[0].attr} (→ ${overrides[0].offenders.join(', ')})` : undefined);

    const sizes = findArbitraryTextSizes(content);
    add('ARCH-17', filePath, sizes.length, [...new Set(sizes)].join(', '));

    if (!isTypographyWhitelisted(rel)) {
        const clusters = findAdhocTypography(content);
        add('ARCH-19', filePath, clusters.length, [...new Set(clusters)].join(', '));
    }

    const inputs = findAdhocInputClusters(content);
    add('ARCH-24', filePath, inputs.length, inputs[0]);

    const cards = findAdhocCards(content);
    add('ARCH-53', filePath, cards.length, cards[0]);
}

/**
 * ARCH-08 y ARCH-50 miran el archivo entero y no solo el template: una clase escrita en un
 * `computed()` del .ts es la misma clase.
 */
function trackColors(filePath, content) {
    const palette = findPaletteColors(content);
    if (palette.length > 0) {
        reportError('ARCH-08', filePath, `Colores de la paleta de Tailwind: ${palette.join(', ')}`);
    }

    const fixed = findFixedColors(content);
    add('ARCH-50', filePath, fixed.length, [...new Set(fixed)].join(', '));
}

function checkClassDiscipline() {
    if (UPDATE_DS_BASELINE) {
        fs.writeFileSync(DS_BASELINE_PATH, JSON.stringify(buildBaseline(dsCounts), null, 2) + '\n');
        console.log(cyan, `   ℹ Baseline de disciplina DS regenerado: ${DS_BASELINE_PATH}`);
        return;
    }

    let baseline = null;
    try {
        baseline = JSON.parse(fs.readFileSync(DS_BASELINE_PATH, 'utf-8'));
    } catch {
        // Sin baseline, tolerancia cero: cualquier hallazgo es regresión.
        baseline = { rules: {} };
    }

    const { regressions, currentTotal, baselineTotal, improved } = compareWithBaseline(dsCounts, baseline);

    for (const r of regressions) {
        reportError(r.rule, r.file,
            `Disciplina de clases del DS: ${r.was} tolerado(s) → ${r.now} ahora${r.sample ? `. Ej: ${r.sample}` : ''}`);
    }

    if (improved && baselineTotal > 0) {
        console.log(cyan,
            `   ℹ El backlog de disciplina DS bajó (${baselineTotal} → ${currentTotal}). Corre 'npm run lint:arch -- --update-ds-baseline' para fijar la mejora.`);
    }
}

// ─── Utilidades ──────────────────────────────────────────────────────────────

/** Comprueba si un segmento de ruta pertenece a un directorio concreto. */
function pathContainsSegment(filePath, segment) {
    return filePath.split(path.sep).includes(segment);
}

/** Recorre un nodo AST y sus descendientes en profundidad. */
function walkAst(node, visitor) {
    visitor(node);
    ts.forEachChild(node, child => walkAst(child, visitor));
}

/**
 * ── Contrato de salida: `[CÓDIGO]` entre corchetes (ACO-009) ────────────────
 *
 * Los corchetes de acá abajo no son decoración tipográfica: son la señal de la
 * que cuelga `scripts/provocar-reglas.mjs`, que arma un sandbox con una
 * violación y exige que la salida NOMBRE la regla. Su lector es
 * `disparo()`/`codigosNombrados()` en `scripts/lib/provocacion.js`.
 *
 * El contrato tiene dos mitades y las dos importan:
 *
 *   · el linter escribe `[CÓDIGO]` cuando esa regla reportó algo;
 *   · y NO lo escribe cuando no reportó nada — por eso el resumen «📋 Reglas
 *     validadas» del final lista los códigos pelados. Ponerle corchetes ahí
 *     haría que toda regla se leyera como disparada y la provocación pasaría a
 *     dar verde con reglas muertas adentro.
 *
 * Si esto cambia, cambia con `provocacion.js`. El chequeo de colateral de la
 * provocación lo hace fallar si se rompe, pero el aviso vive acá porque acá es
 * donde se rompe.
 */
function reportError(ruleId, filePath, message, solutionOverride) {
    const relativePath = path.relative(process.cwd(), filePath);
    const rule = RULES[ruleId];
    const ruleName = rule?.name ? `${rule.name}: ` : '';
    console.error(red, `🚨 [${ruleId}] ${ruleName}${message}`);
    console.error(cyan, `   Archivo: ${relativePath}`);
    const fix = solutionOverride || rule?.fix;
    if (fix) console.error(yellow, `   Fix: ${fix}`);
    if (rule?.doc) console.error(cyan, `   Doc: ${rule.doc}`);
    console.error('');
    errors++;
}

function reportWarning(ruleId, filePath, message, fixOverride) {
    const relativePath = path.relative(process.cwd(), filePath);
    const rule = RULES[ruleId];
    const ruleName = rule?.name ? `${rule.name}: ` : '';
    console.warn(yellow, `⚠️  [${ruleId}] ${ruleName}${message}`);
    console.warn(cyan, `   Archivo: ${relativePath}`);
    const fix = fixOverride || rule?.fix;
    if (fix) console.warn(yellow, `   Fix: ${fix}`);
    if (rule?.doc) console.warn(cyan, `   Doc: ${rule.doc}`);
    console.warn('');
    warnings++;
}

// ─── Análisis TypeScript (AST) ──────────────────────────────────────────────

function getLineSpan(sourceFile, node) {
    const start = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line;
    const end = sourceFile.getLineAndCharacterOfPosition(node.getEnd()).line;
    return { startLine: start + 1, endLine: end + 1, lines: (end - start) + 1 };
}

/**
 * Las líneas del CUERPO de una clase: del primer miembro al último (INC-008).
 *
 * `getLineSpan` sobre un ClassDeclaration incluye los decoradores, porque en el
 * AST de TypeScript son parte del nodo. En un componente Angular con template
 * inline eso es casi todo el archivo, y medir HTML no dice nada sobre si la
 * clase es demasiado compleja. Una clase sin miembros mide 0.
 */
function getBodyLineSpan(sourceFile, node) {
    const miembros = node.members;
    if (!miembros || miembros.length === 0) return 0;
    const primero = sourceFile.getLineAndCharacterOfPosition(miembros[0].getStart(sourceFile)).line;
    const ultimo = sourceFile.getLineAndCharacterOfPosition(miembros[miembros.length - 1].getEnd()).line;
    return (ultimo - primero) + 1;
}

function analyzeTypeScript(filePath) {
    const content = fs.readFileSync(filePath, 'utf-8');

    // Parsear con el compilador de TypeScript (AST real)
    const sourceFile = ts.createSourceFile(
        filePath,
        content,
        ts.ScriptTarget.Latest,
        /* setParentNodes */ true,
    );

    const isInFeatures = pathContainsSegment(filePath, 'features');
    const isInShared = pathContainsSegment(filePath, 'shared');
    const isInCore = pathContainsSegment(filePath, 'core');
    const isFacade = filePath.endsWith('.facade.ts') && isInCore;
    const isComponent = filePath.endsWith('.component.ts');
    const isViewComponent = isComponent && (isInFeatures || isInShared);

    // ── Regla 1: Sin importación directa de Supabase en la capa UI ──────────
    for (const statement of sourceFile.statements) {
        if (ts.isImportDeclaration(statement)) {
            const specifier = statement.moduleSpecifier
                .getText(sourceFile)
                .replace(/['"]/g, '');

            // Regla 1: Supabase directo en UI (skip si stack.supabase === false)
            if (STACK.supabase && specifier === '@supabase/supabase-js' && (isInFeatures || isInShared)) {
                reportError(
                    'ARCH-01', filePath,
                    'Importación directa de Supabase en capa UI',
                );
            }

            // Regla 5: @angular/animations prohibido
            if (specifier.startsWith('@angular/animations')) {
                reportError(
                    'ARCH-05', filePath,
                    'Importación de @angular/animations detectada',
                );
            }
        }
    }

    // ── Regla 2: Sin inject(*Service) en componentes vista ──────────────────
    // Los que solo actúan sobre la pantalla (animar, avisar, preguntar) sí se pueden
    // inyectar: no leen ni guardan datos, así que no se saltan al Facade.
    // `GsapAnimationsService` es el de los proyectos creados hasta la 7.2.
    const ALLOWED_SERVICES_IN_COMPONENTS = ['MotionService', 'GsapAnimationsService', 'ToastService', 'ConfirmModalService'];

    if (isViewComponent) {
        walkAst(sourceFile, node => {
            if (!ts.isCallExpression(node)) return;

            const callee = node.expression;
            if (!ts.isIdentifier(callee) || callee.text !== 'inject') return;
            if (node.arguments.length === 0) return;

            const argText = node.arguments[0].getText(sourceFile);

            // Dispara si el argumento termina en 'Service' pero NO en 'FacadeService'
            // y no está en la whitelist de servicios de infraestructura permitidos.
            if (
                argText.endsWith('Service') &&
                !argText.endsWith('FacadeService') &&
                !ALLOWED_SERVICES_IN_COMPONENTS.includes(argText)
            ) {
                reportError(
                    'ARCH-02', filePath,
                    `Inyección directa de '${argText}' en componente vista`,
                );
            }
        });
    }

    // ── Regla 4: OnPush obligatorio en todos los componentes ────────────────
    if (isComponent) {
        let hasComponentDecorator = false;
        let hasOnPush = false;

        walkAst(sourceFile, node => {
            // Buscar el decorador @Component
            if (ts.isDecorator(node)) {
                const expr = node.expression;
                if (ts.isCallExpression(expr)) {
                    const callee = expr.expression;
                    if (ts.isIdentifier(callee) && callee.text === 'Component') {
                        hasComponentDecorator = true;
                    }
                }
            }
        });

        if (hasComponentDecorator) {
            // Verificar si OnPush aparece en el archivo (quick check)
            hasOnPush = content.includes('ChangeDetectionStrategy.OnPush') ||
                        content.includes('changeDetection: ChangeDetectionStrategy.OnPush');

            if (!hasOnPush) {
                reportError(
                    'ARCH-04', filePath,
                    'Componente sin ChangeDetectionStrategy.OnPush',
                );
            }
        }
    }

    // ── ARCH-09 (WARNING): shared/**/*.component.ts con clase >200 líneas ────
    //
    // INC-008: esto medía el span del ClassDeclaration, y en TypeScript los
    // decoradores son parte del nodo. En un componente Angular con template
    // inline —que es como escribe TODO este boilerplate— eso significa que
    // ARCH-09 contaba el markup y lo reportaba como «clase demasiado grande».
    // Medido sobre el propio boilerplate:
    //
    //   section-hero  1.170 «líneas de clase» → 910 son el @Component, 258 la clase
    //   tabs            298 «líneas de clase» → 248 son el @Component,  48 la clase
    //
    // Una clase de 48 líneas denunciada por tener 298. La regla no medía lo que
    // su nombre y su fix («divide el componente, extrae lógica a servicios»)
    // dicen medir: medía cuánto HTML tiene el archivo.
    //
    // Ahora mide el CUERPO. El total sigue en el mensaje porque un template
    // inline enorme es una señal real — pero es otra señal, y decirla con las
    // palabras de esta no ayudaba a nadie a arreglar nada.
    if (isComponent && isInShared) {
        walkAst(sourceFile, node => {
            if (!ts.isClassDeclaration(node)) return;
            const total = getLineSpan(sourceFile, node).lines;
            const cuerpo = getBodyLineSpan(sourceFile, node);
            if (cuerpo > 200) {
                const decorador = total - cuerpo;
                reportWarning(
                    'ARCH-09',
                    filePath,
                    `Clase demasiado grande (${cuerpo} líneas de cuerpo). Límite recomendado: 200.`
                    + (decorador > cuerpo
                        ? ` (El archivo tiene ${total} líneas de declaración: ${decorador} son el @Component —template y estilos inline—, que no cuentan para este límite.)`
                        : ''),
                );
            }
        });
    }

    // ── ARCH-10 (WARNING): facades complejas ────────────────────────────────
    if (isFacade) {
        let injectCalls = 0;
        walkAst(sourceFile, node => {
            if (!ts.isCallExpression(node)) return;
            const callee = node.expression;
            if (ts.isIdentifier(callee) && callee.text === 'inject') injectCalls++;
            if (ts.isIdentifier(callee) && callee.text === 'effect') {
                reportError('ARCH-51', filePath, 'Llama a effect() dentro de un Facade');
            }
        });

        if (injectCalls > 5) {
            reportWarning(
                'ARCH-10',
                filePath,
                `Demasiadas llamadas a inject() (${injectCalls}). Límite recomendado: 5.`,
            );
        }

        walkAst(sourceFile, node => {
            if (!ts.isMethodDeclaration(node)) return;
            if (!node.body) return;
            const span = getLineSpan(sourceFile, node);
            if (span.lines > 50) {
                const methodName = node.name?.getText(sourceFile) || '<método>';
                reportWarning(
                    'ARCH-10',
                    filePath,
                    `Método demasiado largo: ${methodName}() (${span.lines} líneas). Límite recomendado: 50.`,
                );
            }
        });
    }
}

function reportDeadTokenClasses(filePath, content) {
    if (!THEME) return;
    const dead = findDeadTokenClasses(content, THEME);
    if (dead.length === 0) return;
    const detail = dead.map(d => (d.suggestion ? `${d.cls} → ${d.suggestion}` : d.cls)).join(', ');
    reportWarning('ARCH-11', filePath, `Clases de token muertas (no existen en @theme, no generan CSS): ${detail}`);
}

/**
 * Extrae el `template:` inline de un componente y le corre los mismos checks
 * que a un .html. Sin esto, un proyecto 100% inline (como el boilerplate) pasa
 * la auditoría de templates sin que se haya revisado una sola línea de markup.
 */
function analyzeInlineTemplate(filePath, content) {
    const match = content.match(/template\s*:\s*`([\s\S]*?)`/);
    if (match) analyzeTemplateContent(match[1], filePath);
}

// ─── Análisis de Templates HTML ─────────────────────────────────────────────

function analyzeTemplate(filePath) {
    analyzeTemplateContent(fs.readFileSync(filePath, 'utf-8'), filePath);
}

/**
 * Checks sobre markup, compartidos entre archivos .html y templates INLINE de .ts.
 *
 * El boilerplate usa `template:` inline en todos sus componentes y no tiene un
 * solo .html, así que sin esta separación las reglas de template no auditaban
 * absolutamente nada.
 */
function analyzeTemplateContent(content, filePath) {

    // ARCH-34: transition-(--token) con un token shorthand anima TODO (cae a `all`).
    for (const { line, sample } of findShorthandUtilityUsages(content, transitionShorthandTokens())) {
        reportError('ARCH-34', filePath, `Línea ${line}: ${sample}`);
    }

    reportDeadTokenClasses(filePath, content);
    trackClassDiscipline(filePath, content);

    // ICON-01: acumular iconos usados. Los `[name]` dinámicos no son
    // verificables estáticamente, así que se cuentan aparte y solo se informa.
    const { statics, ternaryLiterals, dynamicCount } = collectUsedIcons(content);
    for (const icon of [...statics, ...ternaryLiterals]) iconsUsed.add(icon);
    if (dynamicCount > 0) iconDynamicFiles.add(filePath);

    // ARCH-23: en un grid App-like, una celda de 2 filas desborda el template
    // explícito y las filas implícitas se superponen. No lanza ningún error en
    // runtime — se ve como celdas encimadas, así que solo lo caza un linter.
    for (const { tag, causes } of findFillScreenRowViolations(content)) {
        reportError(
            'ARCH-23', filePath,
            `<${tag}> es hija directa de un grid --fill-screen y ocupa 2 filas (${causes.join(', ')})`,
        );
    }

    for (const { slot, times } of findRepeatedSlots(content)) {
        reportError('ARCH-52', filePath,
            `<ng-content${slot && ` select="${slot}"`}> aparece ${times} veces: el contenido llega solo al último`);
    }

    // ARCH-32: el pipe `date` formatea con la zona del navegador, y `slice: 0 : 10`
    // corta el ISO en UTC. Los dos muestran otro día según desde dónde se mire.
    reportDateViolations(filePath, findTemplateDateViolations(content));

    for (const icon of findIconOnlyButtonsWithoutLabel(content)) {
        reportError('A11Y-03', filePath, `Botón cuyo único contenido es el icono "${icon}" y no tiene aria-label`);
    }

    // ── Regla 6: Directivas deprecadas ──────────────────────────────────────
    const deprecatedDirectives = [
        { pattern: /\*ngIf/g, name: '*ngIf', replacement: '@if {}' },
        { pattern: /\*ngFor/g, name: '*ngFor', replacement: '@for {}' },
        { pattern: /\[ngClass\]/g, name: '[ngClass]', replacement: '[class.nombre]="expr"' },
        { pattern: /\[ngStyle\]/g, name: '[ngStyle]', replacement: '[style.prop]="expr"' },
    ];

    for (const { pattern, name, replacement } of deprecatedDirectives) {
        if (pattern.test(content)) {
            reportError(
                'ARCH-06', filePath,
                `Directiva deprecada ${name} detectada en template`,
                `Usa ${replacement}.`
            );
        }
    }
}

// ─── Análisis de Estilos SCSS ───────────────────────────────────────────────

function analyzeStyles(filePath) {
    const content = fs.readFileSync(filePath, 'utf-8');

    // ── Regla 7: @keyframes prohibido ──────────────────────────────────────
    //
    // El alcance es `src/app/**`, porque es donde el scanner entra: `src/styles/`
    // queda fuera A PROPÓSITO. Ahí vive la capa de motion curada del design
    // system —`_animations.scss`, las view transitions
    // y los overrides de PrimeNG—: siete `@keyframes` que el blueprint reparte
    // y que esta regla no debe tocar.
    //
    // El nombre decía «app styles» y el mensaje «archivo de estilos», que se leen
    // como «todos». El hook `pre-write-guard` siempre dijo «estilos de componente»
    // y siempre acotó a `src/app/`: era esta punta la que prometía de más.
    if (/@keyframes\s/.test(content)) {
        reportError(
            'ARCH-07', filePath,
            '@keyframes detectado en un estilo de componente',
        );
    }
}

// ─── ARCH-32 / ARCH-33: fechas fuera de la zona del negocio ─────────────────
//
// El error no se ve en desarrollo: con la zona del equipo igual a la del negocio,
// `toISOString().slice(0, 10)` da el día correcto hasta las 19:00–21:00 en América.
// Las excepciones (una DURACIÓN no es una fecha) van al allowlist con justificación.

const DATE_ALLOWLIST = (() => {
    const p = path.join(process.cwd(), 'scripts', 'lib', 'date-discipline.allowlist.json');
    try {
        const entries = JSON.parse(fs.readFileSync(p, 'utf-8')).entries ?? [];
        const problems = validateDateAllowlist(entries);
        if (problems.length > 0) {
            console.log(yellow, `   ⚠ ARCH-32: allowlist inválido, se ignora (${problems.join('; ')})`);
            return [];
        }
        return entries;
    } catch {
        return [];
    }
})();

function reportDateViolations(filePath, hits) {
    const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
    for (const { kind, line, sample } of hits) {
        if (isDateAllowed(DATE_ALLOWLIST, rel, kind)) continue;
        const detail = `${kind} en línea ${line}: ${sample}`;
        if (kind in SQL_KINDS) {
            reportError('ARCH-33', filePath, detail, `Usa ${SQL_KINDS[kind]}.`);
        } else {
            reportError('ARCH-32', filePath, detail, dateFixHint(kind));
        }
    }
}

// ─── ARCH-34: tokens shorthand de transition ─────────────────────────────────
// Se derivan de los estilos y no de una lista fija: un token nuevo con duración
// queda cubierto sin tocar el linter.
let _transitionTokens = null;
function transitionShorthandTokens() {
    if (_transitionTokens) return _transitionTokens;
    let css = '';
    for (const rel of [['src', 'styles', 'tokens', '_variables.scss'], ['src', 'tailwind.css']]) {
        try { css += fs.readFileSync(path.join(process.cwd(), ...rel), 'utf-8') + '\n'; } catch { /* fail-open */ }
    }
    _transitionTokens = findShorthandTransitionTokens(css);
    return _transitionTokens;
}

// ─── Recorrido de directorios ─────────────────────────────────────────────────

function scanDirectory(dir) {
    if (!fs.existsSync(dir)) return;

    for (const file of fs.readdirSync(dir)) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory()) {
            scanDirectory(fullPath);
            continue;
        }

        if (/\.(?:ts|html|s?css)$/.test(fullPath) && !fullPath.endsWith('.spec.ts')) {
            trackColors(fullPath, fs.readFileSync(fullPath, 'utf-8'));
        }

        // TypeScript files (excluir specs del análisis de código)
        if (fullPath.endsWith('.ts') && !fullPath.endsWith('.spec.ts')) {
            analyzeTypeScript(fullPath);
            reportDateViolations(fullPath, findCodeDateViolations(
                fs.readFileSync(fullPath, 'utf-8'), path.relative(process.cwd(), fullPath),
            ));
            analyzeInlineTemplate(fullPath, fs.readFileSync(fullPath, 'utf-8'));

            // ── Regla 3: TDD — Core Services y Facades deben tener .spec.ts ──
            const isCoreLogic =
                pathContainsSegment(fullPath, 'core') &&
                (fullPath.endsWith('.facade.ts') || fullPath.endsWith('.service.ts'));

            if (isCoreLogic) {
                const specPath = fullPath.replace('.ts', '.spec.ts');
                if (!fs.existsSync(specPath)) {
                    reportError(
                        'ARCH-03', fullPath,
                        'Falta test unitario para lógica Core',
                    );
                }
            }
        }

        // HTML templates
        if (fullPath.endsWith('.html')) {
            analyzeTemplate(fullPath);
        }

        // SCSS styles (solo dentro de src/app/)
        if (fullPath.endsWith('.scss') || fullPath.endsWith('.css')) {
            analyzeStyles(fullPath);
        }
    }
}

// ─── SEC-RLS: auditoría acumulada de políticas RLS sobre supabase/migrations ──
//
// El hook pre-write-guard mira UN archivo en el momento de escribirlo y exige
// el par tabla+política juntos — la convención del blueprint. Esto en cambio
// mira el ESTADO ACUMULADO de todas las migraciones: una tabla creada en la
// migración 3 con su política recién en la 7 le parece bien al hook (cada
// archivo por separado está OK) pero deja la tabla inaccesible entre medio.
// Ninguno de los dos solo alcanza: el hook no ve los otros archivos, y este
// chequeo corre después de que el código ya se escribió.

function auditMigrations() {
    const dir = path.join(process.cwd(), 'supabase', 'migrations');
    if (!fs.existsSync(dir)) return;

    const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
    if (files.length === 0) return;

    const createdIn = new Map();   // tabla → archivo donde se creó
    const rlsEnabled = new Set();  // tablas con ENABLE ROW LEVEL SECURITY
    const withPolicy = new Set();  // tablas con al menos una política

    /** Normaliza `public.tabla`, `"tabla"` y `tabla` a un único nombre. */
    const norm = t => t.replace(/"/g, '').replace(/^public\./i, '').toLowerCase();

    for (const file of files) {
        const full = path.join(dir, file);
        const crudo = fs.readFileSync(full, 'utf-8');

        // ARCH-33: CURRENT_DATE y compañía usan la zona de la sesión (UTC).
        reportDateViolations(full, findSqlDateViolations(crudo));

        // Sin comentarios: una tabla o una política comentada no existe.
        const sql = splitStatements(crudo).join(';\n');

        for (const m of sql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w".]+)/gi)) {
            const t = norm(m[1]);
            if (!createdIn.has(t)) createdIn.set(t, full);
        }
        for (const m of sql.matchAll(/DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?([\w".]+)/gi)) createdIn.delete(norm(m[1]));
        for (const m of sql.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?([\w".]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi)) {
            rlsEnabled.add(norm(m[1]));
        }
        for (const m of sql.matchAll(/CREATE\s+POLICY[\s\S]*?\sON\s+([\w".]+)/gi)) {
            withPolicy.add(norm(m[1]));
        }

        // Políticas permisivas sobre operaciones de escritura.
        for (const chunk of sql.split(/CREATE\s+POLICY/i).slice(1)) {
            if (!/\b(?:USING|WITH\s+CHECK)\s*\(\s*true\s*\)/i.test(chunk)) continue;
            const forMatch = chunk.match(/\bFOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\b/i);
            // Sin cláusula FOR, Postgres asume ALL.
            const command = forMatch ? forMatch[1].toUpperCase() : 'ALL';
            if (command === 'SELECT') continue;
            const onMatch = chunk.match(/\sON\s+([\w".]+)/i);
            reportError(
                'SEC-RLS-02', full,
                `Política FOR ${command} con condición \`true\` sobre ${onMatch ? norm(onMatch[1]) : 'una tabla'}`,
            );
        }
    }

    for (const [table, file] of createdIn) {
        if (table.includes('.')) continue; // fuera de `public` no la expone la API
        if (!rlsEnabled.has(table)) {
            reportError('SEC-RLS-03', file, `La tabla \`${table}\` no tiene RLS activado`);
            continue;
        }
        if (!withPolicy.has(table)) {
            reportError(
                'SEC-RLS-01', file,
                `La tabla \`${table}\` tiene RLS activado pero ninguna migración le define políticas`,
            );
        }
    }
}

// ─── Ejecución ────────────────────────────────────────────────────────────────

for (const dir of targetDirs) {
    scanDirectory(dir);
}

// ─── Checks globales (una sola vez, no por archivo) ──────────────────────────

// SEC-RLS-01/02/03: estado acumulado de políticas RLS sobre supabase/migrations.
auditMigrations();

// ARCH-15/16/17/19: ratchet de disciplina DS.
checkClassDiscipline();

// ARCH-22: una clase del DS que se llama igual que una utilidad "pelada" de
// Tailwind. Tailwind genera SU regla homónima en @layer utilities y se SUMA a
// la del design system en vez de reemplazarla — el síntoma es un estilo extra
// que aparece de la nada (ej. `.overline` dibujando una línea sobre el texto).
{
    const scssPath = path.join(process.cwd(), 'src', 'styles', 'tokens', '_variables.scss');
    try {
        const scss = fs.readFileSync(scssPath, 'utf-8');
        for (const cls of findReservedTailwindClassCollisions(scss)) {
            reportError('ARCH-22', scssPath, `La clase .${cls} coincide con una utilidad bare reservada de Tailwind.`);
        }
    } catch { /* fail-open: si no existe el archivo, otro check lo señalará */ }
    const fieldsPath = path.join(process.cwd(), 'src', 'styles', 'components', '_form-fields.scss');
    try {
        for (const cls of findReservedTailwindClassCollisions(fs.readFileSync(fieldsPath, 'utf-8'))) {
            reportError('ARCH-22', fieldsPath, `La clase .${cls} coincide con una utilidad bare reservada de Tailwind.`);
        }
    } catch { /* fail-open */ }
}

// ARCH-21: freno contra el sprawl del sistema bento. El grid creció por
// acumulación en más de un proyecto; el allowlist obliga a que cada clase nueva
// pase por una revisión explícita en vez de sumarse en silencio.
{
    const bentoScss = path.join(process.cwd(), 'src', 'styles', 'layout', '_bento-grid.scss');
    const allowlistPath = path.join(process.cwd(), 'scripts', 'lib', 'bento-classes.allowlist.json');
    try {
        const current = extractBentoClasses(fs.readFileSync(bentoScss, 'utf-8'));
        const allowlist = JSON.parse(fs.readFileSync(allowlistPath, 'utf-8')).classes;
        const { newClasses, removedClasses } = diffBentoClasses(current, allowlist);

        for (const cls of newClasses) {
            reportError('ARCH-21', bentoScss, `Clase .${cls} definida pero no aprobada en el allowlist.`);
        }
        if (removedClasses.length > 0) {
            console.log(cyan, `   ℹ ARCH-21: ${removedClasses.length} clase(s) del allowlist ya no existen en el CSS (${removedClasses.join(', ')}) — depurá el allowlist.`);
        }
    } catch { /* fail-open */ }
}

// ARCH-18: alias prohibidos dentro del propio @theme.
// ARCH-26: tokens del @theme que colisionan con una escala nativa de Tailwind.
{
    const cssPath = path.join(process.cwd(), 'src', 'tailwind.css');
    try {
        const css = fs.readFileSync(cssPath, 'utf-8');
        for (const alias of findForbiddenThemeAliases(css)) {
            reportError('ARCH-18', cssPath, `Alias prohibido en @theme: ${alias}`);
        }
        for (const c of findThemeTokenCollisions(css)) {
            reportError('ARCH-26', cssPath,
                `${c.token} genera la utilidad de color \`${c.utilidad}\`, que le gana a la nativa de la escala \`${c.prefijo}\`.`);
        }
    } catch { /* fail-open */ }
}

// NAV-01: entradas del menú que no resuelven a ninguna ruta declarada.
// El usuario hace clic y cae en el not-found; nada en el build lo delata.
{
    const rutasPath = path.join(process.cwd(), 'src', 'app', 'app.routes.ts');
    const menuPath = path.join(process.cwd(), 'src', 'app', 'core', 'services', 'menu-config.service.ts');
    try {
        const huerfanos = findDestinosHuerfanos(
            fs.readFileSync(rutasPath, 'utf-8'),
            fs.readFileSync(menuPath, 'utf-8'),
        );
        for (const destino of huerfanos) {
            reportError('NAV-01', menuPath, `El menú apunta a ${destino}, que no existe en app.routes.ts.`);
        }
    } catch { /* fail-open */ }
}

// ARCH-35: .agents/ (adaptador de Antigravity) desfasado respecto de .claude/.
// Antigravity lee las reglas de su copia: una regla corregida en .claude/ y no copiada
// sigue rota para ese agente, y nada más lo delata. Sin el adaptador no hay nada que mirar.
try {
    for (const { file, message } of checkMirrors(process.cwd())) reportError('ARCH-35', path.normalize(file), message);
} catch { /* fail-open */ }

// ICON-01: iconos usados en templates vs registrados en el pick() de app.config.
// Un icono usado y no registrado NO rompe el build: lucide lanza en runtime.
if (iconsUsed.size > 0) {
    const appConfigPath = path.join(process.cwd(), 'src', 'app', 'app.config.ts');
    try {
        const registered = parseRegisteredIcons(fs.readFileSync(appConfigPath, 'utf-8'), ts);
        const missing = [...iconsUsed].filter(i => !registered.has(kebabToPascal(i)));
        if (missing.length > 0) {
            reportError('ICON-01', appConfigPath, `Iconos usados en templates pero NO registrados: ${missing.join(', ')}`);
        }
        if (iconDynamicFiles.size > 0) {
            console.log(cyan, `   ℹ ICON-01: ${iconDynamicFiles.size} archivo(s) usan [name] dinámico — no verificable estáticamente.`);
        }
    } catch { /* fail-open */ }
}

// ─── ARCH-25: contraste AA, con ratchet ──────────────────────────────────────
// Ratcheado por la misma razón que class-discipline: el proyecto arranca con
// deuda de contraste real y bloquear el build hoy no la arregla, sólo frena.
// El baseline fija cuántas fallas se toleran; una más es regresión.
// ═══ ARCH-36…46: lo que vive fuera de src/app y lo que los catálogos prometen ═══
// Detección en scripts/lib (versioned-credentials, test-discipline, pattern-guards,
// shared-roles, harness-scope); acá solo se lee el disco. Excepciones con motivo en
// qa-guardrails.allowlist.json; trinquetes en qa-guardrails.baseline.json, que Koa
// entrega sin crear: tolerancia cero hasta que el proyecto adopte deuda a propósito
// con `npm run lint:arch -- --update-qa-baseline`.
{
    const ROOT = process.cwd();
    const abs = (rel) => path.join(ROOT, rel);
    const readRel = (rel) => { try { return fs.readFileSync(abs(rel), 'utf-8'); } catch { return null; } };
    const readJson = (rel, fallback) => { try { return JSON.parse(fs.readFileSync(abs(rel), 'utf-8')); } catch { return fallback; } };
    const walkRel = (rel, keep, out = []) => {
        if (!fs.existsSync(abs(rel))) return out;
        for (const name of fs.readdirSync(abs(rel))) {
            const child = `${rel}/${name}`;
            if (fs.statSync(abs(child)).isDirectory()) {
                if (name !== 'node_modules' && name !== '.git') walkRel(child, keep, out);
            } else if (keep(child)) out.push(child);
        }
        return out;
    };

    const QA_ALLOW_PATH = 'scripts/lib/qa-guardrails.allowlist.json';
    const QA_BASELINE_PATH = 'scripts/lib/qa-guardrails.baseline.json';
    const allow = readJson(QA_ALLOW_PATH, {});
    const qaBaseline = readJson(QA_BASELINE_PATH, {});
    const UPDATE_QA = process.argv.includes('--update-qa-baseline');

    // ── ARCH-36: credenciales en archivos versionados ──
    const TEXT_EXT = ['.md', '.mdc', '.ts', '.js', '.mjs', '.cjs', '.json', '.html', '.yml', '.yaml', '.sql', '.toml', '.txt'];
    const versionedFiles = () => {
        // Versionados más los nuevos que git no ignora: un archivo recién creado se revisa
        // antes de su primer commit. Sin git (un export), se recorren las carpetas de texto.
        const git = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
            cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
        });
        if (git.status === 0 && git.stdout) return git.stdout.split('\n').filter(Boolean);
        return ['docs', '.claude', '.agents', 'specs', 'indices', 'context', 'e2e', '.github', 'supabase', 'src']
            .flatMap((dir) => walkRel(dir, (f) => !isLocalState(f)));
    };
    const credentials = {};
    // El detector es el de COMMIT-04: el hook mira lo que commitea el agente, y esto lo que commitea una
    // persona desde su terminal (HUE-093).
    const detectorPath = abs('.claude/hooks/lib/datos-sensibles.js');
    const detector = fs.existsSync(detectorPath) ? createRequire(import.meta.url)(detectorPath) : null;
    const sharedNotes = [];
    for (const file of versionedFiles()) {
        if (!TEXT_EXT.some((ext) => file.endsWith(ext))) continue;
        // scripts/ trae los propios detectores y sus casos de ejemplo.
        if (file.startsWith('scripts/') || file === 'package-lock.json' || isUnitTestFixture(file)) continue;
        const text = readRel(file);
        if (text === null) continue;
        const found = findCredentialLiterals(text).length;
        if (found > 0) credentials[file] = found;
        if (detector?.esNotaCompartida(file)) sharedNotes.push([file, text]);
    }
    if (!UPDATE_QA) {
        for (const r of compareCredentialCounts(credentials, qaBaseline.credentials ?? {}).regressions) {
            reportError('ARCH-36', abs(r.file), r.before === 0
                ? 'Una línea trae una contraseña o una clave de servidor de Supabase.'
                : `${r.now} líneas con forma de credencial; la línea base registra ${r.before}.`);
        }
    }

    for (const [file, text] of sharedNotes) {
        for (const h of detector.hallar(text.split('\n'))) {
            const aviso = `Línea ${h.linea}: ${h.tipo}, en una nota que se comparte por git.`;
            if (h.credencial) reportError('ARCH-36', abs(file), aviso);
            else reportWarning('ARCH-36', abs(file), aviso, 'Del historial no sale borrando la línea: si es de una persona, quítalo antes de subir el commit.');
        }
    }

    // ── ARCH-37: tests desactivados, focalizados y esperas fijas ──
    const sum = (files, counter) => files.reduce((t, f) => t + counter(readRel(f) ?? ''), 0);
    const unitSpecs = walkRel('src', (f) => f.endsWith('.spec.ts'));
    const e2eFiles = walkRel('e2e', (f) => f.endsWith('.ts'));
    const vitestConfig = ['vitest.config.ts', 'vitest.config.mts', 'vitest.config.js']
        .map((f) => readRel(f)).find((t) => t !== null) ?? '';
    const testHygiene = {
        unitSkips: sum(unitSpecs, countUnitSkips),
        vitestExcludedSpecs: countVitestExcludedSpecs(vitestConfig),
        e2eFixedWaits: sum(e2eFiles, countFixedWaits),
        e2eSkips: sum(e2eFiles, countE2eSkips),
    };
    const HYGIENE_WHAT = {
        unitSkips: 'tests unitarios desactivados (describe.skip, it.skip, test.todo, xit)',
        vitestExcludedSpecs: 'specs excluidos en la config de Vitest',
        e2eFixedWaits: 'esperas por reloj en e2e (waitForTimeout)',
        e2eSkips: 'saltos en e2e (test.skip, test.fixme)',
    };
    // Los focalizados no tienen línea base: un .only commiteado nunca es deuda aceptable.
    for (const file of [...unitSpecs, ...e2eFiles]) {
        const n = countFocused(readRel(file) ?? '');
        if (n > 0) reportError('ARCH-37', abs(file), `${n} test(s) focalizado(s) (.only / fit / fdescribe): el resto del archivo deja de correr y el runner sigue en verde.`);
    }
    if (!UPDATE_QA) {
        const { regressions, improvements } = compareHygiene(testHygiene, qaBaseline.testHygiene ?? {});
        for (const r of regressions) {
            reportError('ARCH-37', abs(r.metric === 'vitestExcludedSpecs' ? 'vitest.config.ts' : r.metric.startsWith('e2e') ? 'e2e' : 'src'),
                `${HYGIENE_WHAT[r.metric]}: hay ${r.now}; la línea base registra ${r.before}.`);
        }
        if (improvements.length > 0) {
            console.log(cyan, `   ℹ ARCH-37: bajó ${improvements.map((i) => `${i.metric} (${i.before} → ${i.now})`).join(', ')}. Fija la mejora con --update-qa-baseline.`);
        }
    }

    // ── ARCH-38: edge functions y guards de autorización ──
    const FUNCTIONS_DIR = 'supabase/functions';
    if (fs.existsSync(abs(FUNCTIONS_DIR))) {
        const functions = fs.readdirSync(abs(FUNCTIONS_DIR))
            .filter((name) => !name.startsWith('_') && fs.existsSync(abs(`${FUNCTIONS_DIR}/${name}/index.ts`)))
            .map((name) => ({ name, source: readRel(`${FUNCTIONS_DIR}/${name}/index.ts`) ?? '' }));
        const exempt = allow.edgeFunctions?.withoutSharedGuard ?? {};
        for (const name of findUnguardedFunctions(functions, exempt)) {
            reportError('ARCH-38', abs(`${FUNCTIONS_DIR}/${name}/index.ts`),
                'No comprueba quién la llama: ni con `withSupabase`, ni con un guard de _shared/. Con la clave de servicio se salta la RLS: el control de acceso es solo su propio código.');
        }
        for (const { name, reason } of findStaleGuardExemptions(functions, exempt)) {
            reportError('ARCH-38', abs(QA_ALLOW_PATH), `"${name}" figura como exenta, pero ${reason}. Quita la entrada.`);
        }

        // ── ARCH-54 y ARCH-55: el token leído sin verificar y la ruta sacada del pedido, también en _shared/ ──
        const tokenExempt = allow.edgeFunctions?.unverifiedToken ?? {};
        const pathExempt = allow.edgeFunctions?.requestPaths ?? {};
        for (const file of walkRel(FUNCTIONS_DIR, (f) => /\.[cm]?[jt]s$/.test(f) && !/[._](?:test|spec)\.[cm]?[jt]s$/.test(f))) {
            const source = readRel(file) ?? '';
            if (readsUnverifiedToken(source) && !(file in tokenExempt))
                reportError('ARCH-54', abs(file), 'Lee lo que dice un token sin verificar su firma.');
            const datos = file in pathExempt ? [] : requestPathsInStorage(source);
            if (datos.length)
                reportError('ARCH-55', abs(file), `Usa como ruta de Storage lo que vino en el pedido, sin validarlo entero: ${datos.join(', ')}.`);
        }
        for (const file of Object.keys(tokenExempt)) {
            if (!readsUnverifiedToken(readRel(file) ?? ''))
                reportError('ARCH-54', abs(QA_ALLOW_PATH), `${file} figura en edgeFunctions.unverifiedToken, pero ya no existe o ya no lee un token sin verificar. Quita la entrada.`);
        }
        for (const file of Object.keys(pathExempt)) {
            if (!requestPathsInStorage(readRel(file) ?? '').length)
                reportError('ARCH-55', abs(QA_ALLOW_PATH), `${file} figura en edgeFunctions.requestPaths, pero ya no existe o ya no usa el pedido como ruta. Quita la entrada.`);
        }
    }

    // ── ARCH-39 / 40 / 41: migraciones ──
    const MIGRATIONS_DIR = 'supabase/migrations';
    if (fs.existsSync(abs(MIGRATIONS_DIR))) {
        const names = fs.readdirSync(abs(MIGRATIONS_DIR)).filter((n) => n.endsWith('.sql')).sort();
        const load = (after) => names
            .filter((n) => n.slice(0, 14) > after)
            .map((name) => ({ name, sql: readRel(`${MIGRATIONS_DIR}/${name}`) ?? '' }));

        const permAfter = allow.permissionMigrations?.after;
        if (typeof permAfter === 'string') {
            const testsText = walkRel('supabase/tests', (f) => f.endsWith('.sql')).map((f) => readRel(f) ?? '').join('\n');
            for (const name of findUntestedPermissionMigrations(load(permAfter), testsText, {
                after: permAfter, exempt: allow.permissionMigrations?.exempt ?? {},
            })) {
                reportError('ARCH-39', abs(`${MIGRATIONS_DIR}/${name}`),
                    `Crea o cambia una política de RLS, o define una función SECURITY DEFINER, y ningún test de supabase/tests nombra ${name.slice(0, 14)}.`);
            }
        }

        for (const { version, files } of findDuplicateMigrationVersions(names)) {
            reportError('ARCH-40', abs(`${MIGRATIONS_DIR}/${files[1]}`),
                `${files.length} migraciones comparten la versión ${version} (${files.join(', ')}): la CLI aplica una y salta las demás creyéndolas aplicadas.`);
        }

        const destructiveAfter = allow.destructiveMigrations?.after;
        if (typeof destructiveAfter === 'string') {
            for (const { name, operations } of findDestructiveMigrations(load(destructiveAfter), {
                after: destructiveAfter, exempt: allow.destructiveMigrations?.exempt ?? {},
            })) {
                reportError('ARCH-41', abs(`${MIGRATIONS_DIR}/${name}`),
                    `DDL destructivo (${operations.join(', ')}). Volver atrás un deploy revierte el front, no la base: la versión anterior queda leyendo algo que ya no existe.`);
            }
        }
    }

    // ── SEC-RLS-04 a 07 y ARCH-49: permisos y Realtime, sobre el estado acumulado de las migraciones ──
    if (fs.existsSync(abs(MIGRATIONS_DIR))) {
        const esquema = parseMigrations(abs(MIGRATIONS_DIR));
        const permisos = allow.sqlPermissions ?? {};
        if (typeof permisos.after === 'string') {
            // Con el ID literal: `rule-wiring.js` comprueba el cableado leyendo este archivo.
            const reportar = {
                'SEC-RLS-04': (file, message) => reportError('SEC-RLS-04', file, message),
                'SEC-RLS-05': (file, message) => reportError('SEC-RLS-05', file, message),
                'SEC-RLS-06': (file, message) => reportError('SEC-RLS-06', file, message),
                'SEC-RLS-07': (file, message) => reportError('SEC-RLS-07', file, message),
            };
            for (const g of findPermissionGaps(esquema, permisos)) {
                reportar[g.rule](abs(`${MIGRATIONS_DIR}/${g.file}`), g.message);
            }
            for (const nombre of findStalePermissionExemptions(esquema, permisos)) {
                reportError('SEC-RLS-04', abs(QA_ALLOW_PATH), `"${nombre}" figura en sqlPermissions.exempt y ya no hace falta. Quita la entrada.`);
            }
        }
        const conCanal = walkRel('src/app', (f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
            .map((file) => ({ file, source: readRel(file) ?? '' }))
            .filter(({ source }) => source.includes('postgres_changes'));
        for (const { file, tabla } of findUnpublishedRealtimeTables(esquema, conCanal)) {
            reportError('ARCH-49', abs(file),
                `Escucha los cambios de \`${tabla}\` y ninguna migración la publica en supabase_realtime: el canal se conecta y no recibe nada.`);
        }
    }

    // ── ARCH-42 / 43: patrones de los Facades ──
    const facadeFiles = walkRel('src/app', (f) => /\.facade(?:\.service)?\.ts$/.test(f));
    const facadeAllow = allow.facades ?? {};
    const scopeSignals = facadeAllow.scopeSignals ?? [];
    for (const file of facadeFiles) {
        const source = readRel(file) ?? '';
        if (!(file in (facadeAllow.withoutRequestGuard ?? {}))) {
            const signals = scopeSignalsWithoutGuard(source, scopeSignals);
            if (signals.length > 0) {
                reportError('ARCH-42', abs(file),
                    `Lee ${signals.map((s) => `${s}()`).join(', ')} y no declara queryKey(): al cambiar de alcance, lo del anterior queda en pantalla como si fuera del nuevo.`);
            }
        }
        if (!(file in (facadeAllow.withoutSwr ?? {}))) {
            const gaps = swrGaps(source);
            if (gaps.length > 0) {
                reportError('ARCH-43', abs(file),
                    `Define initialize() y le falta ${gaps.join(' y ')}: cada re-visita vuelve a mostrar skeleton, o no hay refresco sin skeleton después de guardar.`);
            }
        }
    }
    for (const key of ['withoutRequestGuard', 'withoutSwr']) {
        for (const file of Object.keys(facadeAllow[key] ?? {})) {
            if (!fs.existsSync(abs(file))) {
                reportError(key === 'withoutSwr' ? 'ARCH-43' : 'ARCH-42', abs(QA_ALLOW_PATH),
                    `${file} figura en facades.${key} y ya no existe. Quita la entrada.`);
            }
        }
    }

    // ── ARCH-48: nada llega al DOM sin pasar por el sanitizador de Angular ──
    const sanitizerExempt = allow.sanitizer?.exempt ?? {};
    for (const file of walkRel('src/app', (f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))) {
        const bypasses = findSanitizerBypasses(readRel(file) ?? '');
        if (bypasses.length > 0 && !(file in sanitizerExempt)) {
            reportError('ARCH-48', abs(file), `Se salta el sanitizador de Angular con ${bypasses.join(', ')}.`);
        }
    }
    for (const file of Object.keys(sanitizerExempt)) {
        if (findSanitizerBypasses(readRel(file) ?? '').length === 0) {
            reportError('ARCH-48', abs(QA_ALLOW_PATH),
                `${file} figura en sanitizer.exempt, pero ya no existe o ya no se salta nada. Quita la entrada.`);
        }
    }

    // ── ARCH-44: rol de los componentes de shared/ ──
    const organismAllow = loadOrganismAllowlist(abs('scripts/lib/shared-organisms.allowlist.json'));
    for (const file of walkRel('src/app/shared', (f) => f.endsWith('.component.ts'))) {
        for (const v of findSharedRoleViolations(readRel(file) ?? '', file, organismAllow)) {
            reportError('ARCH-44', abs(file), v.type === 'dumb-injects-facade'
                ? `Componente Dumb de shared/ inyecta '${v.facade}'.`
                : `Organismo de shared/ inyecta el Facade transversal '${v.facade}'.`);
        }
    }
    for (const file of findStaleOrganisms(organismAllow, (rel) => fs.existsSync(abs(rel)))) {
        reportError('ARCH-44', abs('scripts/lib/shared-organisms.allowlist.json'),
            `${file} figura como organismo y ya no existe. Quita la entrada.`);
    }

    // ── ARCH-45: el catálogo de patrones cita archivos que existen ──
    const patternsText = readRel('docs/PATTERNS.md');
    if (patternsText !== null) {
        for (const missing of findMissingReferences(patternsText, (rel) => fs.existsSync(abs(rel)))) {
            reportError('ARCH-45', abs('docs/PATTERNS.md'), `Manda a partir de \`${missing}\`, que no existe.`);
        }
    }

    // ── ARCH-46: cada regla, antipatrón y skill tiene su alcance declarado ──
    const scopeText = readRel('docs/HARNESS-SCOPE.md');
    if (scopeText !== null) {
        const skillsDir = abs('.claude/skills');
        const pieces = [
            ...walkRel('.claude/rules', (f) => f.endsWith('.md')).map((f) => `rules/${f.split('/').pop()}`),
            ...[...(readRel('indices/ANTI-PATTERNS.md') ?? '').matchAll(/^##+ (AP-\d+)\b/gm)].map((m) => m[1]),
            ...(fs.existsSync(skillsDir)
                ? fs.readdirSync(skillsDir).filter((n) => fs.statSync(path.join(skillsDir, n)).isDirectory()).map((n) => `skills/${n}`)
                : []),
        ];
        const gaps = findScopeGaps([...new Set(pieces)], parseScopeTable(scopeText));
        for (const id of gaps.missing) reportError('ARCH-46', abs('docs/HARNESS-SCOPE.md'), `\`${id}\` existe y la tabla de alcance no la clasifica.`);
        for (const id of gaps.stale) reportError('ARCH-46', abs('docs/HARNESS-SCOPE.md'), `La tabla clasifica \`${id}\`, que ya no existe.`);
        for (const { id, scope } of gaps.invalid) reportError('ARCH-46', abs('docs/HARNESS-SCOPE.md'), `\`${id}\` tiene el alcance "${scope}", que no es uno de: ${SCOPES.join(', ')}.`);
    }

    // ── ARCH-47: preset b2b-app — toda página de features/ llena la ventana ──
    // Solo con el preset declarado en blueprint.json: una app editorial o de consumo
    // quiere scroll normal, y ahí esta regla estorbaría en cada pantalla.
    const presets = readJson('blueprint.json', {}).presets ?? [];
    if (Array.isArray(presets) && presets.includes('b2b-app')) {
        const exceptions = allow.appLike?.exceptions ?? {};
        for (const file of walkRel('src/app/features', (f) => /\.component\.(?:ts|html)$/.test(f))) {
            if (file in exceptions || !hasGridWithoutFillScreen(readRel(file) ?? '')) continue;
            reportError('ARCH-47', abs(file),
                'Declara una .bento-grid sin modificador de pantalla completa. Con el preset b2b-app, app-like es el default de toda página.');
        }
        for (const file of Object.keys(exceptions)) {
            if (!fs.existsSync(abs(file)) || !hasGridWithoutFillScreen(readRel(file) ?? '')) {
                reportError('ARCH-47', abs(QA_ALLOW_PATH),
                    `${file} figura en appLike.exceptions, pero ya no existe o ya es de pantalla completa. Quita la entrada.`);
            }
        }
    }

    if (UPDATE_QA) {
        fs.writeFileSync(abs(QA_BASELINE_PATH), JSON.stringify({
            nota: 'Línea base de los trinquetes ARCH-36 y ARCH-37. Se regenera con `npm run lint:arch -- --update-qa-baseline`. Un valor solo debería bajar: si sube, el diff lo muestra.',
            credentials,
            testHygiene,
        }, null, 2) + '\n');
        console.log(cyan, `   ℹ ARCH-36/37: línea base escrita en ${QA_BASELINE_PATH}.`);
    }
}

const CONTRAST_BASELINE_PATH = path.join(process.cwd(), 'scripts', 'lib', 'contrast.baseline.json');
try {
    const temas = parsearTemas(path.join(process.cwd(), 'src', 'styles', 'tokens', '_variables.scss'));
    const { fallas, sinResolver } = verificarPares(temas);

    let toleradas = [];
    try {
        toleradas = JSON.parse(fs.readFileSync(CONTRAST_BASELINE_PATH, 'utf-8')).toleradas ?? [];
    } catch { /* sin baseline: tolerancia cero */ }

    if (process.argv.includes('--update-contrast-baseline')) {
        fs.writeFileSync(CONTRAST_BASELINE_PATH, JSON.stringify({
            nota: 'Deuda de contraste tolerada. Cada entrada es un par que HOY no pasa AA. Bajar esta lista es el objetivo; crecerla es una regresión.',
            toleradas: fallas.map(f => `${f.tema}:${f.fg}:${f.sobre}`),
        }, null, 2) + '\n');
        console.log(cyan, `   ℹ ARCH-25: baseline de contraste actualizado (${fallas.length} pares tolerados).`);
    } else {
        const tolerado = new Set(toleradas);
        const regresiones = fallas.filter(f => !tolerado.has(`${f.tema}:${f.fg}:${f.sobre}`));
        for (const f of regresiones) {
            reportError('ARCH-25', 'src/styles/tokens/_variables.scss',
                `[${f.tema}] ${f.fg} sobre ${f.sobre} da ${f.ratio}:1 (mínimo ${f.minimo}).`);
        }
        if (fallas.length > 0 && regresiones.length === 0) {
            console.log(cyan, `   ℹ ARCH-25: ${fallas.length} par(es) con deuda de contraste tolerada. Ver contrast.baseline.json.`);
        }
    }

    if (sinResolver.length > 0) {
        console.log(cyan, `   ℹ ARCH-25: ${sinResolver.length} par(es) no evaluables (color-mix u otros).`);
    }
} catch (e) {
    if (e.code === 'ENOENT') {
        console.log(cyan, `   ℹ ARCH-25 no pudo correr: ${e.message}`);
    } else {
        // El archivo está y no se entiende. Advertencia y no nota: una regla apagada con
        // «0 advertencias» al final se lee como verde.
        reportWarning('ARCH-25', 'src/styles/tokens/_variables.scss', `la regla no pudo correr. ${e.message}`,
            'Los tokens del tema claro van en `:root { … }` y los del oscuro en `[data-mode="dark"] { … }`.');
    }
}

console.log('');

// Un verde sobre código que nadie miró es peor que no correr (HUE-080): se dice qué quedó afuera.
const alcance = medirAlcance(process.cwd(), ['core', 'features', 'shared', 'layout']);
if (alcance.hayAfuera) {
    console.log(yellow, `⚠️  Revisé ${alcance.revisados} archivo(s). Casi ninguna regla mira estos otros, que están fuera de core/, features/, shared/ y layout/ de src/app:`);
    for (const { carpeta, archivos } of alcance.afuera) console.log(yellow, `     ${carpeta}/ — ${archivos} archivo(s)`);
    console.log('');
}

if (errors > 0) {
    console.error(red, `❌ Auditoría falló: ${errors} error(es), ${warnings} advertencia(s).`);
    console.error('');
    console.log(yellow, '📋 Reglas validadas:');
    for (const [ruleId, meta] of Object.entries(RULES)) {
        const doc = meta.doc ? ` — ${meta.doc}` : '';
        // Sin corchetes, a propósito: ver el contrato de salida en reportError.
        // `[${ruleId}]` acá le diría a la provocación que las 28 dispararon.
        console.log(`   ${ruleId} — ${meta.name}${doc}`);
    }
    console.log('');
    process.exitCode = 1; // con `process.exit` se pierde parte del informe si va por una tubería
} else {
    console.log(green, `✅ Auditoría completada: ${errors} errores, ${warnings} advertencias.`);
    if (!alcance.hayAfuera) console.log(green, '   El proyecto cumple con todas las reglas arquitectónicas.');
    else if (alcance.revisados > 0) console.log(green, '   Lo que se revisó cumple con las reglas arquitectónicas.');
}
