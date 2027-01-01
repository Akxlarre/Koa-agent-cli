#!/usr/bin/env node
/**
 * pre-write-guard.js — PreToolUse Hook (Edit|Write|MultiEdit)
 *
 * Sistema de guardrails que se ejecuta ANTES de cada escritura de archivo.
 * Cuatro capas de protección:
 *
 *   1. (antes FILE PROTECTION: hoy lo pregunta `permissions.ask` de settings.json)
 *   2. DISCOVERY GATE     — Obliga a leer los índices antes de escribir código fuente
 *   3. ARCHITECT GUARD    — Validación rápida de reglas arquitectónicas en el contenido nuevo
 *   4. CONTEXT INJECTION  — Inyecta contexto relevante según el tipo de archivo
 *                           (con dedup de sesión: cada categoría se inyecta solo 1 vez)
 *
 * Exit codes:
 *   0 = permitir la operación (opcionalmente con additionalContext via JSON stdout)
 *   2 = bloquear la operación (stderr se envía a Claude como feedback)
 *
 * Salida JSON (cuando se permite):
 *   { hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: "..." } }
 */

require('./lib/raiz.js').entrar();
const { buscarRaiz } = require('./lib/raiz.js');

const fs = require('fs');
const path = require('path');
const os = require('os');
const session = require('./lib/session.js');
const blueprint = require('./lib/blueprint.js');
const { violacionesSql } = require('./lib/guard-sql.js');
const { coloresDePaleta } = require('./lib/colores.js');

// ─── Read stack from blueprint.json (fail-open, VALIDADO) ────────────────────
// HUE-005: antes era `{ ...STACK, ...bp.stack }`, que acepta cualquier cosa. Un
// `{ supabase: null }` apagaba SEC-RLS-01/02/03 en silencio. Ver lib/blueprint.js.
const STACK = blueprint.readStack(process.cwd()).stack;
const ANIMA = blueprint.servicioDeAnimaciones(process.cwd());

// ─── CIRCUIT BREAKER ─────────────────────────────────────────────────────────
// Un bloqueo con exit 2 es un "no" sin memoria: el agente puede reintentar la
// misma escritura indefinidamente y el guard la rechazara igual cada vez,
// quemando tokens sin avanzar. El breaker cuenta bloqueos identicos por sesion
// y al tercero cambia el mensaje: deja de explicar el arreglo y ordena parar.
const BREAKER_THRESHOLD = 3;

/**
 * Roles de shared/ declarados (ARCH-44). Sin archivo o roto: sin organismos, que es lo
 * más estricto. Es el mismo JSON que lee scripts/lib/shared-roles.js; este hook es
 * CommonJS y no puede importar ese módulo, así que replica solo "organismo sí / no".
 */
function readSharedRoles() {
  const fallback = { organisms: new Set(), uiFacades: ['LayoutDrawerFacadeService'] };
  try {
    const file = path.join(process.cwd(), 'scripts', 'lib', 'shared-organisms.allowlist.json');
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      organisms: new Set(Object.keys(raw.organisms || {})),
      uiFacades: Array.isArray(raw.uiFacades) ? raw.uiFacades : fallback.uiFacades,
    };
  } catch {
    return fallback;
  }
}

/** El archivo como queda despues de escribir. Si no se puede saber, lo que se escribe. */
function contenidoFinal(input, filePath, newContent) {
  const { content, old_string: viejo, replace_all: todas } = input.tool_input || {};
  if (typeof content === 'string') return content;
  try {
    const actual = fs.readFileSync(filePath, 'utf8');
    if (viejo && actual.includes(viejo))
      return todas ? actual.split(viejo).join(newContent) : actual.replace(viejo, () => newContent);
  } catch { /* archivo nuevo, o ilegible */ }
  return newContent;
}

/**
 * Registra un bloqueo y devuelve cuantas veces se repitio el mismo
 * {archivo, motivo} en esta sesion. Fail-open: ante cualquier error de FS
 * devuelve 1, de modo que el guard sigue bloqueando pero sin escalar.
 */
function recordBlock(input, filePath, reason) {
  try {
    const key = `${path.basename(filePath)}::${String(reason).replace(/\s+/g, ' ').slice(0, 120)}`;
    const state = session.readState(input, 'breaker.json', { scope: 'hilo' }) || {};
    state[key] = (state[key] || 0) + 1;
    session.writeState(input, 'breaker.json', state, { scope: 'hilo' });
    return state[key];
  } catch {
    return 1;
  }
}

// SEC-04: Limit stdin to 10 MB to prevent memory exhaustion (DoS) from crafted hook inputs.
const MAX_STDIN_BYTES = 10 * 1024 * 1024;
let data = '';
let dataSize = 0;
process.stdin.on('data', chunk => {
  dataSize += chunk.length;
  if (dataSize > MAX_STDIN_BYTES) {
    process.stderr.write('pre-write-guard: stdin payload exceeds 10 MB limit — aborting (fail-open).\n');
    process.exit(0);
  }
  data += chunk;
});
process.stdin.on('end', () => {
  try {
    const input = JSON.parse(data);
    require('./lib/frenos.js').entrada(input);
    const filePath = input.tool_input?.file_path || input.tool_input?.path || '';
    const newContent = input.tool_input?.new_string || input.tool_input?.content || '';
    const toolName = input.tool_name || '';
    // Dentro del proyecto, la ruta se mira desde su raíz: con la absoluta, un proyecto guardado en
    // `~/shared/mi-app` tenía todos sus archivos «en shared/» y le bloqueaba código correcto.
    const absoluta = path.resolve(filePath);
    const desdeRaiz = path.relative(buscarRaiz(path.dirname(absoluta)) ?? process.cwd(), absoluta);
    const adentro = filePath && !desdeRaiz.startsWith('..') && !path.isAbsolute(desdeRaiz);
    const normalizedPath = (adentro ? desdeRaiz : filePath).replace(/\\/g, '/');

    // Los hooks y settings.json no se frenan acá: `permissions.ask` de settings.json le pregunta a la
    // persona, en todos los modos. El linter y sus excepciones se cambian sin preguntar: lo que dejan de
    // marcar lo informan aviso-controles.js, al terminar, y commit-guard.js, antes del commit.

    // ═══════════════════════════════════════════════════════════════════════
    // 2. DISCOVERY GATE — Leer índices antes de escribir código fuente
    // ═══════════════════════════════════════════════════════════════════════
    const isSourceCode =
      (normalizedPath.includes('src/app/') && !normalizedPath.endsWith('.spec.ts')) ||
      normalizedPath.includes('supabase/migrations/');

    if (isSourceCode) {
      // HUE-002: la clave sale del payload, no de una env var inexistente.
      // El flag vive en el proyecto, asi que dos proyectos ya no lo comparten.
      //
      // HUE-001: el Gate pide INDICES, y comprobaba solo que el flag existiera.
      // `discovery-tracker` lo escribe tambien ante una lectura de `context/`,
      // asi que abrir `context/brief.md` levantaba un bloqueo que dice, con esas
      // palabras, «lee los indices del proyecto». Ahora se exige una linea que
      // nombre `indices/` — que es lo que el mensaje ya pedia.
      //
      // Una lectura de un SUBAGENTE cuenta (ADR-003 §2): delegar el
      // descubrimiento en `discovery-scout` es la ruta que el propio harness
      // recomienda en session-start, y el resumen del scout puede ser mejor que
      // el indice crudo. Estaba pasando sin que nadie lo hubiera decidido; queda
      // decidido, escrito y con test (DUP-004).
      const flag = session.readText(input, 'discovery.flag');
      const descubrioIndices = flag.split('\n').some((l) => l.includes('indices/'));
      if (!descubrioIndices) {
        process.stderr.write(
          `\u{1F50D} DISCOVERY GATE: Debes leer los indices del proyecto ANTES de escribir codigo.\n` +
          `Lee al menos uno de estos archivos primero:\n` +
          `  - indices/COMPONENTS.md\n` +
          `  - indices/SERVICES.md\n` +
          `  - indices/FACADES.md\n` +
          `  - indices/MODELS.md\n` +
          `  - indices/DATABASE.md\n` +
          `  - indices/ANTI-PATTERNS.md\n` +
          `  - indices/DIRECTIVES.md\n` +
          `  - indices/STYLES.md\n` +
          `  - indices/PIPES.md\n` +
          `  - indices/LAYOUTS.md\n` +
          `Esto te ayudara a reutilizar lo que ya existe y no duplicar trabajo.\n` +
          `El bloqueo se levantara automaticamente cuando leas cualquier archivo de indices/.`
        );
        process.exit(2);
      }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 3. ARCHITECT GUARD — Validación rápida de reglas en contenido nuevo
    // ═══════════════════════════════════════════════════════════════════════

    const violations = [];

    // --- TypeScript / HTML checks (solo en src/app/) ---
    if (normalizedPath.includes('src/app/') && (normalizedPath.endsWith('.ts') || normalizedPath.endsWith('.html'))) {

      // Directivas Angular deprecadas
      if (newContent.includes('*ngIf'))
        violations.push('[ARCH-06] Usa @if {} en vez de *ngIf (Angular 17+ control flow)');
      if (newContent.includes('*ngFor'))
        violations.push('[ARCH-06] Usa @for {} en vez de *ngFor (Angular 17+ control flow)');
      if (/\[ngClass\]/.test(newContent))
        violations.push('[ARCH-06] Usa [class.nombre]="expr" en vez de [ngClass]');
      if (/\[ngStyle\]/.test(newContent))
        violations.push('[ARCH-06] Usa [style.prop]="expr" en vez de [ngStyle]');

      // Decoradores deprecados
      if (/@Input\s*\(/.test(newContent))
        violations.push('[ARCH-27] Usa input() signal en vez de @Input() decorator');
      if (/@Output\s*\(/.test(newContent))
        violations.push('[ARCH-27] Usa output() signal en vez de @Output() decorator');

      // ARCH-13: supabase.types.ts es auto-generado — no editar manualmente
      if (/core\/models\/supabase\.types\.ts/.test(normalizedPath))
        violations.push(
          '[ARCH-13] supabase.types.ts es AUTO-GENERADO.\n' +
          '     No lo edites manualmente: ejecuta npm run supabase:types para regenerarlo.\n' +
          '     Las interfaces en dto/ deben EXTENDER de supabase.types.ts.'
        );

            // Import directo de Supabase en capa UI
      if (
        STACK.supabase &&
        (normalizedPath.includes('features/') || normalizedPath.includes('shared/')) &&
        newContent.includes('@supabase/supabase-js')
      )
        violations.push('[ARCH-01] No importar @supabase/supabase-js en la capa UI. Usa un FacadeService.');

      // @angular/animations prohibido siempre
      if (newContent.includes('@angular/animations'))
        violations.push(`[ARCH-05] No usar @angular/animations. En un @if: animate.enter y animate.leave con una clase de _animations.scss. Para lo demas: ${ANIMA}.`);

      // OnPush check — solo para Write (archivo completo) en .component.ts
      if (
        toolName === 'Write' &&
        normalizedPath.endsWith('.component.ts') &&
        newContent.includes('@Component') &&
        !newContent.includes('OnPush')
      )
        violations.push(
          '[ARCH-04] Falta changeDetection: ChangeDetectionStrategy.OnPush en el componente.\n' +
          '     Importa { ChangeDetectionStrategy } de @angular/core.'
        );

      // Colores de la paleta de Tailwind. Los encontrados van al final: el breaker cuenta
      // por el comienzo del mensaje, y cambiar gray por slate es el mismo intento.
      const colores = coloresDePaleta(newContent);
      if (colores.length > 0)
        violations.push(
          '[ARCH-08] No usar colores de la paleta de Tailwind (ej: text-gray-500, bg-red-200): son fijos, no siguen al tema ni a la marca.\n' +
          '     Usa tokens semanticos: text-text-primary, text-text-muted, bg-surface, bg-canvas, var(--ds-brand).\n' +
          `     Encontrado: ${colores.join(', ')}`
        );

      // Dumb component con inject de Facade. El rol no lo da la carpeta: un organismo
      // declarado en scripts/lib/shared-organisms.allowlist.json puede inyectar el
      // Facade de su dominio (lo transversal lo juzga ARCH-44 en el linter, que lee el
      // mismo archivo). La plomería de UI (uiFacades) no cuenta como Facade.
      if (normalizedPath.includes('shared/') && normalizedPath.endsWith('.component.ts')) {
        const roles = readSharedRoles();
        const rel = normalizedPath.slice(Math.max(0, normalizedPath.indexOf('src/app/')));
        const injected = [...newContent.matchAll(/inject\s*\(\s*(\w*Facade\w*)/g)]
          .map((m) => m[1])
          .filter((name) => !roles.uiFacades.includes(name));
        if (injected.length > 0 && !roles.organisms.has(rel))
          violations.push(
            '[ARCH-02] Componentes en shared/ son Dumb: no deben inyectar Facades.\n' +
            '     Solo usan input() y output(). Mueve la logica a un Smart component en features/.\n' +
            '     Si es un organismo (se abre con LayoutDrawerFacadeService.open() y no puede recibir\n' +
            '     inputs), lo declara un humano en scripts/lib/shared-organisms.allowlist.json.'
          );
      }

      // MessageService directo en componentes UI
      if (
        (normalizedPath.includes('features/') || normalizedPath.includes('shared/') || normalizedPath.includes('layout/')) &&
        normalizedPath.endsWith('.component.ts') &&
        /inject\s*\(\s*MessageService\s*\)/.test(newContent)
      )
        violations.push(
          '[ARCH-28] No usar MessageService en componentes: los avisos los dibuja app-toasts.\n' +
          '     Usa ToastService (core/services/toast.service.ts) para toasts efimeros.\n' +
          '     Ver: .claude/rules/notifications.md'
        );

      // ARCH-12: Repository boundary — Facades no acceden a la BD directamente
      if (
        STACK.supabase &&
        normalizedPath.includes('.facade.') &&
        // `\s*`: Prettier parte la cadena y deja `.db` y `.from(` en líneas distintas.
        /\b(?:client|db)\s*\??\.\s*from\s*\(/.test(newContent)
      )
        violations.push(
          '[ARCH-12] No llamar .db.from() ni .client.from() directamente en un Facade.\n' +
          '     Crea o reutiliza un Repository en core/repositories/ e inyectalo en el Facade.\n' +
          '     Ejemplo: inject(ProductosRepository).findAll()\n' +
          '     Ver: .claude/rules/facades.md'
        );

      // LLM-01: Botones submit sin data-llm-action (solo en features/)
      // Los formularios son puntos de mutación críticos — el agente debe saber qué acción realizan.
      if (normalizedPath.includes('features/')) {
        const submitBtnMatches = newContent.match(/<button[^>]*type="submit"[^>]*>/g) || [];
        const submitBtnsWithoutLlm = submitBtnMatches.filter(b => !b.includes('data-llm-action'));
        if (submitBtnsWithoutLlm.length > 0)
          violations.push(
            '[LLM-01] Boton type="submit" sin data-llm-action detectado.\n' +
            '     Los botones de mutacion necesitan semántica explicita para agentes IA.\n' +
            '     Ejemplo: <button type="submit" data-llm-action="crear-producto">\n' +
            '     Ver: .claude/rules/ai-readability.md'
          );
      }

      // LLM-02: Botones destructivos sin data-llm-action (features/ y shared/)
      // Botones con aria-label que indica eliminacion/borrado.
      if (normalizedPath.includes('features/') || normalizedPath.includes('shared/')) {
        const destructiveBtnRe = /<button[^>]*aria-label="[^"]*(?:eliminar|delete|borrar|remove|remov)[^"]*"[^>]*>/gi;
        const destructiveBtns = newContent.match(destructiveBtnRe) || [];
        const destructiveBtnsWithoutLlm = destructiveBtns.filter(b => !b.includes('data-llm-action'));
        if (destructiveBtnsWithoutLlm.length > 0)
          violations.push(
            '[LLM-02] Boton destructivo sin data-llm-action detectado.\n' +
            '     Los botones de eliminacion/borrado necesitan semantica explicita para agentes IA.\n' +
            '     Ejemplo: <button aria-label="Eliminar producto" data-llm-action="delete-producto">\n' +
            '     Ver: .claude/rules/ai-readability.md'
          );
      }
    }


    // --- A11Y checks (solo en templates HTML de src/app/) ---
    if (normalizedPath.includes('src/app/') && normalizedPath.endsWith('.html')) {
      // A11Y-01: <app-icon> que no dice si es decorativo o si significa algo
      const iconTagRe = /<app-icon(?![^>]*(?:aria-label|ariaLabel|\[ariaHidden\]="true"))[^>]*\/>/;
      if (iconTagRe.test(newContent))
        violations.push(
          '[A11Y-01] <app-icon> que no dice si es decorativo o si significa algo.\n' +
          '     Si el boton ya se nombra solo (texto visible o aria-label): [ariaHidden]="true".\n' +
          '     Si el icono significa algo por si mismo: [ariaHidden]="false" ariaLabel="Descripcion".\n' +
          '     Ver: .claude/rules/a11y-spec.md'
        );
    }

    // A11Y-02: una tabla (`.data-table`) sin aria-label ni caption. También en el template de un `.ts`, que es
    // donde Koa escribe el markup (HUE-099). A11Y-01 queda en `.html`: `app-icon` ya nace decorativo, y
    // pedirlo en cada ícono marcaría código correcto.
    if (normalizedPath.includes('src/app/') && /(?:\.html|(?<!\.spec)\.ts)$/.test(normalizedPath)) {
      const sinComentarios = newContent.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '');
      const tablaRe = /<table\b(?=[^>]*\bdata-table\b)(?![^>]*aria-label)[^>]*>/;
      if (tablaRe.test(sinComentarios) && !/<caption\b/.test(contenidoFinal(input, filePath, newContent)))
        violations.push(
          '[A11Y-02] Tabla sin aria-label ni caption.\n' +
          '     Aniade aria-label="Nombre de la tabla" o un <caption>.\n' +
          '     Ver: .claude/rules/a11y-spec.md'
        );
    }
    // --- SCSS / CSS checks (solo en src/) ---
    if (normalizedPath.includes('src/') && (normalizedPath.endsWith('.scss') || normalizedPath.endsWith('.css'))) {
      const isComponentStyle = normalizedPath.includes('src/app/');
      if (isComponentStyle && /@keyframes\s/.test(newContent))
        violations.push(
          '[ARCH-07] No usar @keyframes en estilos de componente: van en src/styles/_animations.scss.\n' +
          `     Para una entrada: appBentoReveal, animate.enter="animate-fade-in-up" o ${ANIMA}.\n` +
          '     Para loops de estado: usar .indicator-live o .badge-pulse del design system.'
        );

      const colores = coloresDePaleta(newContent);
      if (colores.length > 0)
        violations.push(
          '[ARCH-08] No usar colores de la paleta de Tailwind en SCSS (ej: @apply text-gray-500). Usa los tokens: var(--text-muted), var(--bg-surface).\n' +
          `     Encontrado: ${colores.join(', ')}`
        );
    }

    // --- SEC-T03: Secrets in environment files ---
    if (normalizedPath.includes('src/environments/')) {
      // Detect real Supabase keys (JWT, or sb_publishable_/sb_secret_) or project URL in environment files.
      // Placeholders like "your-publishable-key-here" are fine; real keys are not.
      const hasHardcodedKey = /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}|\bsb_(?:publishable|secret)_[\w-]{20,}/.test(newContent);
      const hasRealSupabaseUrl = /https:\/\/[a-z]{20}\.supabase\.co/.test(newContent);
      if (hasHardcodedKey || hasRealSupabaseUrl)
        violations.push(
          '[SEC-ENV-01] Credencial Supabase detectada en environment file.\n' +
          '     NUNCA hardcodear JWTs ni URLs de proyecto en archivos commiteados.\n' +
          '     Usa variables de entorno en CI/CD e inyectalas en el build.\n' +
          '     Ver: src/environments/environment.prod.ts (instrucciones de configuracion)'
        );
    }

    // --- Migraciones SQL: nombre, RLS y permisos (lib/guard-sql.js) ---
    if (normalizedPath.includes('supabase/migrations/')) {
      violations.push(...violacionesSql({
        archivo: path.basename(filePath),
        esNuevo: toolName === 'Write',
        nuevo: newContent,
        final: contenidoFinal(input, filePath, newContent),
      }));
    }

    // --- Reportar violaciones ---
    if (violations.length > 0) {
      // El breaker cuenta por la PRIMERA violacion, no por la lista completa:
      // el agente suele arreglar una y dejar la otra, y el conjunto cambia en
      // cada intento aunque el problema de fondo sea siempre el mismo.
      const attempts = recordBlock(input, filePath, violations[0]);

      if (attempts >= BREAKER_THRESHOLD) {
        process.stderr.write(
          `\u{1F534} CIRCUIT BREAKER: ${attempts} intentos bloqueados por lo mismo en ${path.basename(filePath)}.\n\n` +
          `Violacion persistente:\n  \u274C ${violations[0]}\n\n` +
          `DETENTE. No vuelvas a intentar esta escritura \u2014 el guard la va a rechazar igual.\n` +
          `Ya van ${attempts} rondas y el enfoque no esta funcionando. Haz esto:\n` +
          `  1. Explicale al humano que estas bloqueado y pega la violacion de arriba.\n` +
          `  2. Di que entendiste de la regla y por que tu solucion no la satisface.\n` +
          `  3. Espera indicaciones. Si crees que la regla esta mal aplicada, dilo \u2014 pero no la esquives.\n\n` +
          `NO intentes rodear el guard escribiendo por Bash, renombrando el archivo\n` +
          `ni troceando el cambio en escrituras mas chicas.`
        );
        process.exit(2);
      }

      process.stderr.write(
        `\u{1F6A8} ARCHITECT GUARD: Violaciones detectadas en ${path.basename(filePath)}:\n` +
        violations.map(v => `  \u274C ${v}`).join('\n') +
        `\nCorrige el codigo antes de escribirlo.` +
        (attempts > 1
          ? `\n\n\u26A0\uFE0F  Intento ${attempts}/${BREAKER_THRESHOLD} con la misma violacion. Al ${BREAKER_THRESHOLD}\u00BA se corta y hay que escalar al humano \u2014 cambia de enfoque, no de sintaxis.`
          : '')
      );
      process.exit(2);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 4. CONTEXT INJECTION — Inyectar contexto relevante (con dedup de sesión)
    // ═══════════════════════════════════════════════════════════════════════
    // Cada categoría de archivo se inyecta UNA SOLA VEZ por sesión.
    // Las reglas arquitectónicas ya se cargan vía path-scoped rules (.claude/rules/).
    // Aquí solo se inyecta lo que las reglas no cubren: nombres de componentes
    // existentes, clases de botones, refs a índices, stack-specific reminders.

    // Determinar categoría de contexto para dedup
    const ctxCategory = normalizedPath.includes('features/') ? 'features'
      : normalizedPath.includes('shared/') ? 'shared'
      : normalizedPath.includes('layout/') ? 'layout'
      : normalizedPath.includes('core/repositories/') ? 'repositories'
      : normalizedPath.includes('core/facades/') ? 'facades'
      : normalizedPath.includes('core/services/') ? 'services'
      : normalizedPath.includes('core/utils/') ? 'utils'
      : normalizedPath.includes('core/directives/') ? 'directives'
      : normalizedPath.includes('supabase/migrations/') ? 'migrations'
      : normalizedPath.endsWith('.html') ? 'html'
      : (normalizedPath.endsWith('.scss') || normalizedPath.endsWith('.css')) ? 'scss'
      : null;

    // Dedup: si ya inyectamos esta categoría en esta sesión, salir sin contexto
    if (ctxCategory) {
      // Ambito de HILO (HUE-032): un aviso que consumio un subagente no debe
      // callar al hilo principal, que es el que le habla a la persona.
      const clave = `ctx-${ctxCategory}.json`;
      if (session.readState(input, clave, { scope: 'hilo' })) {
        process.exit(0);
      }
      session.writeState(input, clave, { at: new Date().toISOString() }, { scope: 'hilo' });
    }

    const contextParts = [];

    // --- Componentes Angular (features/ o shared/) ---
    if (normalizedPath.endsWith('.component.ts')) {
      if (normalizedPath.includes('features/')) {
        contextParts.push(
          'SMART component (features/) — reglas completas en: architecture.md + visual-tokens.md + visual-patterns.md.',
          'Componentes disponibles en shared/ (no recrear):',
          '  <app-section-hero density="slim" title [kpis] [actions] /> (la cabecera de toda pantalla)',
          '  <app-empty-state message /> | <app-error-state message (retry) /> | <app-alert-card title /> | <app-tabs [tabs] [activeId] />',
          '  <app-drawer-form> (todo formulario, en el panel lateral) | <app-icon name="kebab-case" [size]="20" /> | <app-skeleton-block variant />',
          'Clases de boton: btn-primary | btn-secondary | btn-ghost (definidas en tailwind.css).',
          'Toast: inject(ToastService) → toast.success() / toast.error(). NUNCA inject(MessageService).',
          `Animaciones: directivas (appBentoReveal, appCardHover), animate.enter="animate-fade-in-up" en un @if, y ${ANIMA} para lo demas.`,
          'Layout: consulta LAYOUTS.md → identifica el arquetipo (dashboard/list/detail/form/auth/analytics/settings/onboarding) antes de estructurar la vista. Pantalla de referencia: features/dashboard/dashboard.component.ts.',
          'Indices: COMPONENTS.md (que existe) | ANTI-PATTERNS.md (que evitar) | LAYOUTS.md (arquetipo de página).',
          'Skills bajo demanda: angular-component | angular-signals | design-system.',
          '[CONTEXTO] context/brief.md — objetivo de la sesión actual. context/domain.md — entidades del negocio.'
        );
      }
      if (normalizedPath.includes('shared/')) {
        contextParts.push(
          'DUMB component (shared/) — solo input() y output(). SIN inject() de Facades.',
          'Si recibe data async: crear {nombre}-skeleton.component.ts colocated.',
          'Clases semanticas (no Tailwind generico):',
          '  .kpi-value / .micro-label | .surface-hero | .surface-glass | .indicator-live | .badge-pulse',
          '  .card / .card-accent (1 por seccion) / .card-tinted',
          'Iconos: <app-icon name="kebab-case" /> SIEMPRE. PROHIBIDO emojis o SVG inline.',
          'Indices: COMPONENTS.md (que existe) | ANTI-PATTERNS.md (que evitar).'
        );
      }
      if (normalizedPath.includes('layout/')) {
        contextParts.push(
          'LAYOUT component — puede inyectar services de core/ directamente.',
          'Dark mode: ThemeService con [data-mode="dark"].'
        );
      }
    }

    // --- Repositories ---
    if (normalizedPath.includes('core/repositories/') && normalizedPath.endsWith('.ts') && !normalizedPath.endsWith('.spec.ts')) {
      contextParts.push(
        'REPOSITORY (core/repositories/) — UNICO lugar donde se llama .db.from().',
        'Un metodo por query. Retorna datos tipados o null. NUNCA retorna el objeto Supabase raw.',
        'Naming: {dominio}.repository.ts. Interface del row colocada en el mismo archivo.',
        'Los Facades inyectan el Repository. La UI NUNCA lo inyecta directamente.',
        'DEBE tener .spec.ts companero (mockear SupabaseService con { db: clientMock }).'
      );
    }

    // --- Facades de dominio (core/facades/) ---
    if (normalizedPath.includes('core/facades/') && normalizedPath.endsWith('.ts') && !normalizedPath.endsWith('.spec.ts')) {
      contextParts.push(
        'FACADE DE DOMINIO (core/facades/) — reglas completas en: facades.md + swr-pattern.md (auto-cargadas).',
        'OBLIGATORIO extender BaseFacade<T> de @core/facades/base.facade.',
        'Inyectar Repositories (core/repositories/) para queries. NUNCA llamar .db.from() directamente.',
        'Mutaciones: patron optimistic-first (prev = _data(), optimistic update, catch → _data.set(prev), finally → refreshSilently()).',
        'Toast: inject(ToastService) para feedback. NUNCA inject(MessageService).',
        'DEBE tener .spec.ts companero.'
      );
    }

    // --- Core Services (core/services/) ---
    if (normalizedPath.includes('core/services/') && normalizedPath.endsWith('.ts') && !normalizedPath.endsWith('.spec.ts')) {
      if (normalizedPath.includes('.facade.')) {
        // AuthFacade — excepción documentada: no extiende BaseFacade, gestiona sesión
        contextParts.push(
          'AUTH FACADE (core/services/) — excepcion: gestiona sesion de usuario, no datos de dominio.',
          'No extiende BaseFacade. Usa onAuthStateChange() de SupabaseService.',
          'Los Facades de dominio van en core/facades/, no aqui.'
        );
      } else if (normalizedPath.includes('.service.')) {
        contextParts.push(
          'CORE SERVICE — la UI NUNCA lo inyecta directamente (solo via Facades).',
          'RxJS para flujos async internos. DEBE tener .spec.ts companero.'
        );
      }
    }

    // --- Migraciones SQL ---
    if (normalizedPath.includes('supabase/migrations/')) {
      contextParts.push(
        'MIGRACION SQL — reglas completas en: database.md (auto-cargada).',
        'Naming: YYYYMMDDHHMMSS_dominio_tipo_descripcion.sql',
        'Idempotente: CREATE TABLE IF NOT EXISTS. SIEMPRE: ALTER TABLE x ENABLE ROW LEVEL SECURITY;',
        'Permisos: un GRANT por tabla, solo con lo que la app usa. Vista: WITH (security_invoker = true).',
        'Funcion SECURITY DEFINER: esquema private y SET search_path = \'\'. En public, REVOKE EXECUTE … FROM PUBLIC, anon.',
        'Esquema actual: indices/DATABASE.md (lo regenera npm run indices:sync, no lo edites a mano).'
      );
    }

    // --- Templates HTML ---
    if (normalizedPath.includes('src/app/') && normalizedPath.endsWith('.html')) {
      contextParts.push(
        'Template Angular — reglas completas en: architecture.md + ai-readability.md (auto-cargadas).',
        'Control flow: @if / @for / @switch. Bindings: [class.x] / [style.x].',
        'Semántica IA: data-llm-action en botones de mutación | data-llm-description en inputs críticos.',
        'Iconos: <app-icon name="..." /> SIEMPRE. Botones: btn-primary | btn-secondary | btn-ghost.',
        'Bento: .bento-grid + [appBentoGridLayout]. Animaciones: appBentoReveal, appCardHover; en un @if, animate.enter="animate-fade-in-up".',
        'Listas, fechas, tablas y dialogos: app-select, app-date-input, .data-table, app-modal (indices/COMPONENTS.md).'
      );
    }

    // --- Estilos SCSS ---
    if (normalizedPath.includes('src/') && (normalizedPath.endsWith('.scss') || normalizedPath.endsWith('.css'))) {
      contextParts.push(
        'Estilos — reglas completas en: visual-tokens.md (auto-cargada).',
        'Tokens: var(--*) de _variables.scss. NO hex hardcodeados.',
        'Layouts: .page-centered / .page-narrow / .page-wide. Grids: .bento-grid.',
        'Motion: @keyframes solo en src/styles/. Clases: .animate-fade-in-up / .animate-fade-in / .animate-fade-out / .animate-stagger.',
        'Consulta indices/STYLES.md para lista completa de tokens y helpers.'
      );
    }

    // --- Pure Utils ---
    if (normalizedPath.includes('core/utils/') && normalizedPath.endsWith('.ts') && !normalizedPath.endsWith('.spec.ts')) {
      contextParts.push(
        'FUNCION PURA (core/utils/) — sin inject(), sin signal(), sin side effects.',
        'Naming: {dominio}.utils.ts. Export via barrel core/utils/index.ts.',
        'DEBE tener .spec.ts companero.'
      );
    }

    // --- Directivas ---
    if (normalizedPath.includes('core/directives/') && normalizedPath.endsWith('.ts')) {
      contextParts.push(
        'DIRECTIVA (core/directives/) — antes de crearla, busca en indices/DIRECTIVES.md si ya existe.',
        'Usar host bindings, inject() para DI.'
      );
    }

    // --- Emitir contexto si hay algo relevante ---
    if (contextParts.length > 0) {
      // Si existe memoria de fallos del linter, mencionar
      try {
        const lessonsPath = path.join(process.cwd(), '.claude', 'temp', 'LESSONS_LEARNED.md');
        if (fs.existsSync(lessonsPath)) {
          contextParts.push(
            '[MEMORIA] .claude/temp/LESSONS_LEARNED.md existe — revisa patrones que ya fallaron antes de repetirlos.'
          );
        }
      } catch (_) { /* ignore */ }

      const context = contextParts.join('\n');
      const output = JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          additionalContext: context
        }
      });
      process.stdout.write(output);
    }

    process.exit(0);
  } catch (e) {
    // Si el hook falla por error interno, permitir la operación (fail-open)
    process.exit(0);
  }
});
