# {{PROJECT_NAME}} — AI Agent Guidelines

> **Universal entry point** for all AI coding assistants (OpenCode, Cursor, Windsurf, Copilot, Codex, etc.).
> If you are Claude Code: `.claude/CLAUDE.md` extends this file with hooks, skills, and memory — use that instead.

## Tech Stack

- Angular 20+ — standalone components, signal-based reactivity, `@if`/`@for` control flow
- Tailwind CSS v4 — semantic tokens only (never arbitrary colors)
- UI pieces are Koa's own (`indices/COMPONENTS.md`) — no component library
- Supabase — PostgreSQL + Auth + Realtime (optional via `--with-supabase`)
- Animations — the browser's own, via directives, `animate.enter` and `MotionService`; no library

---

## Mandatory Session Workflow

**Follow these 5 steps every session. Do not skip or reorder them.**

### 1. DISCOVER — Read before you write

Before touching any file in `src/app/`, read:

- `indices/ANTI-PATTERNS.md` — known pitfalls
- `indices/COMPONENTS.md` — what UI components already exist
- `indices/DATABASE.md` — Supabase tables and RLS policies (if applicable)
- `indices/DIRECTIVES.md` — custom directives
- `indices/FACADES.md` — facade inventory
- `indices/GUARDS.md` — route guards and resolvers
- `indices/LAYOUTS.md` — shells and page layouts
- `indices/MODELS.md` — TypeScript interfaces and models
- `indices/PIPES.md` — custom pipes
- `indices/ROUTES.md` — the route map and its lazy boundaries
- `indices/SERVICES.md` — what services and facades already exist
- `indices/STORES.md` — state stores (if applicable)
- `indices/STYLES.md` — shared styles and tokens
- `indices/USAGE-MAP.md` — who consumes what, and where
- `indices/UTILS.md` — shared helpers

Then read context files if they exist:
- `context/domain.md` — business domain, entities, terminology
- `context/brief.md` — what is being built **today** (session objective)
- `context/learnings.md` — validated insights from past sessions

**Rule: never create something that already exists. Reuse first, create second.**

### 2. PLAN — Define scope before coding

Before writing a single line of code:
- Identify which files you will touch
- Confirm you are not violating architecture rules (see below)
- If the task touches more than 2 files, state your plan explicitly

### 3. EXECUTE — Write code following all rules

- Work one vertical slice at a time: the smallest piece someone can **use**, crossing
  whatever layers it needs (migration → repository → facade → page). Never "all the
  database first, then the UI": nothing works until the end and the diff is unreviewable
- Commit the failing test on its own before the code that makes it pass, and never
  change that test's assertions in the same commit as the code (Claude Code blocks it)
- Reuse existing components, facades, and models
- Every new component goes in the correct folder (see Folder Structure)
- Hooks validate writes automatically in Claude Code — in other tools, self-enforce

### 4. VALIDATE — Verify architecture compliance

After writing code:
- Run `npm run lint:arch` for a full architectural audit
- Confirm no anti-patterns were introduced (see Anti-Patterns section)

### 5. SYNC — Update indices

At the end of every session run `npm run indices:sync`: it regenerates 13 of the 15 indices from the code, between their `AUTO-GENERATED` markers. Anything you write inside those markers is lost on the next run.

Two indices are written by hand, because the code can't tell: `indices/LAYOUTS.md` when you create or change a layout, and `indices/ANTI-PATTERNS.md` when you discover a new pitfall.

---

## Folder Structure (canonical — never deviate)

```
src/
├── app/
│   ├── core/       # Facades, Services, Guards, Models, Utils (infrastructure)
│   ├── features/   # Smart Components (pages — inject Facades, coordinate Dumb)
│   ├── shared/     # Dumb Components (presentational — input()/output() only)
│   └── layout/     # App shell, sidebar, topbar
├── styles/
│   ├── tokens/     # SCSS variables — NEVER hardcode in components
│   └── components/ # Fields, tables, floating panels
supabase/
└── migrations/     # Idempotent SQL — NEVER alter DB manually
```

**Never invent folders outside this structure.**

---

## Architecture Rules

### Facade Pattern (mandatory)

- UI components **NEVER** inject `SupabaseService`, `HttpClient`, or any data client directly
- **ALWAYS** use a `*FacadeService` in `core/` that centralizes state via Signals
- Facades expose data to templates with `toSignal()`
- Facades capture errors with `catchError` and expose an `error` signal

```typescript
@Injectable({ providedIn: 'root' })
export class ExampleFacade {
  private svc = inject(ExampleService);
  readonly items = toSignal(this.svc.items$, { initialValue: [] });
  readonly error = signal<string | null>(null);

  async create(data: CreateDto): Promise<void> {
    const result = await this.svc.create(data);
    if (result.error) this.error.set(result.error.message);
  }
}
```

### Change Detection

- `changeDetection: ChangeDetectionStrategy.OnPush` on **every** component — no exceptions

### Signals & RxJS

| Use | For |
|---|---|
| `signal()` | Synchronous UI state (counters, modals, toggles) |
| `computed()` | Derived state |
| `RxJS` | Async flows in Services |
| `toSignal()` | Expose RxJS streams to templates (in Facades) |

### Template Syntax

| NEVER use | ALWAYS use instead |
|---|---|
| `*ngIf` | `@if` |
| `*ngFor` | `@for` |
| `ngSwitch` | `@switch` |
| `@Input()` | `input()` |
| `@Output()` | `output()` |
| `[ngClass]` | `[class.name]="expr()"` |
| `[ngStyle]` | `[style.prop]="expr()"` |

### Smart vs Dumb Components

- **Dumb (`shared/`)**: Only `input()` and `output()`. No service/facade injection.
- **Smart (`features/`)**: Inject Facades. Coordinate Dumb components.
- **Skeleton**: Every async Dumb component has a colocated `{name}-skeleton.component.ts`

---

## Visual System

### Color Tokens (NEVER hardcode)

| NEVER | ALWAYS |
|---|---|
| `text-red-500`, `text-gray-500`, `bg-white` | `text-text-primary`, `text-text-secondary`, `text-text-muted` |
| `bg-[#hex]`, arbitrary hex | `bg-canvas` (page), `bg-surface` (cards/modals) |
| any Tailwind color utility | `var(--ds-brand)`, `var(--color-primary)` |

### Component Priority

1. Check `indices/COMPONENTS.md` — does it already exist?
2. Use a native element with a Koa class — `.field-input`, `.data-table`, `.checkbox`, `.switch`
3. Build custom — only if 1 and 2 don't cover the need

### Layout

- Every routed page: `.bento-grid.bento-grid--fill-screen` holding `<app-section-hero density="slim">` (title, actions, KPIs) and one `.bento-banner.bento-fill` panel that scrolls inside. Start from `src/app/features/dashboard/dashboard.component.ts`
- The shell already sets the page margins and the available height (`100cqh`): no page padding, no `100vh` math
- Forms open in the side drawer: `LayoutDrawerFacadeService.open()` + `<app-drawer-form>`
- Free-form showcase page only: `.bento-square`, `.bento-wide`, `.bento-tall`, `.bento-feature`, `.bento-hero`
- Only **ONE** `.card-accent` per bento section
- Cards: `.card` (base), `.card-accent` (branded top border), `.card-tinted` (KPI highlight)

### Icons

- NEVER use emojis as UI icons
- ALWAYS use `<app-icon name="kebab-case" [size]="16" />`
- Names match lucide.dev kebab-case (`"trending-up"`, `"trash-2"`)

### Animations

- A screen's entry is `appBentoReveal` on its `.bento-grid`; routes already use `withViewTransitions()`
- Inside an `@if`: `animate.enter="animate-fade-in-up"` and `animate.leave="animate-fade-out"`
- Mouse feedback: `appCardHover`, `appPressFeedback`. Anything else: a method in `MotionService`
- **NEVER** use `@angular/animations`, an animation library, or `@keyframes` in `src/app/` (they go in `src/styles/`)
- Always respect `prefers-reduced-motion`

---

## Database (Supabase)

- Migrations in `supabase/migrations/` — idempotent SQL files
- Naming: `YYYYMMDDHHMMSS_domain_action_description.sql`
- Every table needs both: `GRANT` for the roles that use it (without it, `42501 permission denied`) and
  RLS (Row Level Security) with its policies. Full example: `.claude/rules/database.md`
- **NEVER** modify the database manually — always via migrations
- After writing a migration, run `npm run indices:sync` — `indices/DATABASE.md` is generated from `supabase/migrations/`

### Irreversible operations are the human's call

Writing a migration is your job. **Applying it is not.**

| Command | Why a human runs it |
|---|---|
| `supabase db push`, `migration up --remote` | DDL with no automatic rollback |
| `supabase db reset`, `migration down` | Destroys all data. On the local database, ask first; on a remote one, a human runs it |
| `supabase migration repair` | Rewrites migration history |
| `supabase link` | Decides which database everything after it targets |
| `psql … DROP / TRUNCATE / ALTER` | Schema changes outside versioned migrations |
| `supabase config push`, `secrets set`, `functions delete`, `backups restore` | Change the hosted project, not your copy |

Try the migration on the local database: `npx supabase migration up` applies the pending ones without
deleting anything, and `npm run supabase:test` runs the SQL tests. Then tell the human the exact command
and target environment, and wait. In Claude Code an Approval Gate blocks these commands
automatically (and asks the person before a local reset); in other tools nothing stops you, so this
is on you.

The Supabase MCP server ships `--read-only` and scoped to a single project on
purpose. Do not widen it to work around this rule.

---

## Testing (Vitest)

- Co-located `.spec.ts` files next to source
- Facades and Services: mandatory unit tests
- Utils and pure functions: mandatory tests
- Dumb components with `computed()`: mandatory tests
- Use `vi.fn()` for mocks — not `jasmine.createSpy`
- Use `LucideAngularModule.pick({...})` in TestBed imports

---

## Anti-Patterns (stop and fix if you see these)

| # | Never do | Do instead |
|---|---|---|
| AP-001 | `[ngClass]="{'active': x}"` | `[class.active]="x()"` |
| AP-002 | `@Input() value` / `@Output() change` | `input()` / `output()` |
| AP-003 | `inject(SupabaseService)` in `features/` or `shared/` | Use a `*FacadeService` |
| AP-004 | `text-red-500`, `bg-blue-200`, `#hex` in templates | Semantic tokens only |
| AP-005 | `import { animations } from '@angular/animations'` | `animate.enter` or `MotionService` |

---

## Note for Claude Code users

When running Claude Code, `.claude/CLAUDE.md` extends this file with:
- **Session Start / Prompt Context** hooks that inject the indexes, the session objective, and the out-of-scope list before you can go wrong
- **Hooks** that automatically enforce rules (Discovery Gate, Architect Guard, etc.). Changing a hook or `settings.json` asks the person first
- **Loosened-check notice**: if a change lets through something the last commit did not (an exception, a raised baseline), the person gets the list when the task ends and is asked at commit
- **Circuit Breaker** that stops retry loops after 3 identical blocked writes
- **Approval Gate** on irreversible database operations
- **Skills** (`/angular-component`, `/angular-signals`, `/sync-indices`, `/plan`, `/review`)
- **Subagents** (`discovery-scout`, `arch-auditor`, `index-syncer`, `supabase-schema`, `code-judge`, `security-judge`)
- **Automatic index sync** when a response ends
- **Spec Reflection** that checks the task-spec's done criteria before closing out
- **Context Guardian** that monitors staleness of `context/` files

Antigravity runs the same hooks through `.agents/hooks.json`, if the project was generated with it. In any other tool, enforce these rules manually — no automation backs you up.
