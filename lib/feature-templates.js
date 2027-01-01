/**
 * lib/feature-templates.js — Plantillas de código para `generate feature`
 *
 * Variables, todas derivadas del nombre del dominio y del modelo (`featureVars` en generator.js):
 *   {{domain}}    — kebab-case plural       (mis-productos)
 *   {{Domain}}    — PascalCase singular     (Producto)
 *   {{Domains}}   — PascalCase plural       (MisProductos)
 *   {{table}}     — la tabla                (mis_productos)
 *   {{plural}}    — en un texto             (mis productos)
 *   {{Plural}}    — en un título            (Mis productos)
 *   {{singular}}  — en un texto             (producto)
 *
 * Las capas: UI → Facade (BaseFacade) → Repository → SupabaseService.
 * Las pantallas: `templates/.claude/rules/screen-contract.md`. Cabecera baja, un panel que llena,
 * filas, y el formulario en el panel lateral. Los textos van sin género: «Agregar», no «Nuevo».
 */

export const FEATURE_TEMPLATES = {

  // ── 1. Repository ────────────────────────────────────────────────────────

  repository: `import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@core/services/supabase.service';
import { NoRowsAffectedError, StaleRecordError, assertReadOk, assertWriteOk } from '@core/utils/db-error.utils';
import { fetchAllPages } from '@core/utils/paged-fetch.utils';

/**
 * Fila de la tabla \`{{table}}\` devuelta por Supabase.
 * TODO: \`nombre\` es un ejemplo. Cámbialo por las columnas de tu tabla: TypeScript marca dónde más
 * se usa. Tip: \`npm run supabase:types\` genera los tipos.
 */
export interface {{Domain}}Row {
  id: string;
  created_at: string;
  /** La cambia un trigger en cada escritura. Con ella, \`update()\` sabe si alguien guardó antes. */
  updated_at: string;
  nombre: string;
}

/** Lo que escribe la persona: lo demás lo pone la base. */
export type {{Domain}}Input = Omit<{{Domain}}Row, 'id' | 'created_at' | 'updated_at'>;

/**
 * {{Domains}}Repository — acceso tipado a la tabla \`{{table}}\`.
 * ÚNICO lugar que llama .client.from('{{table}}').
 * Los Facades inyectan este repository; la UI nunca lo inyecta directamente.
 *
 * supabase-js no lanza cuando una query falla: \`assertReadOk\` y \`assertWriteOk\` lo hacen por él.
 */
@Injectable({ providedIn: 'root' })
export class {{Domains}}Repository {
  private client = inject(SupabaseService).db;

  /**
   * Todas las filas, de a 1.000: en una sola consulta Supabase corta ahí sin avisar, y la pantalla
   * contaría y buscaría solo entre esas. El \`id\` desempata, para que dos páginas no repitan filas.
   * Con decenas de miles conviene filtrar y paginar en la base.
   */
  async findAll(): Promise<{{Domain}}Row[]> {
    return assertReadOk(
      await fetchAllPages<{{Domain}}Row>((desde, hasta) =>
        this.client
          .from('{{table}}')
          .select('*')
          .order('created_at', { ascending: false })
          .order('id')
          .range(desde, hasta),
      ),
    );
  }

  /** \`null\` si no existe. Si la lectura falla, lanza: no es lo mismo que «no existe». */
  async findById(id: string): Promise<{{Domain}}Row | null> {
    return assertReadOk(await this.client.from('{{table}}').select('*').eq('id', id).maybeSingle());
  }

  async create(payload: {{Domain}}Input): Promise<{{Domain}}Row> {
    const { data } = assertWriteOk(
      await this.client.from('{{table}}').insert(payload).select().single(),
    );
    return data;
  }

  /**
   * Guarda solo si la fila sigue como se leyó, y la devuelve como quedó. \`leido\` es el \`updated_at\`
   * que tenía al abrir el formulario: si otra persona guardó después, lanza en vez de pisarla.
   */
  async update(id: string, patch: Partial<{{Domain}}Input>, leido: string): Promise<{{Domain}}Row> {
    const { data } = assertWriteOk(
      await this.client.from('{{table}}').update(patch).eq('id', id).eq('updated_at', leido).select('*'),
    );
    if (data?.[0]) return data[0];

    // Cero filas y sin error: cambió, ya no está o RLS no deja tocarla.
    const actual = await this.findById(id);
    throw actual && actual.updated_at !== leido ? new StaleRecordError() : new NoRowsAffectedError();
  }

  /** \`requireRows\`: si RLS no deja borrar la fila, Supabase responde sin error y con 0 filas. */
  async remove(id: string): Promise<void> {
    assertWriteOk(await this.client.from('{{table}}').delete().eq('id', id).select('id'), {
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
import type { {{Domain}}Input, {{Domain}}Row } from '@core/repositories/{{domain}}.repository';

@Injectable({ providedIn: 'root' })
export class {{Domains}}Facade extends BaseFacade<{{Domain}}Row[]> {
  private repo = inject({{Domains}}Repository);
  private toast = inject(ToastService);

  // ── Fetch (contrato de BaseFacade) ─────────────────────────────────────

  protected override async fetchData(): Promise<{{Domain}}Row[]> {
    return this.repo.findAll();
  }

  // ── Mutaciones (patrón optimistic-first) ──────────────────────────────

  async crear(payload: {{Domain}}Input): Promise<boolean> {
    const ahora = new Date().toISOString();
    const optimistic: {{Domain}}Row = { id: crypto.randomUUID(), created_at: ahora, updated_at: ahora, ...payload };
    const prev = this._data();
    this._data.update(items => items && [optimistic, ...items]);

    try {
      const created = await this.repo.create(payload);
      this._data.update(items => items?.map(i => i.id === optimistic.id ? created : i) ?? null);
      this.toast.success('Se guardó correctamente');
      return true;
    } catch (e) {
      this._data.set(prev);
      this.toast.error('No se pudo guardar', toSafeDbMessage(e, 'Intenta de nuevo.'));
      return false;
    } finally {
      void this.refreshSilently();
    }
  }

  /** \`leido\`: el \`updated_at\` de la fila que se abrió para editar, no el de la lista, que se refresca sola. */
  async actualizar(id: string, patch: Partial<{{Domain}}Input>, leido: string): Promise<boolean> {
    const prev = this._data();
    this._data.update(items => items?.map(i => i.id === id ? { ...i, ...patch } : i) ?? null);

    try {
      const guardado = await this.repo.update(id, patch, leido);
      this._data.update(items => items?.map(i => i.id === id ? guardado : i) ?? null);
      this.toast.success('Se guardó correctamente');
      return true;
    } catch (e) {
      this._data.set(prev);
      this.toast.error('No se pudo guardar', toSafeDbMessage(e, 'Intenta de nuevo.'));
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
      this.toast.success('Se eliminó correctamente');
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
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { BentoGridLayoutDirective } from '@core/directives/bento-grid-layout.directive';
import { BentoRevealDirective } from '@core/directives/bento-reveal.directive';
import { {{Domains}}Facade } from '@core/facades/{{domain}}.facade';
import type { SectionHeroAction } from '@core/models/section-hero.model';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';
import { ConfirmModalService } from '@core/services/confirm-modal.service';
import { LayoutDrawerFacadeService } from '@core/services/layout-drawer.facade.service';
import { filterBySearch } from '@core/utils/search-filter.utils';
import { AlertCardComponent } from '@shared/components/alert-card/alert-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { SectionHeroComponent } from '@shared/components/section-hero/section-hero.component';
import { SkeletonBlockComponent } from '@shared/components/skeleton-block/skeleton-block.component';
import { RelativeTimePipe } from '@shared/pipes/relative-time.pipe';
import { {{Domains}}FormComponent } from './{{domain}}-form.component';

@Component({
  selector: 'app-{{domain}}',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BentoGridLayoutDirective,
    BentoRevealDirective,
    AlertCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    SectionHeroComponent,
    SkeletonBlockComponent,
    RelativeTimePipe,
  ],
  template: \`
    <div class="bento-grid bento-grid--fill-screen" appBentoReveal appBentoGridLayout>
      <!-- Las cifras que importan van acá, en [kpis]: no en tarjetas sueltas. -->
      <app-section-hero
        density="slim"
        icon="folder-open"
        title="{{Plural}}"
        [actions]="acciones"
        (actionClick)="abrirFormulario()"
      />

      <div class="bento-banner bento-fill card flex flex-col overflow-hidden p-0">
        <div
          class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3"
        >
          <div class="relative w-full @lg:w-72">
            <app-icon
              name="search"
              [size]="16"
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              class="field-input pl-9"
              placeholder="Buscar"
              aria-label="Buscar en {{plural}}"
              data-llm-description="Filters the {{domain}} list by name"
              [value]="busqueda()"
              (input)="busqueda.set($any($event.target).value)"
            />
          </div>
          <p class="text-xs text-text-muted" role="status">{{ resumen() }}</p>
        </div>

        @if (facade.refreshFailed()) {
          <app-alert-card
            class="m-4 shrink-0"
            severity="warning"
            title="Estos datos pueden estar desactualizados"
            actionLabel="Reintentar"
            (action)="facade.initialize()"
          >
            No se pudo cargar la última versión.
          </app-alert-card>
        }

        <div
          class="flex min-h-0 flex-1 flex-col overflow-y-auto"
          [attr.aria-busy]="facade.isLoading() ? 'true' : null"
        >
          @if (facade.error(); as mensaje) {
            <app-error-state class="m-4" [message]="mensaje" (retry)="facade.retryLoad()" />
          } @else if (!facade.hasData()) {
            @for (i of filasDeCarga; track i) {
              <div class="flex flex-col gap-2 border-b border-border-subtle px-4 py-3.5">
                <app-skeleton-block variant="text" width="35%" />
                <app-skeleton-block variant="text" width="20%" />
              </div>
            }
          } @else if (visibles().length > 0) {
            <ul>
              @for (item of enPantalla(); track item.id) {
                <li
                  class="flex items-center gap-1 border-b border-border-subtle px-4 py-2.5 transition-colors hover:bg-elevated"
                >
                  <!-- TODO: los datos de {{Domain}}Row que ayudan a reconocer la fila -->
                  <div class="min-w-0 flex-1">
                    <p class="item-title truncate">{{ item.nombre }}</p>
                    <p class="text-xs text-text-muted">{{ item.created_at | relativeTime }}</p>
                  </div>
                  <button
                    type="button"
                    class="btn-icon"
                    [attr.aria-label]="'Editar ' + item.nombre"
                    data-llm-action="editar-{{domain}}"
                    (click)="abrirFormulario(item)"
                  >
                    <app-icon name="edit" [size]="16" />
                  </button>
                  <button
                    type="button"
                    class="btn-icon"
                    [attr.aria-label]="'Eliminar ' + item.nombre"
                    data-llm-action="eliminar-{{domain}}"
                    (click)="onEliminar(item)"
                  >
                    <app-icon name="trash-2" [size]="16" />
                  </button>
                </li>
              }
            </ul>
            @if (enPantalla().length < visibles().length) {
              <button
                type="button"
                class="btn-secondary m-4 shrink-0 self-center"
                data-llm-action="mostrar-mas-{{domain}}"
                (click)="limite.set(limite() + porTanda)"
              >
                Mostrar más
              </button>
            }
          } @else if (busqueda()) {
            <app-empty-state
              class="flex-1"
              icon="search"
              message="Sin resultados"
              subtitle="Prueba con otras palabras."
              actionLabel="Limpiar la búsqueda"
              actionIcon="x"
              (action)="busqueda.set('')"
            />
          } @else {
            <app-empty-state
              class="flex-1"
              icon="folder-open"
              message="Todavía no hay {{plural}}"
              subtitle="Lo que agregues aparecerá aquí."
              actionLabel="Agregar {{singular}}"
              (action)="abrirFormulario()"
            />
          }
        </div>
      </div>
    </div>
  \`,
})
export class {{Domains}}Component implements OnInit {
  protected readonly facade = inject({{Domains}}Facade);
  private readonly drawer = inject(LayoutDrawerFacadeService);
  private readonly confirmModal = inject(ConfirmModalService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly acciones: SectionHeroAction[] = [
    { id: 'agregar-{{domain}}', label: 'Agregar {{singular}}', icon: 'plus', primary: true },
  ];
  protected readonly filasDeCarga = [1, 2, 3, 4, 5];

  protected readonly busqueda = signal('');
  protected readonly visibles = computed(() =>
    filterBySearch(this.facade.data() ?? [], this.busqueda(), (item) => [item.nombre]),
  );
  // Dibujar miles de filas de una vez traba la pantalla. Se cuenta y se busca entre todas.
  protected readonly porTanda = 100;
  protected readonly limite = signal(this.porTanda);
  protected readonly enPantalla = computed(() => this.visibles().slice(0, this.limite()));
  protected readonly resumen = computed(() => {
    const total = this.facade.data()?.length;
    if (!total) return '';
    return this.busqueda() ? \`\${this.visibles().length} de \${total}\` : \`\${total} en total\`;
  });

  ngOnInit(): void {
    this.facade.initialize();
    this.destroyRef.onDestroy(() => this.facade.dispose());
  }

  protected abrirFormulario(item?: {{Domain}}Row): void {
    this.drawer.open(
      {{Domains}}FormComponent,
      item ? 'Editar {{singular}}' : 'Agregar {{singular}}',
      item ? 'edit' : 'plus',
      undefined,
      { item },
    );
  }

  protected async onEliminar(item: {{Domain}}Row): Promise<void> {
    const confirmado = await this.confirmModal.confirm({
      title: \`¿Eliminar «\${item.nombre}»?\`,
      message: 'No se puede deshacer.',
      severity: 'danger',
      confirmLabel: 'Eliminar',
    });
    if (confirmado) await this.facade.eliminar(item.id);
  }
}
`,

  // ── 4. Formulario en el panel lateral ────────────────────────────────────

  'drawer-form': `import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { {{Domains}}Facade } from '@core/facades/{{domain}}.facade';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';
import { LayoutDrawerFacadeService } from '@core/services/layout-drawer.facade.service';
import { DrawerFormComponent } from '@shared/components/drawer-form/drawer-form.component';

/**
 * Alta y edición de {{plural}}, en el panel lateral: sin \`item\` crea, con \`item\` edita. Se abre desde
 * cualquier pantalla:
 *
 *   drawer.open({{Domains}}FormComponent, 'Agregar {{singular}}', 'plus');
 *
 * con \`drawer = inject(LayoutDrawerFacadeService)\`.
 */
@Component({
  selector: 'app-{{domain}}-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DrawerFormComponent],
  template: \`
    <form [formGroup]="form" (ngSubmit)="onSubmit()" data-llm-form="{{domain}}">
      <app-drawer-form>
        <div class="flex flex-col gap-5">
          <!-- TODO: un bloque como este por cada dato que se escribe -->
          <div class="flex flex-col gap-1.5">
            <label class="field-label" for="{{domain}}-nombre">Nombre</label>
            <input
              id="{{domain}}-nombre"
              type="text"
              class="field-input"
              formControlName="nombre"
              aria-required="true"
              aria-describedby="{{domain}}-nombre-error"
              data-llm-description="Name of the record"
              [class.field-input--invalid]="isInvalid('nombre')"
              [attr.aria-invalid]="isInvalid('nombre')"
            />
            <span id="{{domain}}-nombre-error" class="field-error" aria-live="polite">
              {{ isInvalid('nombre') ? 'Escribe un nombre.' : '' }}
            </span>
          </div>
        </div>

        <ng-container ngProjectAs="[drawer-form-footer]">
          <button type="button" class="btn-secondary" (click)="drawer.requestClose()">
            Cancelar
          </button>
          <button
            type="submit"
            class="btn-primary"
            data-llm-action="guardar-{{domain}}"
            [disabled]="form.invalid || guardando()"
          >
            {{ guardando() ? 'Guardando…' : 'Guardar' }}
          </button>
        </ng-container>
      </app-drawer-form>
    </form>
  \`,
})
export class {{Domains}}FormComponent implements OnInit {
  private readonly facade = inject({{Domains}}Facade);
  protected readonly drawer = inject(LayoutDrawerFacadeService);

  readonly item = input<{{Domain}}Row>();

  protected readonly guardando = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    // \`required\` da por bueno un texto de solo espacios.
    nombre: ['', [Validators.required, Validators.pattern(/\\S/)]],
  });

  constructor() {
    this.drawer.guardUnsavedChanges(() => this.form.dirty);
  }

  ngOnInit(): void {
    const item = this.item();
    if (item) this.form.patchValue(item);
  }

  protected isInvalid(campo: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[campo];
    return control.touched && control.invalid;
  }

  protected async onSubmit(): Promise<void> {
    // Sin el segundo chequeo, un doble clic o un Enter repetido guardan dos veces.
    if (this.form.invalid || this.guardando()) return;
    this.guardando.set(true);
    try {
      const item = this.item();
      const valor = this.form.getRawValue();
      // Si falla, el Facade avisa y el formulario conserva lo escrito.
      const ok = item
        ? await this.facade.actualizar(item.id, valor, item.updated_at)
        : await this.facade.crear(valor);
      if (ok) this.drawer.close();
    } finally {
      this.guardando.set(false);
    }
  }
}
`,

  // ── 5. Repository Spec (stub) ────────────────────────────────────────────

  'repository-spec': `import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { {{Domains}}Repository } from './{{domain}}.repository';
import { SupabaseService } from '@core/services/supabase.service';
import { NoRowsAffectedError, StaleRecordError } from '@core/utils/db-error.utils';

/** Cliente de Supabase que responde \`result\` a cualquier cadena de métodos. */
function buildClientMock(result: { data: unknown; error: unknown }) {
  const query: Record<string, unknown> = {
    then: (resolve: (value: unknown) => void) => resolve(result),
  };
  for (const method of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'range', 'single', 'maybeSingle']) {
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

  it('findAll() devuelve las filas de {{table}}', async () => {
    const { repo, client } = setup({ data: [{ id: 'a' }], error: null });
    expect(await repo.findAll()).toEqual([{ id: 'a' }]);
    expect(client.from).toHaveBeenCalledWith('{{table}}');
  });

  it('findAll() trae todo aunque pase de las 1.000 filas que Supabase da por consulta', async () => {
    const { repo, client } = setup({ data: [], error: null });
    const tabla = Array.from({ length: 2500 }, (_, i) => ({ id: String(i) }));
    const query = client.from();
    query['range'] = vi.fn((desde: number, hasta: number) =>
      Promise.resolve({ data: tabla.slice(desde, hasta + 1), error: null }),
    );
    expect(await repo.findAll()).toHaveLength(2500);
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
    vi.spyOn(repo, 'findById').mockResolvedValue(null);
    await expect(repo.update('a', {}, 'antes')).rejects.toThrow(NoRowsAffectedError);
    await expect(repo.remove('a')).rejects.toThrow(NoRowsAffectedError);
  });

  it('update() no pisa lo que otra persona guardó después de abrir el formulario', async () => {
    const { repo, client } = setup({ data: [], error: null });
    const actual = { id: 'a', created_at: 'antes', updated_at: 'después', nombre: 'Uno' };
    vi.spyOn(repo, 'findById').mockResolvedValue(actual);
    await expect(repo.update('a', {}, 'antes')).rejects.toThrow(StaleRecordError);
    expect(client.from()['eq']).toHaveBeenCalledWith('updated_at', 'antes');
  });

  // TODO: agregar un test para create() y para cada query propia de {{table}}
});
`,

  // ── 6. Facade Spec (stub) ────────────────────────────────────────────────

  'facade-spec': `import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { {{Domains}}Facade } from './{{domain}}.facade';
import { {{Domains}}Repository } from '@core/repositories/{{domain}}.repository';
import { ToastService } from '@core/services/toast.service';
import { NoRowsAffectedError } from '@core/utils/db-error.utils';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';

const MOCK_ITEM: {{Domain}}Row = {
  id: 'test-id-1',
  created_at: '2026-01-01T00:00:00+00:00',
  updated_at: '2026-01-01T00:00:00+00:00',
  nombre: 'Uno',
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
      update:  vi.fn().mockResolvedValue({ ...MOCK_ITEM, nombre: 'Otro' }),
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
    const promise = facade.crear({ nombre: 'Dos' });
    expect(facade.data()!.map(i => i.nombre)).toEqual(['Dos']); // optimistic
    await promise;
  });

  it('crear() — una carga que venía en camino no borra lo creado', async () => {
    await facade.initialize();
    let responder!: (filas: {{Domain}}Row[]) => void;
    repoSpy.findAll.mockReturnValueOnce(new Promise(resolve => (responder = resolve)));
    facade.initialize(); // leyó la BD antes del cambio
    repoSpy.findAll.mockResolvedValue([{ ...MOCK_ITEM, id: 'server-id' }]);

    await facade.crear({ nombre: 'Dos' });
    responder([]);
    await new Promise(resolve => setTimeout(resolve));
    expect(facade.data()!.map(i => i.id)).toEqual(['server-id']);
  });

  it('crear() — rollback si el repo falla', async () => {
    await facade.initialize();
    repoSpy.create.mockRejectedValueOnce(new Error('DB error'));
    await facade.crear({ nombre: 'Dos' });
    expect(facade.data()).toHaveLength(0); // rollback
    expect(toastSpy.error).toHaveBeenCalledTimes(1);
  });

  it('actualizar() — optimistic update: se ve antes de la respuesta', async () => {
    repoSpy.findAll.mockResolvedValue([MOCK_ITEM]);
    await facade.initialize();
    const promise = facade.actualizar(MOCK_ITEM.id, { nombre: 'Otro' }, MOCK_ITEM.updated_at);
    expect(facade.data()!.map(i => i.nombre)).toEqual(['Otro']);
    await promise;
    expect(repoSpy.update).toHaveBeenCalledWith(MOCK_ITEM.id, { nombre: 'Otro' }, MOCK_ITEM.updated_at);
  });

  it('actualizar() — rollback si el repo falla', async () => {
    repoSpy.findAll.mockResolvedValue([MOCK_ITEM]);
    await facade.initialize();
    repoSpy.update.mockRejectedValueOnce(new Error('DB error'));
    await facade.actualizar(MOCK_ITEM.id, { nombre: 'Otro' }, MOCK_ITEM.updated_at);
    expect(facade.data()!.map(i => i.nombre)).toEqual([MOCK_ITEM.nombre]);
    expect(toastSpy.error).toHaveBeenCalledTimes(1);
  });

  it('actualizar() — queda la versión nueva, así editar otra vez enseguida no choca consigo mismo', async () => {
    repoSpy.findAll.mockResolvedValueOnce([MOCK_ITEM]).mockReturnValue(new Promise(() => {}));
    await facade.initialize();
    repoSpy.update.mockResolvedValueOnce({ ...MOCK_ITEM, updated_at: 'nueva' });
    await facade.actualizar(MOCK_ITEM.id, {}, MOCK_ITEM.updated_at);
    expect(facade.data()![0].updated_at).toBe('nueva');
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

  it('eliminar() — si la base no tocó la fila, el toast dice por qué', async () => {
    repoSpy.remove.mockRejectedValueOnce(new NoRowsAffectedError());
    await facade.eliminar(MOCK_ITEM.id);
    expect(toastSpy.success).not.toHaveBeenCalled();
    expect(toastSpy.error).toHaveBeenCalledWith(
      'No se pudo eliminar',
      expect.stringContaining('no tienes permisos'),
    );
  });

  // TODO: agregar tests para métodos adicionales del facade
});
`,

  // ── 7. Detail Facade ─────────────────────────────────────────────────────────

  'facade-detail': `import { Injectable, inject, signal } from '@angular/core';
import { BaseFacade } from '@core/facades/base.facade';
import { {{Domains}}Repository } from '@core/repositories/{{domain}}.repository';
import { ToastService } from '@core/services/toast.service';
import { toSafeDbMessage } from '@core/utils/db-error.utils';
import type { {{Domain}}Input, {{Domain}}Row } from '@core/repositories/{{domain}}.repository';

/**
 * {{Domains}}DetailFacade — el estado de UN {{Domain}}: la ficha.
 *
 * El de la lista, si la hay, es {{Domains}}Facade: los dos leen del mismo Repository.
 */
@Injectable({ providedIn: 'root' })
export class {{Domains}}DetailFacade extends BaseFacade<{{Domain}}Row | null> {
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

  /** \`leido\`: el \`updated_at\` de la ficha que se abrió para editar, no el actual, que se refresca solo. */
  async actualizar(patch: Partial<{{Domain}}Input>, leido: string): Promise<boolean> {
    const id = this._currentId();
    if (!id) return false;

    const prev = this._data();
    this._data.update(item => item ? { ...item, ...patch } : item);

    try {
      const guardado = await this.repo.update(id, patch, leido);
      if (this._currentId() === id) this._data.set(guardado);
      this.toast.success('Se guardó correctamente');
      return true;
    } catch (e) {
      // Si ya se abrió otra ficha, \`prev\` es de la anterior.
      if (this._currentId() === id) this._data.set(prev);
      this.toast.error('No se pudo guardar', toSafeDbMessage(e, 'Intenta de nuevo.'));
      return false;
    } finally {
      void this.refreshSilently();
    }
  }
}
`,

  // ── 8. Smart Detail Page ──────────────────────────────────────────────────

  'smart-page-detail': `import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { BentoGridLayoutDirective } from '@core/directives/bento-grid-layout.directive';
import { BentoRevealDirective } from '@core/directives/bento-reveal.directive';
import { {{Domains}}DetailFacade } from '@core/facades/{{domain}}-detail.facade';
import type { SectionHeroAction } from '@core/models/section-hero.model';
import { LayoutDrawerFacadeService } from '@core/services/layout-drawer.facade.service';
import { AlertCardComponent } from '@shared/components/alert-card/alert-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { SectionHeroComponent } from '@shared/components/section-hero/section-hero.component';
import { SkeletonBlockComponent } from '@shared/components/skeleton-block/skeleton-block.component';
import { AppDatePipe } from '@shared/pipes/app-date.pipe';
import { {{Domains}}DetailFormComponent } from './{{domain}}-detail-form.component';

@Component({
  selector: 'app-{{domain}}-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BentoGridLayoutDirective,
    BentoRevealDirective,
    AlertCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    SectionHeroComponent,
    SkeletonBlockComponent,
    AppDatePipe,
  ],
  template: \`
    <div class="bento-grid bento-grid--fill-screen" appBentoReveal appBentoGridLayout>
      <app-section-hero
        density="slim"
        icon="file-text"
        backRoute="../"
        backLabel="{{Plural}}"
        [title]="titulo()"
        [loading]="facade.isLoading()"
        [actions]="acciones()"
        (actionClick)="onEditar()"
      />

      <div class="bento-banner bento-fill card flex flex-col overflow-hidden p-0">
        @if (facade.refreshFailed()) {
          <app-alert-card
            class="m-4 shrink-0"
            severity="warning"
            title="Estos datos pueden estar desactualizados"
            actionLabel="Reintentar"
            (action)="facade.initialize()"
          >
            No se pudo cargar la última versión.
          </app-alert-card>
        }

        <!-- tabindex: sin él, una ficha larga no se podría recorrer con el teclado. -->
        <div
          role="region"
          aria-label="Datos"
          tabindex="0"
          class="flex min-h-0 flex-1 flex-col overflow-y-auto p-5"
          [attr.aria-busy]="facade.isLoading() ? 'true' : null"
        >
          @if (facade.error(); as mensaje) {
            <app-error-state [message]="mensaje" (retry)="facade.retryLoad()" />
          } @else if (facade.isLoading()) {
            <div class="grid gap-x-8 gap-y-6 @lg:grid-cols-2">
              @for (i of datosDeCarga; track i) {
                <div class="flex flex-col gap-2">
                  <app-skeleton-block variant="text" width="25%" />
                  <app-skeleton-block variant="text" width="60%" />
                </div>
              }
            </div>
          } @else if (facade.data(); as item) {
            <!-- TODO: los datos de {{Domain}}Row. Con varios grupos, un h2.section-title y un dl por cada uno. -->
            <dl class="grid gap-x-8 gap-y-6 @lg:grid-cols-2">
              <div>
                <dt class="micro-label">Nombre</dt>
                <dd class="mt-1 text-sm">{{ item.nombre }}</dd>
              </div>
              <div>
                <dt class="micro-label">Fecha de alta</dt>
                <dd class="mt-1 text-sm">{{ item.created_at | appDate }}</dd>
              </div>
            </dl>
          } @else {
            <app-empty-state
              class="flex-1"
              icon="search"
              message="No encontramos este registro"
              subtitle="Puede que lo hayan eliminado, o que el enlace tenga un error."
            />
          }
        </div>
      </div>
    </div>
  \`,
})
export class {{Domains}}DetailComponent {
  protected readonly facade = inject({{Domains}}DetailFacade);
  private readonly drawer = inject(LayoutDrawerFacadeService);

  /** El \`:id\` de la ruta: lo pone \`withComponentInputBinding()\`. */
  readonly id = input.required<string>();

  protected readonly datosDeCarga = [1, 2, 3, 4];

  // Vacío mientras carga: la cabecera muestra su propio skeleton.
  protected readonly titulo = computed(
    () => this.facade.data()?.nombre ?? (this.facade.isLoading() ? '' : '{{Plural}}'),
  );
  protected readonly acciones = computed<SectionHeroAction[]>(() =>
    this.facade.data()
      ? [{ id: 'editar-{{domain}}', label: 'Editar', icon: 'edit', primary: true }]
      : [],
  );

  constructor() {
    // Ir de una ficha a otra reutiliza el componente: solo cambia el id. Y \`untracked\` para que
    // recargue por eso, y no cada vez que cambian los datos.
    effect(() => {
      const id = this.id();
      untracked(() => void this.facade.loadById(id));
    });
    inject(DestroyRef).onDestroy(() => this.facade.dispose());
  }

  protected onEditar(): void {
    const item = this.facade.data();
    if (!item) return;
    this.drawer.open({{Domains}}DetailFormComponent, 'Editar {{singular}}', 'edit', undefined, { item });
  }
}
`,

  // ── 9. Formulario de la ficha ───────────────────────────────────────────

  'drawer-form-detail': `import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { {{Domains}}DetailFacade } from '@core/facades/{{domain}}-detail.facade';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';
import { LayoutDrawerFacadeService } from '@core/services/layout-drawer.facade.service';
import { DrawerFormComponent } from '@shared/components/drawer-form/drawer-form.component';

/** Edición de {{singular}}, en el panel lateral. La abre la ficha. */
@Component({
  selector: 'app-{{domain}}-detail-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DrawerFormComponent],
  template: \`
    <form [formGroup]="form" (ngSubmit)="onSubmit()" data-llm-form="{{domain}}">
      <app-drawer-form>
        <div class="flex flex-col gap-5">
          <!-- TODO: un bloque como este por cada dato que se escribe -->
          <div class="flex flex-col gap-1.5">
            <label class="field-label" for="{{domain}}-nombre">Nombre</label>
            <input
              id="{{domain}}-nombre"
              type="text"
              class="field-input"
              formControlName="nombre"
              aria-required="true"
              aria-describedby="{{domain}}-nombre-error"
              data-llm-description="Name of the record"
              [class.field-input--invalid]="isInvalid('nombre')"
              [attr.aria-invalid]="isInvalid('nombre')"
            />
            <span id="{{domain}}-nombre-error" class="field-error" aria-live="polite">
              {{ isInvalid('nombre') ? 'Escribe un nombre.' : '' }}
            </span>
          </div>
        </div>

        <ng-container ngProjectAs="[drawer-form-footer]">
          <button type="button" class="btn-secondary" (click)="drawer.requestClose()">
            Cancelar
          </button>
          <button
            type="submit"
            class="btn-primary"
            data-llm-action="guardar-{{domain}}"
            [disabled]="form.invalid || guardando()"
          >
            {{ guardando() ? 'Guardando…' : 'Guardar' }}
          </button>
        </ng-container>
      </app-drawer-form>
    </form>
  \`,
})
export class {{Domains}}DetailFormComponent implements OnInit {
  private readonly facade = inject({{Domains}}DetailFacade);
  protected readonly drawer = inject(LayoutDrawerFacadeService);

  readonly item = input.required<{{Domain}}Row>();

  protected readonly guardando = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    // \`required\` da por bueno un texto de solo espacios.
    nombre: ['', [Validators.required, Validators.pattern(/\\S/)]],
  });

  constructor() {
    this.drawer.guardUnsavedChanges(() => this.form.dirty);
  }

  ngOnInit(): void {
    this.form.patchValue(this.item());
  }

  protected isInvalid(campo: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[campo];
    return control.touched && control.invalid;
  }

  protected async onSubmit(): Promise<void> {
    // Sin el segundo chequeo, un doble clic o un Enter repetido guardan dos veces.
    if (this.form.invalid || this.guardando()) return;
    this.guardando.set(true);
    try {
      // Si falla, el Facade avisa y el formulario conserva lo escrito.
      const ok = await this.facade.actualizar(this.form.getRawValue(), this.item().updated_at);
      if (ok) this.drawer.close();
    } finally {
      this.guardando.set(false);
    }
  }
}
`,

  // ── 10. Detail Facade Spec ────────────────────────────────────────────────

  'facade-detail-spec': `import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { {{Domains}}DetailFacade } from './{{domain}}-detail.facade';
import { {{Domains}}Repository } from '@core/repositories/{{domain}}.repository';
import { ToastService } from '@core/services/toast.service';
import { NoRowsAffectedError } from '@core/utils/db-error.utils';
import type { {{Domain}}Row } from '@core/repositories/{{domain}}.repository';

const MOCK_ITEM: {{Domain}}Row = {
  id: 'test-id-1',
  created_at: '2026-01-01T00:00:00+00:00',
  updated_at: '2026-01-01T00:00:00+00:00',
  nombre: 'Uno',
};

describe('{{Domains}}DetailFacade', () => {
  let facade: {{Domains}}DetailFacade;
  let repoSpy: {
    findById: ReturnType<typeof vi.fn>;
    update:   ReturnType<typeof vi.fn>;
  };
  let toastSpy: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    repoSpy = {
      findById: vi.fn().mockResolvedValue(MOCK_ITEM),
      update:   vi.fn().mockResolvedValue({ ...MOCK_ITEM, nombre: 'Otro' }),
    };
    toastSpy = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: {{Domains}}Repository, useValue: repoSpy },
        { provide: ToastService,          useValue: toastSpy },
      ],
    });

    facade = TestBed.inject({{Domains}}DetailFacade);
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
    const promise = facade.actualizar({ nombre: 'Otro' }, MOCK_ITEM.updated_at);
    expect(facade.data()?.nombre).toBe('Otro');
    await promise;
  });

  it('actualizar() — rollback si el repo falla', async () => {
    await facade.loadById(MOCK_ITEM.id);
    repoSpy.update.mockRejectedValueOnce(new Error('DB error'));
    await facade.actualizar({ nombre: 'Otro' }, MOCK_ITEM.updated_at);
    expect(facade.data()).toEqual(MOCK_ITEM); // rollback
    expect(toastSpy.error).toHaveBeenCalledTimes(1);
  });

  it('actualizar() — si falla con otra ficha abierta, no le pone los datos de la anterior', async () => {
    await facade.loadById(MOCK_ITEM.id);
    let fallar!: (error: Error) => void;
    repoSpy.update.mockReturnValueOnce(new Promise((_, reject) => (fallar = reject)));
    const guardando = facade.actualizar({ nombre: 'Otro' }, MOCK_ITEM.updated_at);

    repoSpy.findById.mockResolvedValue({ ...MOCK_ITEM, id: 'other-id' });
    await facade.loadById('other-id');
    fallar(new Error('DB error'));
    await guardando;
    expect(facade.data()?.id).toBe('other-id');
  });

  it('actualizar() — si la base no tocó la fila, el toast dice por qué', async () => {
    await facade.loadById(MOCK_ITEM.id);
    repoSpy.update.mockRejectedValueOnce(new NoRowsAffectedError());
    await facade.actualizar({}, MOCK_ITEM.updated_at);
    expect(toastSpy.success).not.toHaveBeenCalled();
    expect(toastSpy.error).toHaveBeenCalledWith(
      'No se pudo guardar',
      expect.stringContaining('no tienes permisos'),
    );
  });

  // TODO: agregar tests para métodos adicionales del facade
});
`,

};
