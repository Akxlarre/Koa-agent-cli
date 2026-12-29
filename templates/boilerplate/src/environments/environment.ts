export const environment = {
  production: false,
  supabase: {
    // TODO: pon la clave pública de tu Supabase: `npx supabase status` la muestra para la base local,
    // y en la nube está en Settings → API Keys. Empieza con `sb_publishable_`; la `anon` de un
    // proyecto anterior también sirve. La que empieza con `sb_secret_` no va acá: se salta la RLS.
    url: "http://localhost:54321",
    anonKey: "your-publishable-key-here",
  },
};
