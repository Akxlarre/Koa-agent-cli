import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@core/services/supabase.service';
import { assertReadOk } from '@core/utils/db-error.utils';

/**
 * Fila de la tabla `profiles` devuelta por Supabase.
 * Extiende o importa desde `core/models/supabase.types.ts` cuando uses
 * el generador `npm run supabase:types`.
 */
export interface ProfileRow {
  display_name: string | null;
  avatar_url:   string | null;
  role:         string | null;
}

/**
 * ProfilesRepository — acceso tipado a la tabla `profiles`.
 *
 * Es el ÚNICO lugar donde se llama `.db.from('profiles')`.
 * Los Facades de dominio inyectan este repository en vez de SupabaseService directamente.
 *
 * Regla: un método por query. Devuelve datos tipados (nunca el objeto Supabase raw) y lanza si la
 * query falla.
 */
@Injectable({ providedIn: 'root' })
export class ProfilesRepository {
  private client = inject(SupabaseService).db;

  /** El perfil de un usuario, o `null` si no tiene. Si la query falla, lanza. */
  async findById(userId: string): Promise<ProfileRow | null> {
    return assertReadOk(
      await this.client
        .from('profiles')
        .select('display_name, avatar_url, role')
        .eq('id', userId)
        .maybeSingle(),
    );
  }
}
