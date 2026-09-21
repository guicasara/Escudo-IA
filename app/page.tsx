import { redirect } from "next/navigation";
import { Settings2, ShieldCheck } from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import EscudoIAApp, { type EscudoIAUser } from "@/components/escudoia-app";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function SetupPending() {
  return (
    <main className="auth-page">
      <section className="auth-card auth-card-compact">
        <div className="auth-brand">
          <BrandMark />
          <div>
            <strong>EscudoIA</strong>
            <span>Seu escudo contra golpes digitais</span>
          </div>
        </div>
        <div className="auth-status-icon"><Settings2 /></div>
        <p className="auth-eyebrow">Configuração protegida</p>
        <h1>O login está pronto para ser conectado</h1>
        <p className="auth-description">Adicione a URL e a chave pública do Supabase às variáveis do projeto para liberar o acesso por conta.</p>
        <div className="auth-info-box">
          <ShieldCheck />
          <span>Nenhuma chave secreta deve ser colocada no navegador.</span>
        </div>
      </section>
    </main>
  );
}

export default async function HomePage() {
  const config = getSupabaseConfig();
  if (!config.configured) return <SetupPending />;

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims) redirect("/login");

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/login");

  const user: EscudoIAUser = {
    id: data.user.id,
    email: data.user.email ?? "Conta EscudoIA",
    displayName: String(data.user.user_metadata?.display_name ?? data.user.email?.split("@")[0] ?? "Usuário"),
    emailConfirmed: Boolean(data.user.email_confirmed_at),
  };

  return <EscudoIAApp user={user} />;
}
