import { signal, computed } from '@angular/core';
import { toSafeDbMessage } from '@core/utils/db-error.utils';

/**
 * BaseFacade<T> — Clase base para todos los Facades de dominio.
 *
 * Encapsula el patrón SWR (Stale-While-Revalidate) de forma consistente:
 * - Primera carga: muestra skeleton (isLoading = true)
 * - Re-visitas: datos cacheados inmediatos + refresco silencioso en background
 * - Otra consulta (cambió `queryKey()`): lo visible se retira y vuelve el skeleton
 * - Respuestas fuera de orden: se descartan solas, sin que la subclase haga nada
 *
 * Uso:
 * ```ts
 * @Injectable({ providedIn: 'root' })
 * export class ProductosFacade extends BaseFacade<Producto[]> {
 *   private repo = inject(ProductosRepository);
 *
 *   protected override async fetchData(): Promise<Producto[]> {
 *     return this.repo.findAll();
 *   }
 * }
 * ```
 *
 * El Smart Component solo necesita llamar `facade.initialize()` en `ngOnInit`.
 * El patrón SWR se encarga del resto automáticamente.
 */
export abstract class BaseFacade<T> {
  // ── Estado privado ────────────────────────────────────────────────────────

  /** La consulta actual ya cargó bien: lo visible se puede mostrar mientras se refresca. */
  private _initialized = false;

  /** `queryKey()` de la última carga pedida. */
  private _queryKey: string | number | null = null;

  /** Número de la última carga pedida. Una respuesta con un número anterior se descarta. */
  private _loadId = 0;

  protected readonly _data = signal<T | null>(null);
  protected readonly _isLoading = signal(false);
  protected readonly _error = signal<string | null>(null);
  private readonly _refreshFailed = signal(false);

  // ── Estado público (solo lectura) ─────────────────────────────────────────

  readonly data = this._data.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();

  /** No hay datos que mostrar y la carga falló: va con `<app-error-state>`. */
  readonly error = this._error.asReadonly();

  /**
   * Hay datos en pantalla, pero el último refresco falló: pueden estar viejos. Avísalo antes de
   * que alguien decida con ellos, y bloquea las acciones que guardan un valor calculado con ellos.
   */
  readonly refreshFailed = this._refreshFailed.asReadonly();

  /** true cuando ya hay datos cacheados (evita mostrar skeleton en re-visitas). */
  readonly hasData = computed(() => this._data() !== null);

  // ── Contrato abstracto ────────────────────────────────────────────────────

  /**
   * Implementado por cada subclase. Debe obtener y retornar los datos del
   * dominio. NO debe tocar _isLoading ni _data directamente — BaseFacade lo hace.
   * Lanzar un Error para indicar fallo; BaseFacade lo capturará y seteará _error.
   */
  protected abstract fetchData(): Promise<T>;

  /**
   * Qué consulta contestan los datos: el filtro, el período o la sede de la que depende
   * `fetchData()`. Sobreescríbelo si hay uno; con varios, únelos en un texto.
   *
   * Cuando cambia entre una carga y la siguiente, lo visible se retira y vuelve el skeleton: las
   * filas de la sede anterior no son datos viejos de la nueva, son otra respuesta.
   *
   * ```ts
   * protected override queryKey(): string {
   *   return `${this.scope.selectedId()}|${this.periodo()}`;
   * }
   * ```
   */
  protected queryKey(): string | number | null {
    return null;
  }

  // ── API pública ───────────────────────────────────────────────────────────

  /**
   * Inicializa el Facade desde un Smart Component (ngOnInit / constructor / effect).
   *
   * - Primera llamada, u otra consulta: carga completa con skeleton (isLoading = true).
   * - Llamadas posteriores: devuelve datos cacheados + refresca en background.
   */
  async initialize(): Promise<void> {
    const load = this.load();
    // Leer acá una signal del Facade la volvería dependencia del effect() que llamó a
    // initialize(), y cada carga dispararía la siguiente.
    if (!this._initialized) await load;
  }

  /**
   * Convierte un error desconocido en un mensaje seguro para la UI.
   *
   * Delega en `toSafeDbMessage`, que es el único sanitizador del proyecto.
   * Las subclases NO lo sobreescriben: cuando una necesita dejar pasar los
   * mensajes que sus propias funciones SQL levantan con `RAISE EXCEPTION`, los
   * pasa como `tokens` llamando a `toSafeDbMessage` directamente.
   *
   * ```ts
   * catch (e) {
   *   this.toast.error('No se pudo guardar', toSafeDbMessage(e, 'No se pudo guardar', MIS_TOKENS));
   * }
   * ```
   */
  protected static sanitizeError(e: unknown): string {
    return toSafeDbMessage(e, 'Error al cargar los datos. Intenta de nuevo.');
  }

  /**
   * Refresca los datos sin mostrar skeleton.
   * Usar después de mutaciones (INSERT/UPDATE/DELETE) o desde Realtime handlers.
   * Si el fetch falla, los datos stale permanecen visibles y `refreshFailed` avisa.
   */
  protected async refreshSilently(): Promise<void> {
    await this.load();
  }

  /**
   * Una carga, sea la primera o un refresco. Solo la última pedida toca el estado: cambiar de
   * filtro rápido, un refresco después de guardar o un `reset()` dejan atrás a las anteriores.
   */
  private async load(): Promise<void> {
    const id = ++this._loadId;
    const queryKey = this.queryKey();
    if (queryKey !== this._queryKey) {
      this._queryKey = queryKey;
      this._initialized = false;
      this._data.set(null);
    }
    if (!this._initialized) {
      this._isLoading.set(true);
      this._error.set(null);
      this._refreshFailed.set(false);
    }

    try {
      const data = await this.fetchData();
      if (id !== this._loadId) return;
      this._initialized = true;
      this._data.set(data);
      this._error.set(null);
      this._refreshFailed.set(false);
    } catch (e) {
      if (id !== this._loadId) return;
      if (this._initialized) {
        this._refreshFailed.set(true);
      } else {
        // SEC: nunca exponer mensajes internos del servidor (nombres de tabla,
        // detalles de query, stack traces de Supabase). Usar sanitizeError().
        this._error.set(BaseFacade.sanitizeError(e));
      }
    } finally {
      if (id === this._loadId) this._isLoading.set(false);
    }
  }

  /**
   * Resetea el Facade a su estado inicial. Una carga en curso se descarta: su respuesta
   * no vuelve a llenar lo que se acaba de vaciar.
   * Fuerza una carga completa con skeleton en el próximo initialize().
   */
  reset(): void {
    this._loadId++;
    this._initialized = false;
    this._data.set(null);
    this._isLoading.set(false);
    this._error.set(null);
    this._refreshFailed.set(false);
  }

  /**
   * Reintenta la carga desde cero tras un error.
   * Equivale a reset() + initialize() — úsalo como handler de (retry) en
   * el componente app-error-state:
   * ```html
   * <app-error-state [message]="facade.error()!" (retry)="facade.retryLoad()" />
   * ```
   * Para el aviso de `refreshFailed` usa `initialize()`: reintenta sin quitar lo visible.
   */
  async retryLoad(): Promise<void> {
    this.reset();
    await this.initialize();
  }

  /**
   * Sobreescribir en subclases que usen Supabase Realtime.
   * Llamar desde el DestroyRef del Smart Component:
   * ```ts
   * this.destroyRef.onDestroy(() => this.facade.dispose());
   * ```
   */
  dispose(): void {}
}
