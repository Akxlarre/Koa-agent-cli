import { authLinkNotice, authNoticeText } from './auth-notices.utils';

describe('authLinkNotice', () => {
  const read = (hash: string, search = '') => authLinkNotice({ hash, search });

  it('lee el error del fragmento o de la query', () => {
    expect(read('#error=access_denied&error_code=otp_expired')).toBe('enlace-vencido');
    expect(read('', '?error=access_denied&error_code=otp_expired')).toBe('enlace-vencido');
    expect(read('#error=server_error&error_code=unexpected_failure')).toBe('enlace-invalido');
    expect(read('#error=invalid_request')).toBe('enlace-invalido');
  });

  it('una URL normal no es un error', () => {
    expect(read('', '')).toBeNull();
    expect(read('#seccion', '?returnUrl=/app')).toBeNull();
  });
});

describe('authNoticeText', () => {
  it('solo muestra textos propios: la URL la escribe cualquiera', () => {
    expect(authNoticeText('sesion-terminada')).toContain('Tu sesión terminó');
    expect(authNoticeText('Llama al 600 123')).toBeNull();
    expect(authNoticeText('constructor')).toBeNull();
    expect(authNoticeText(undefined)).toBeNull();
  });
});
