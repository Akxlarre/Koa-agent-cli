import { vi } from 'vitest';
import { mapAuthError } from './auth-errors.utils';

const OFFLINE = 'Sin conexión a internet. Verifica tu red e intenta de nuevo.';
const WRONG_CREDENTIALS = 'Correo o contraseña incorrectos.';

describe('mapAuthError', () => {
  it('detecta la falta de red por el nombre del error o por su texto', () => {
    expect(mapAuthError({ name: 'AuthRetryableFetchError', message: '{}' })).toBe(OFFLINE);
    expect(mapAuthError({ message: 'Failed to fetch' })).toBe(OFFLINE);
  });

  it('usa el código, aunque el texto cambie entre versiones', () => {
    const wrongCredentials = { code: 'invalid_credentials', message: 'otro texto' };
    expect(mapAuthError(wrongCredentials)).toBe(WRONG_CREDENTIALS);
  });

  it('sin código, reconoce el texto', () => {
    expect(mapAuthError({ message: 'Invalid login credentials' })).toBe(WRONG_CREDENTIALS);
  });

  it('una contraseña débil dice el mínimo de la app, no el que venga en el error', () => {
    const weak = mapAuthError({ message: 'Password should be at least 6 characters.' });
    expect(weak).toContain('10 caracteres');
    expect(mapAuthError({ code: 'weak_password' })).toBe(weak);
  });

  it('repetir la contraseña anterior no es lo mismo que una débil', () => {
    const same = { message: 'New password should be different from the old password.' };
    expect(mapAuthError(same)).toContain('diferente');
  });

  it('reconoce los límites de intentos con los textos que manda Supabase', () => {
    for (const message of ['Request rate limit reached', 'email rate limit exceeded']) {
      expect(mapAuthError({ message })).toContain('Demasiados intentos');
    }
  });

  it('lo desconocido no muestra el texto original', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(mapAuthError({ message: 'relation "auth.users" does not exist' })).toBe(
      'Error de autenticación. Por favor, verifica tus datos e intenta de nuevo.',
    );
    warn.mockRestore();
  });
});
