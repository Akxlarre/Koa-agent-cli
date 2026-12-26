import { PASSWORD_MIN_LENGTH } from './password-policy.utils';

/** Forma mínima de un error de Supabase Auth. */
interface AuthErrorLike {
  name?: string;
  code?: string;
  message?: string;
}

const WEAK_PASSWORD = `Esa contraseña es muy débil. Usa al menos ${PASSWORD_MIN_LENGTH} caracteres, con letras y números.`;
const TOO_MANY_ATTEMPTS = 'Demasiados intentos. Espera unos minutos y vuelve a intentar.';

/**
 * Mensajes por código. Supabase recomienda distinguir los errores por `code`: el texto cambia entre
 * versiones. Lista completa: https://supabase.com/docs/guides/auth/debugging/error-codes
 */
const BY_CODE: Record<string, string> = {
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed: 'Debes confirmar tu correo electrónico antes de iniciar sesión.',
  email_exists: 'Este correo ya está registrado.',
  user_already_exists: 'Este correo ya está registrado.',
  email_address_invalid: 'Ese correo no es válido.',
  weak_password: WEAK_PASSWORD,
  same_password: 'La nueva contraseña debe ser diferente a la anterior.',
  reauthentication_needed:
    'Por seguridad, cierra sesión, vuelve a entrar y cambia la contraseña enseguida.',
  over_request_rate_limit: TOO_MANY_ATTEMPTS,
  over_email_send_rate_limit: TOO_MANY_ATTEMPTS,
  signup_disabled: 'El registro está cerrado.',
  user_banned: 'Tu cuenta está desactivada. Contacta al administrador.',
  session_not_found: 'Tu sesión terminó. Inicia sesión de nuevo.',
};

/** Segunda línea: errores sin código. Se compara contra el texto crudo, nunca se muestra. */
const BY_TEXT: ReadonlyArray<readonly [RegExp, string]> = [
  // Sin red, supabase-js envuelve la falla de `fetch`. El texto depende del navegador.
  [
    /AuthRetryableFetchError|failed to fetch|fetch failed|networkerror|load failed/i,
    'Sin conexión a internet. Verifica tu red e intenta de nuevo.',
  ],
  [/invalid login credentials/i, BY_CODE['invalid_credentials']],
  [/missing email or phone/i, 'Por favor, ingresa tu correo electrónico.'],
  [/email not confirmed/i, BY_CODE['email_not_confirmed']],
  [/user already registered/i, BY_CODE['user_already_exists']],
  [/password should (be at least|contain)/i, WEAK_PASSWORD],
  [/should be different from the old password/i, BY_CODE['same_password']],
  [/rate limit/i, TOO_MANY_ATTEMPTS],
  [/database error saving new user/i, 'Error al guardar el usuario. Por favor, contacta a soporte.'],
];

/** Traduce un error de Supabase Auth a un mensaje para la persona. Nunca incluye el texto original. */
export function mapAuthError(error: AuthErrorLike | null | undefined): string {
  const { name = '', code = '', message = '' } = error ?? {};
  const known = BY_CODE[code] ?? BY_TEXT.find(([re]) => re.test(`${name} ${message}`))?.[1];
  if (known) return known;

  console.warn('Unhandled Auth Error:', code, message);
  return 'Error de autenticación. Por favor, verifica tus datos e intenta de nuevo.';
}
