import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../services/supabase.service';
import { assertReadOk } from '../utils/db-error.utils';

export interface ExampleItem {
  id: string;
  name: string;
}

@Injectable({ providedIn: 'root' })
export class ExampleRepository {
  private readonly db = inject(SupabaseService).db;

  async findAll(): Promise<ExampleItem[]> {
    return assertReadOk(await this.db.from('items').select('id, name')) ?? [];
  }
}
