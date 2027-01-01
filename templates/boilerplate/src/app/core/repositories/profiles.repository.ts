import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@core/services/supabase.service';
import { assertReadOk } from '@core/utils/db-error.utils';
import { fetchAllPages } from '@core/utils/paged-fetch.utils';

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

/** Lo justo para nombrar a una persona en una lista. */
export interface ProfileName {
  id: string;
  display_name: string | null;
  email: string | null;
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

  /** Todas las cuentas, por nombre. RLS se las da a un admin; a los demás, solo la suya. */
  async findAllNames(): Promise<ProfileName[]> {
    return assertReadOk(
      await fetchAllPages<ProfileName>((from, to) =>
        this.client
          .from('profiles')
          .select('id, display_name, email')
          .order('display_name')
          .order('id')
          .range(from, to),
      ),
    );
  }
}
