"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError("Use pelo menos 8 caracteres, com uma letra e um número.");
      return;
    }
    if (password !== confirmation) {
      setError("As senhas digitadas não são iguais.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setSuccess(true);
      setPassword("");
      setConfirmation("");
    } catch {
      setError("O link expirou ou não é mais válido. Solicite uma nova recuperação.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card auth-card-compact">
        <div className="auth-brand"><BrandMark /><div><strong>EscudoIA</strong><span>Seu escudo contra golpes digitais</span></div></div>
        <div className="auth-heading"><p className="auth-eyebrow">Recuperação segura</p><h1>Crie uma nova senha</h1><p>Use pelo menos 8 caracteres e evite repetir senhas de outras contas.</p></div>
        {success ? <div className="auth-success-panel"><CheckCircle2 /><h2>Senha atualizada</h2><p>Seu novo acesso já está protegido.</p><Button type="button" className="auth-submit" onClick={() => { router.replace("/"); router.refresh(); }}>Continuar para o aplicativo</Button></div> : <form className="auth-form" onSubmit={submit}>
          <label><span>Nova senha</span><div className="auth-input"><LockKeyhole /><Input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8+ caracteres, letra e número" autoComplete="new-password" minLength={8} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}>{showPassword ? <EyeOff /> : <Eye />}</button></div></label>
          <label><span>Confirme a senha</span><div className="auth-input"><ShieldCheck /><Input type={showPassword ? "text" : "password"} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="Digite novamente" autoComplete="new-password" minLength={8} /></div></label>
          {error && <div className="auth-message is-error" role="alert"><AlertTriangle />{error}</div>}
          <Button type="submit" className="auth-submit" disabled={loading}>{loading && <Loader2 className="animate-spin" />}{loading ? "Salvando..." : "Salvar nova senha"}</Button>
        </form>}
        <p className="auth-footnote"><ShieldCheck />O EscudoIA nunca pede sua senha por mensagem.</p>
      </section>
    </main>
  );
}
