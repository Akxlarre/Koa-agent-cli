import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { provideCoreAuth } from '@core/auth/provide-core-auth';
import { SupabaseService } from '@core/services/supabase.service';
import { environment } from '../../../environments/environment';

describe('authInterceptor', () => {
  let http: HttpTestingController;
  const session = (token: string) => vi.fn(async () => ({ data: { session: { access_token: token } } }));
  const supabase = { getSession: session('vigente'), refreshSession: session('renovado') };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideCoreAuth({ tokenOrigins: ['https://api.miempresa.com'] }),
        provideHttpClientTesting(),
        { provide: SupabaseService, useValue: supabase },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  /** La respuesta de la sesión llega en una microtarea: recién después sale la petición. */
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  async function tokenSentTo(url: string): Promise<string | null> {
    void firstValueFrom(TestBed.inject(HttpClient).get(url));
    await settle();
    const { request } = http.expectOne(url);
    return request.headers.get('Authorization');
  }

  it.each([
    ['la propia app', '/api/reportes'],
    ['Supabase', `${environment.supabase.url}/functions/v1/exportar`],
    ['un origen declarado', 'https://api.miempresa.com/v1/pedidos'],
  ])('manda el token a %s', async (_, url) => {
    expect(await tokenSentTo(url)).toBe('Bearer vigente');
  });

  it.each([
    ['un tercero', 'https://api.clima.com/hoy'],
    ['un subdominio que nadie declaró', 'https://otra.miempresa.com/v1'],
    ['un dominio que empieza igual', 'https://api.miempresa.com.evil.test/v1'],
    ['el mismo dominio sin cifrar', 'http://api.miempresa.com/v1'],
  ])('no se lo manda a %s', async (_, url) => {
    expect(await tokenSentTo(url)).toBeNull();
  });

  it('ante un 401 renueva la sesión y reintenta una sola vez', async () => {
    const result = firstValueFrom(TestBed.inject(HttpClient).get('/api/x')).catch((e) => e.status);
    await settle();
    http.expectOne('/api/x').flush('', { status: 401, statusText: 'Unauthorized' });
    await settle();
    const retry = http.expectOne('/api/x');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer renovado');
    retry.flush('', { status: 401, statusText: 'Unauthorized' });
    expect(await result).toBe(401);
    http.verify();
  });
});
