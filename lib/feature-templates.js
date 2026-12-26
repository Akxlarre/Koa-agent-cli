/**
 * lib/feature-templates.js — Plantillas de código para `generate feature`
 *
 * Cada template usa tres variables:
 *   {{domain}}   — kebab-case plural  (ej: productos)
 *   {{Domain}}   — PascalCase singular (ej: Producto)
 *   {{Domains}}  — PascalCase plural   (ej: Productos)
 *
 * Los templates siguen la arquitectura canónica del Blueprint:
 *   UI → Facade (BaseFacade) → Repository → SupabaseService
 */

export const FEATURE_TEMPLATES = {

  // ── 1. Repository ────────────────────────────────────────────────────────

  repository: `import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@core/services/supabase.service';
import { assertReadOk, assertWriteOk } from '@core/utils/db-error.utils';

/**
 * Fila de la tabla \`{{domain}}\` devuelta por Supabase.
 * TODO: reemplaza los campos con los de tu tabla real.
 * Tip: ejecuta \`npm run supabase:types\` para generar tipos automáticamente.
 */
export interface {{Domain}}Row {
  id: string;
  created_at: string;
  // TODO: agregar columnas de la tabla {{domain}}
}

/**
 * {{Domains}}Repository — acceso tipado a la tabla \`{{domain}}\`.
 * ÚNICO lugar que llama .client.from('{{domain}}').
 * Los Facades inyectan este repository; la UI nunca lo inyecta directamente.
 *
 * supabase-js no lanza cuando una query falla: \`assertReadOk\` y \`assertWriteOk\` lo hacen por él.
 */
@Injectable({ providedIn: 'root' })
export class {{Domains}}Repository {
  private client = inject(SupabaseService).db;

  async findAll(): Promise<{{Domain}}Row[]> {
    return assertReadOk(
      await this.client.from('{{domain}}').select('*').order('created_at', { ascending: false }),
    );
  }

  /** \`null\` si no existe. Si la lectura falla, lanza: no es lo mismo que «no existe». */
  async findById(id: string): Promise<{{Domain}}Row | null> {
    return assertReadOk(await this.client.from('{{domain}}').select('*').eq('id', id).maybeSingle());
  }

  async create(payload: Omit<{{Domain}}Row, 'id' | 'created_at'>): Promise<{{Domain}}Row> {
    const { data } = assertWriteOk(
      await this.client.from('{{domain}}').insert(payload).select().single(),
    );
    return data;
  }

  // \`requireRows\`: si RLS no deja tocar la fila, Supabase responde sin error y con 0 filas.

  async update(id: string, patch: Partial<Omit<{{Domain}}Row, 'id' | 'created_at'>>): Promise<void> {
    assertWriteOk(await this.client.from('{{domain}}').update(patch).eq('id', id).select('id'), {
      requireRows: true,
    });
  }

  async remove(id: string): Promise<void> {
    assertWriteOk(await this.client.from('{{domain}}').delete().eq('id', id).select('id'), {
      requireRows: true,
    });
  }
}
`,

  // ── 2. Facade ────────────────────────────────────────────────────────────

  facade: `import { Injectable, inject } from '@angular/core';
import { BaseFacade } from '@core/facades/base.facade';
import { {{Domains}}Repository } from '@core/repositories/{{domain}}.repository';
import { ToastService } from '@core/services/toast.service';
import { toSafeDbMessage } from '@core/utils/db-error.utils';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';

@Injectable({ providedIn: 'root' })
export class {{Domains}}Facade extends BaseFacade<{{Domain}}Row[]> {
  private repo = inject({{Domains}}Repository);
  private toast = inject(ToastService);

  // ── Fetch (contrato de BaseFacade) ─────────────────────────────────────

  protected override async fetchData(): Promise<{{Domain}}Row[]> {
    return this.repo.findAll();
  }

  // ── Mutaciones (patrón optimistic-first) ──────────────────────────────

  async crear(payload: Omit<{{Domain}}Row, 'id' | 'created_at'>): Promise<boolean> {
    const optimistic = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...payload } as {{Domain}}Row;
    const prev = this._data();
    this._data.update(items => items && [optimistic, ...items]);

    try {
      const created = await this.repo.create(payload);
      this._data.update(items => items?.map(i => i.id === optimistic.id ? created : i) ?? null);
      this.toast.success('{{Domain}} creado correctamente');
      return true;
    } catch (e) {
      this._data.set(prev);
      this.toast.error('No se pudo crear', toSafeDbMessage(e, 'Intenta de nuevo.'));
      return false;
    } finally {
      void this.refreshSilently();
    }
  }

  async eliminar(id: string): Promise<boolean> {
    const prev = this._data();
    this._data.update(items => items?.filter(i => i.id !== id) ?? null);

    try {
      await this.repo.remove(id);
      this.toast.success('{{Domain}} eliminado');
      return true;
    } catch (e) {
      this._data.set(prev);
      this.toast.error('No se pudo eliminar', toSafeDbMessage(e, 'Intenta de nuevo.'));
      return false;
    } finally {
      void this.refreshSilently();
    }
  }
}
`,

  // ── 3. Smart Component (página) ──────────────────────────────────────────

  'smart-page': `import {
  Component,
  ChangeDetectionStrategy,
  inject,
  OnInit,
  DestroyRef,
} from '@angular/core';
import { {{Domains}}Facade } from '@core/facades/{{domain}}.facade';
import { ConfirmModalService } from '@core/services/confirm-modal.service';
import { {{Domain}}CardComponent } from '@shared/components/{{domain}}-card/{{domain}}-card.component';
import { {{Domain}}CardSkeletonComponent } from '@shared/components/{{domain}}-card/{{domain}}-card-skeleton.component';
import { AlertCardComponent } from '@shared/components/alert-card/alert-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { BentoGridLayoutDirective } from '@core/directives/bento-grid-layout.directive';

@Component({
  selector: 'app-{{domain}}',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    {{Domain}}CardComponent,
    {{Domain}}CardSkeletonComponent,
    AlertCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    BentoGridLayoutDirective,
  ],
  template: \`
    <div class="bento-grid" appBentoGridLayout>

      @if (facade.isLoading() && !facade.hasData()) {
        @for (_ of skeletons; track $index) {
          <app-{{domain}}-card-skeleton class="bento-square" />
        }
      } @else if (facade.error()) {
        <app-error-state
          class="col-span-full"
          [message]="facade.error()!"
          (retry)="facade.retryLoad()"
        />
      } @else {
        @if (facade.refreshFailed()) {
          <app-alert-card
            class="col-span-full"
            severity="warning"
            title="Estos datos pueden estar desactualizados"
            actionLabel="Reintentar"
            (action)="facade.initialize()"
          >
            No se pudo cargar la última versión.
          </app-alert-card>
        }
        @for (item of facade.data(); track item.id) {
          <app-{{domain}}-card
            class="bento-square"
            [item]="item"
            (eliminar)="onEliminar(item.id)"
          />
        } @empty {
          <app-empty-state class="col-span-full" message="No hay {{domain}} todavía" />
        }
      }

    </div>
  \`,
})
export class {{Domains}}Component implements OnInit {
  protected readonly facade = inject({{Domains}}Facade);
  private readonly confirmModal = inject(ConfirmModalService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly skeletons = Array(6);

  ngOnInit(): void {
    this.facade.initialize();
    this.destroyRef.onDestroy(() => this.facade.dispose());
  }

  protected async onEliminar(id: string): Promise<void> {
    const confirmado = await this.confirmModal.confirm({
      title: '¿Eliminar este registro?',
      message: 'No se puede deshacer.',
      severity: 'danger',
      confirmLabel: 'Eliminar',
    });
    if (confirmado) await this.facade.eliminar(id);
  }
}
`,

  // ── 4. Dumb Card Component ───────────────────────────────────────────────

  'dumb-card': `import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
} from '@angular/core';
import { IconComponent } from '@shared/components/icon/icon.component';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';

@Component({
  selector: 'app-{{domain}}-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: \`
    <div class="card h-full flex flex-col gap-3">

      <!-- TODO: reemplaza con los campos reales de {{Domain}}Row -->
      <p class="text-text-primary font-semibold truncate">{{ item().id }}</p>
      <p class="text-text-muted text-sm">{{ item().created_at }}</p>

      <div class="flex gap-2 mt-auto">
        <button
          class="btn-ghost"
          [attr.aria-label]="'Eliminar ' + item().id"
          data-llm-action="delete-{{domain}}"
          (click)="eliminar.emit()"
        >
          <app-icon name="trash-2" [size]="16" />
        </button>
      </div>

    </div>
  \`,
})
export class {{Domain}}CardComponent {
  readonly item = input.required<{{Domain}}Row>();
  readonly eliminar = output<void>();
}
`,

  // ── 5. Skeleton Card Component ───────────────────────────────────────────

  'dumb-skeleton': `import { Component, ChangeDetectionStrategy } from '@angular/core';
import { SkeletonBlockComponent } from '@shared/components/skeleton-block/skeleton-block.component';

@Component({
  selector: 'app-{{domain}}-card-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonBlockComponent],
  template: \`
    <div class="card h-full flex flex-col gap-3">
      <app-skeleton-block variant="text" />
      <app-skeleton-block variant="text" width="60%" />
      <app-skeleton-block variant="text" width="40%" />
    </div>
  \`,
})
export class {{Domain}}CardSkeletonComponent {}
`,

  // ── 6. Repository Spec (stub) ────────────────────────────────────────────

  'repository-spec': `import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { {{Domains}}Repository } from './{{domain}}.repository';
import { SupabaseService } from '@core/services/supabase.service';

/** Cliente de Supabase que responde \`result\` a cualquier cadena de métodos. */
function buildClientMock(result: { data: unknown; error: unknown }) {
  const query: Record<string, unknown> = {
    then: (resolve: (value: unknown) => void) => resolve(result),
  };
  for (const method of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'single', 'maybeSingle']) {
    query[method] = vi.fn(() => query);
  }
  return { from: vi.fn(() => query) };
}

describe('{{Domains}}Repository', () => {
  function setup(result: { data: unknown; error: unknown }) {
    const client = buildClientMock(result);
    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseService, useValue: { db: client } }],
    });
    return { repo: TestBed.inject({{Domains}}Repository), client };
  }

  it('findAll() devuelve las filas de {{domain}}', async () => {
    const { repo, client } = setup({ data: [{ id: 'a' }], error: null });
    expect(await repo.findAll()).toEqual([{ id: 'a' }]);
    expect(client.from).toHaveBeenCalledWith('{{domain}}');
  });

  it('findById() devuelve null si la fila no existe', async () => {
    const { repo } = setup({ data: null, error: null });
    expect(await repo.findById('a')).toBeNull();
  });

  it('una lectura que falla lanza: no se confunde con «no hay nada»', async () => {
    const { repo } = setup({ data: null, error: { message: 'timeout', code: '57014' } });
    await expect(repo.findAll()).rejects.toThrow('timeout');
    await expect(repo.findById('a')).rejects.toThrow('timeout');
  });

  it('update() y remove() lanzan si no tocaron ninguna fila (RLS)', async () => {
    const { repo } = setup({ data: [], error: null });
    await expect(repo.update('a', {})).rejects.toThrow();
    await expect(repo.remove('a')).rejects.toThrow();
  });

  // TODO: agregar un test para create() y para cada query propia de {{domain}}
});
`,

  // ── 7. Facade Spec (stub) ────────────────────────────────────────────────

  'facade-spec': `import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { {{Domains}}Facade } from './{{domain}}.facade';
import { {{Domains}}Repository } from '@core/repositories/{{domain}}.repository';
import { ToastService } from '@core/services/toast.service';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';

const MOCK_ITEM: {{Domain}}Row = {
  id: 'test-id-1',
  created_at: new Date().toISOString(),
  // TODO: completar con los campos reales de {{Domain}}Row
};

describe('{{Domains}}Facade', () => {
  let facade: {{Domains}}Facade;
  let repoSpy: {
    findAll: ReturnType<typeof vi.fn>;
    create:  ReturnType<typeof vi.fn>;
    remove:  ReturnType<typeof vi.fn>;
    update:  ReturnType<typeof vi.fn>;
  };
  let toastSpy: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    repoSpy = {
      findAll: vi.fn().mockResolvedValue([]),
      create:  vi.fn().mockResolvedValue({ ...MOCK_ITEM, id: 'server-id' }),
      remove:  vi.fn().mockResolvedValue(undefined),
      update:  vi.fn().mockResolvedValue(undefined),
    };
    toastSpy = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: {{Domains}}Repository, useValue: repoSpy },
        { provide: ToastService,          useValue: toastSpy },
      ],
    });

    facade = TestBed.inject({{Domains}}Facade);
  });

  it('should be created', () => {
    expect(facade).toBeTruthy();
  });

  // ── SWR ───────────────────────────────────────────────────────────────────

  it('initialize() — primera carga: llama fetchData y setea data', async () => {
    repoSpy.findAll.mockResolvedValueOnce([MOCK_ITEM]);
    await facade.initialize();
    expect(facade.data()).toHaveLength(1);
    expect(facade.isLoading()).toBe(false);
  });

  it('initialize() — re-entry SWR: no muestra skeleton', async () => {
    await facade.initialize();
    facade.initialize(); // segunda llamada — sin await intencionado
    expect(facade.isLoading()).toBe(false);
  });

  // ── Mutaciones ────────────────────────────────────────────────────────────

  it('crear() — optimistic update: agrega el item antes de la respuesta', async () => {
    await facade.initialize();
    const { id: _id, created_at: _ca, ...payload } = MOCK_ITEM;
    const promise = facade.crear(payload as any);
    expect(facade.data()!.length).toBeGreaterThan(0); // optimistic
    await promise;
  });

  it('crear() — una carga que venía en camino no borra lo creado', async () => {
    await facade.initialize();
    let responder!: (filas: {{Domain}}Row[]) => void;
    repoSpy.findAll.mockReturnValueOnce(new Promise(resolve => (responder = resolve)));
    facade.initialize(); // leyó la BD antes del cambio
    repoSpy.findAll.mockResolvedValue([{ ...MOCK_ITEM, id: 'server-id' }]);

    await facade.crear({} as any);
    responder([]);
    await new Promise(resolve => setTimeout(resolve));
    expect(facade.data()!.map(i => i.id)).toEqual(['server-id']);
  });

  it('crear() — rollback si el repo falla', async () => {
    await facade.initialize();
    repoSpy.create.mockRejectedValueOnce(new Error('DB error'));
    const { id: _id, created_at: _ca, ...payload } = MOCK_ITEM;
    await facade.crear(payload as any);
    expect(facade.data()).toHaveLength(0); // rollback
    expect(toastSpy.error).toHaveBeenCalledTimes(1);
  });

  it('eliminar() — optimistic delete: elimina inmediatamente', async () => {
    repoSpy.findAll.mockResolvedValueOnce([MOCK_ITEM]);
    await facade.initialize();
    facade.eliminar(MOCK_ITEM.id);
    expect(facade.data()!.find(i => i.id === MOCK_ITEM.id)).toBeUndefined();
  });

  it('eliminar() — rollback si el repo falla', async () => {
    repoSpy.findAll.mockResolvedValue([MOCK_ITEM]);
    await facade.initialize();
    repoSpy.remove.mockRejectedValueOnce(new Error('DB error'));
    await facade.eliminar(MOCK_ITEM.id);
    expect(facade.data()).toHaveLength(1); // rollback
    expect(toastSpy.error).toHaveBeenCalledTimes(1);
  });

  // TODO: agregar tests para métodos adicionales del facade
});
`,

  // ── 8. Detail Facade ─────────────────────────────────────────────────────────

  'facade-detail': `import { Injectable, inject, signal } from '@angular/core';
import { BaseFacade } from '@core/facades/base.facade';
import { {{Domains}}Repository } from '@core/repositories/{{domain}}.repository';
import { ToastService } from '@core/services/toast.service';
import { toSafeDbMessage } from '@core/utils/db-error.utils';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';

/**
 * {{Domains}}Facade (detail) — gestiona el estado de UN único {{Domain}}.
 * Úsalo en páginas de ficha detalle (arquetipo: detail).
 *
 * Para páginas de lista usa el facade base (facade.ts).
 */
@Injectable({ providedIn: 'root' })
export class {{Domains}}Facade extends BaseFacade<{{Domain}}Row | null> {
  private repo = inject({{Domains}}Repository);
  private toast = inject(ToastService);

  /** ID actualmente cargado — privado, solo para fetchData. */
  private _currentId = signal<string | null>(null);

  // ── fetchData (contrato de BaseFacade) ────────────────────────────────────

  protected override async fetchData(): Promise<{{Domain}}Row | null> {
    const id = this._currentId();
    return id ? this.repo.findById(id) : null;
  }

  // ── Carga por ID ─────────────────────────────────────────────────────────

  /**
   * Carga el {{Domain}} con el ID dado.
   * - Si el ID cambia: resetea el estado y hace fetch completo.
   * - Si el ID es el mismo: aplica SWR (muestra dato cacheado, refresca en segundo plano).
   */
  async loadById(id: string): Promise<void> {
    if (this._currentId() !== id) {
      this._currentId.set(id);
      this.reset();
    }
    await this.initialize();
  }

  // ── Mutación: actualizar ─────────────────────────────────────────────────

  async actualizar(patch: Partial<Omit<{{Domain}}Row, 'id' | 'created_at'>>): Promise<boolean> {
    const id = this._currentId();
    if (!id) return false;

    const prev = this._data();
    this._data.update(item => item ? { ...item, ...patch } : item);

    try {
      await this.repo.update(id, patch);
      this.toast.success('{{Domain}} actualizado correctamente');
      return true;
    } catch (e) {
      // Si ya se abrió otra ficha, \`prev\` es de la anterior.
      if (this._currentId() === id) this._data.set(prev);
      this.toast.error('No se pudo actualizar', toSafeDbMessage(e, 'Intenta de nuevo.'));
      return false;
    } finally {
      void this.refreshSilently();
    }
  }
}
`,

  // ── 9. Smart Detail Page ──────────────────────────────────────────────────

  'smart-page-detail': `import {
  Component,
  ChangeDetectionStrategy,
  inject,
  OnInit,
  DestroyRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { {{Domains}}Facade } from '@core/facades/{{domain}}.facade';
import { AlertCardComponent } from '@shared/components/alert-card/alert-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';

@Component({
  selector: 'app-{{domain}}-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AlertCardComponent, ErrorStateComponent],
  template: \`
    @if (facade.isLoading() && !facade.hasData()) {
      <div class="card"><p class="text-text-muted">Cargando...</p></div>

    } @else if (facade.error()) {
      <app-error-state
        [message]="facade.error()!"
        (retry)="facade.retryLoad()"
      />

    } @else if (!facade.data()) {
      <div class="card"><p class="text-text-muted">{{Domain}} no encontrado.</p></div>

    } @else {

      @if (facade.refreshFailed()) {
        <app-alert-card
          class="mb-6"
          severity="warning"
          title="Estos datos pueden estar desactualizados"
          actionLabel="Reintentar"
          (action)="facade.initialize()"
        >
          No se pudo cargar la última versión.
        </app-alert-card>
      }

      <!-- Header: .card-accent (máx. 1 por vista) -->
      <div class="card card-accent flex items-center justify-between mb-6">
        <div>
          <!-- TODO: reemplaza con los campos descriptivos de {{Domain}}Row -->
          <h1 class="text-text-primary font-semibold">{{ facade.data()!.id }}</h1>
          <p class="text-text-muted text-sm">{{ facade.data()!.created_at }}</p>
        </div>
        <div class="flex gap-2">
          <button class="btn-ghost" data-llm-action="editar-{{domain}}" (click)="onEditar()">Editar</button>
          <button class="btn-ghost" (click)="onVolver()">Volver</button>
        </div>
      </div>

      <!-- Grid principal: 2/3 contenido + 1/3 lateral -->
      <div class="grid grid-cols-3 gap-6">

        <div class="col-span-2 flex flex-col gap-6">
          <div class="card">
            <!-- TODO: campos principales de {{Domain}}Row -->
            <p class="text-text-secondary">Sección principal</p>
          </div>
        </div>

        <aside class="flex flex-col gap-6">
          <div class="card">
            <!-- TODO: metadatos / acciones secundarias -->
            <p class="text-text-muted text-sm">Panel lateral</p>
          </div>
        </aside>

      </div>
    }
  \`,
})
export class {{Domains}}DetailComponent implements OnInit {
  protected readonly facade = inject({{Domains}}Facade);
  private readonly route    = inject(ActivatedRoute);
  private readonly router   = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id')!;
    this.facade.loadById(id);
    this.destroyRef.onDestroy(() => this.facade.dispose());
  }

  protected onEditar(): void {
    // TODO: abrir <app-drawer> inline o navegar a /{{domain}}/:id/edit
  }

  protected onVolver(): void {
    this.router.navigate(['../'], { relativeTo: this.route });
  }
}
`,

  // ── 10. Smart Form Page ───────────────────────────────────────────────────

  'smart-page-form': `import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { {{Domains}}Facade } from '@core/facades/{{domain}}.facade';

@Component({
  selector: 'app-{{domain}}-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: \`
    <div class="page-narrow">

      <!-- Breadcrumb + título plano (arquetipo form: sin hero visual) -->
      <div class="mb-6">
        <p class="text-text-muted text-sm">
          <span
            class="hover:text-text-primary cursor-pointer"
            (click)="onVolver()"
          >{{Domains}}</span>
          / Nuevo
        </p>
        <h1 class="text-text-primary font-semibold mt-1">Nuevo {{Domain}}</h1>
      </div>

      <form [formGroup]="form" (ngSubmit)="onSubmit()" class="card flex flex-col gap-4">

        <!-- TODO: reemplaza con los campos reales de {{Domain}}Row (excluye id y created_at) -->
        <div class="flex flex-col gap-1">
          <label class="field-label" for="exampleField">
            Campo de ejemplo
          </label>
          <input
            id="exampleField"
            type="text"
            class="field-input"
            formControlName="exampleField"
            placeholder="Escribe aquí..."
          />
        </div>

        <div class="flex justify-end gap-2 mt-2">
          <button type="button" class="btn-ghost" (click)="onVolver()">
            Cancelar
          </button>
          <button
            type="submit"
            class="btn-primary"
            data-llm-action="crear-{{domain}}"
            [disabled]="form.invalid || isSaving()"
          >
            {{ isSaving() ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>

      </form>
    </div>
  \`,
})
export class {{Domains}}FormComponent {
  private readonly facade = inject({{Domains}}Facade);
  private readonly fb     = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route  = inject(ActivatedRoute);

  protected readonly isSaving = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    // TODO: agregar los campos de {{Domain}}Row (excepto id y created_at)
    exampleField: ['', Validators.required],
  });

  protected async onSubmit(): Promise<void> {
    // Sin el segundo chequeo, un doble clic o un Enter repetido guardan dos veces.
    if (this.form.invalid || this.isSaving()) return;
    this.isSaving.set(true);
    try {
      // Si falla, el Facade avisa y el formulario conserva lo escrito.
      const ok = await this.facade.crear(this.form.getRawValue() as any);
      if (ok) this.router.navigate(['../'], { relativeTo: this.route });
    } finally {
      this.isSaving.set(false);
    }
  }

  protected onVolver(): void {
    this.router.navigate(['../'], { relativeTo: this.route });
  }
}
`,

  // ── 11. Detail Facade Spec ────────────────────────────────────────────────

  'facade-detail-spec': `import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { {{Domains}}Facade } from './{{domain}}.facade';
import { {{Domains}}Repository } from '@core/repositories/{{domain}}.repository';
import { ToastService } from '@core/services/toast.service';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';

const MOCK_ITEM: {{Domain}}Row = {
  id: 'test-id-1',
  created_at: new Date().toISOString(),
  // TODO: completar con los campos reales de {{Domain}}Row
};

describe('{{Domains}}Facade (detail)', () => {
  let facade: {{Domains}}Facade;
  let repoSpy: {
    findById: ReturnType<typeof vi.fn>;
    update:   ReturnType<typeof vi.fn>;
  };
  let toastSpy: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    repoSpy = {
      findById: vi.fn().mockResolvedValue(MOCK_ITEM),
      update:   vi.fn().mockResolvedValue(undefined),
    };
    toastSpy = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: {{Domains}}Repository, useValue: repoSpy },
        { provide: ToastService,          useValue: toastSpy },
      ],
    });

    facade = TestBed.inject({{Domains}}Facade);
  });

  it('should be created', () => {
    expect(facade).toBeTruthy();
  });

  // ── loadById ──────────────────────────────────────────────────────────────

  it('loadById() — primera carga: setea data y sale de loading', async () => {
    await facade.loadById(MOCK_ITEM.id);
    expect(facade.data()).toEqual(MOCK_ITEM);
    expect(facade.isLoading()).toBe(false);
  });

  it('loadById() — mismo ID (SWR): no muestra skeleton', async () => {
    await facade.loadById(MOCK_ITEM.id);
    facade.loadById(MOCK_ITEM.id); // segunda llamada sin await — SWR
    expect(facade.isLoading()).toBe(false); // stale data disponible inmediatamente
  });

  it('loadById() — ID diferente: resetea el estado y hace fetch limpio', async () => {
    await facade.loadById(MOCK_ITEM.id);
    repoSpy.findById.mockResolvedValueOnce({ ...MOCK_ITEM, id: 'other-id' });
    await facade.loadById('other-id');
    expect(facade.data()?.id).toBe('other-id');
  });

  it('loadById() — not found: data es null', async () => {
    repoSpy.findById.mockResolvedValueOnce(null);
    await facade.loadById('nonexistent');
    expect(facade.data()).toBeNull();
  });

  // ── actualizar ────────────────────────────────────────────────────────────

  it('actualizar() — optimistic update: refleja el patch antes de la respuesta', async () => {
    await facade.loadById(MOCK_ITEM.id);
    const patch = { /* TODO: un campo real de {{Domain}}Row */ } as any;
    const promise = facade.actualizar(patch);
    expect(facade.data()).toMatchObject({ ...MOCK_ITEM, ...patch });
    await promise;
  });

  it('actualizar() — rollback si el repo falla', async () => {
    await facade.loadById(MOCK_ITEM.id);
    repoSpy.update.mockRejectedValueOnce(new Error('DB error'));
    await facade.actualizar({ /* TODO */ } as any);
    expect(facade.data()).toEqual(MOCK_ITEM); // rollback
    expect(toastSpy.error).toHaveBeenCalledTimes(1);
  });

  it('actualizar() — si falla con otra ficha abierta, no le pone los datos de la anterior', async () => {
    await facade.loadById(MOCK_ITEM.id);
    let fallar!: (error: Error) => void;
    repoSpy.update.mockReturnValueOnce(new Promise((_, reject) => (fallar = reject)));
    const guardando = facade.actualizar({} as any);

    repoSpy.findById.mockResolvedValue({ ...MOCK_ITEM, id: 'other-id' });
    await facade.loadById('other-id');
    fallar(new Error('DB error'));
    await guardando;
    expect(facade.data()?.id).toBe('other-id');
  });

  // TODO: agregar tests para métodos adicionales del facade
});
`,

};
