/**
 * Avisos del login: por qué la persona terminó ahí sin haberlo pedido. Viajan en la URL
 * (`/login?aviso=…`) porque dos de ellos llegan después de cargar la página de nuevo.
 */
const NOTICES = {
  'sesion-terminada': 'Tu sesión terminó. Inicia sesión de nuevo.',
  'enlace-vencido': 'El enlace venció o ya se usó. Pide uno nuevo.',
  'enlace-invalido': 'El enlace no es válido. Pide uno nuevo.',
} as const;

export type AuthNotice = keyof typeof NOTICES;

/** El texto de un aviso, o `null` si el valor no es uno de los nuestros: la URL la escribe cualquiera. */
export function authNoticeText(value: string | null | undefined): string | null {
  return value && Object.hasOwn(NOTICES, value) ? NOTICES[value as AuthNotice] : null;
}

/**
 * El error de un enlace de correo de Supabase, que vuelve en la URL: en el fragmento
 * (`#error=…&error_code=otp_expired`) o en la query. `null` si no hay ninguno.
 */
export function authLinkNotice({
  hash,
  search,
}: Pick<Location, 'hash' | 'search'>): AuthNotice | null {
  const params = new URLSearchParams(`${hash.replace(/^#/, '')}&${search.replace(/^\?/, '')}`);
  const code = params.get('error_code');
  if (!code && !params.has('error')) return null;
  return code === 'otp_expired' ? 'enlace-vencido' : 'enlace-invalido';
}
