import {
  signalStore,
  withState,
  withComputed,
  withMethods,
  patchState,
} from '@ngrx/signals';
import { computed, inject } from '@angular/core';
import { type ExampleItem, ExampleRepository } from '../repositories/example.repository';
import { toSafeDbMessage } from '../utils/db-error.utils';

// ─── State shape ─────────────────────────────────────────────────────────────

interface ExampleState {
  items: ExampleItem[];
  isLoading: boolean;
  error: string | null;
  filter: string;
}

const initialState: ExampleState = {
  items: [],
  isLoading: false,
  error: null,
  filter: '',
};

// ─── Signal Store ─────────────────────────────────────────────────────────────
// Use when: state is shared between 2+ features OR >5 signals with complex derived state.
// For simple single-domain state, prefer a Facade in core/facades/

export const ExampleStore = signalStore(
  { providedIn: 'root' },

  withState(initialState),

  withComputed((store) => ({
    filteredItems: computed(() =>
      store.items().filter((item) =>
        item.name.toLowerCase().includes(store.filter().toLowerCase()),
      ),
    ),
    itemCount: computed(() => store.items().length),
    isEmpty: computed(() => store.items().length === 0 && !store.isLoading()),
  })),

  withMethods((store, repository = inject(ExampleRepository)) => ({
    async loadItems(): Promise<void> {
      patchState(store, { isLoading: true, error: null });
      try {
        patchState(store, { items: await repository.findAll(), isLoading: false });
      } catch (err) {
        patchState(store, {
          error: toSafeDbMessage(err, 'No pudimos cargar los datos.'),
          isLoading: false,
        });
      }
    },

    setFilter(filter: string): void {
      patchState(store, { filter });
    },

    clearError(): void {
      patchState(store, { error: null });
    },
  })),
);
