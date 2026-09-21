import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseConfig } from "@/lib/supabase/config";

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

export function createClient() {
  const config = getSupabaseConfig();
  if (!config.configured) {
    throw new Error("A autenticação ainda não foi configurada.");
  }

  browserClient ??= createBrowserClient(config.url, config.key);
  return browserClient;
}
