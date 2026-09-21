// Estes dois valores identificam o projeto público no navegador. A chave
// publishable não concede acesso administrativo e foi criada para uso no app.
// Mantê-los aqui evita que uma variável incorreta da Vercel interrompa o login.
const SUPABASE_URL = "https://lzwmebnyjpbhfxdpiyzs.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_wfLX6hWBYHzZKsevGWtD5g_OtNHEbza";

export function getSupabaseConfig() {
  return {
    url: SUPABASE_URL,
    key: SUPABASE_PUBLISHABLE_KEY,
    configured: true,
  };
}
