"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";

type AuthMode = "login" | "signup" | "recovery";

type AuthErrorDetails = {
  code?: string;
  message?: string;
  status?: number;
};

function friendlyAuthError(caught: unknown) {
  const details = (caught && typeof caught === "object" ? caught : {}) as AuthErrorDetails;
  const message = caught instanceof Error ? caught.message : details.message ?? "";
  const value = `${details.code ?? ""} ${message}`.toLocaleLowerCase("pt-BR");

  if (value.includes("invalid_credentials") || value.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (value.includes("email_not_confirmed") || value.includes("email not confirmed")) return "Confirme seu e-mail antes de entrar.";
  if (value.includes("user_already_exists") || value.includes("user already registered") || value.includes("already been registered")) return "Este e-mail já possui uma conta. Use a opção Entrar ou recupere sua senha.";
  if (value.includes("weak_password") || (value.includes("password") && value.includes("least"))) return "A senha não atende aos requisitos de segurança. Use 8 ou mais caracteres, com letra e número.";
  if (value.includes("email_address_invalid") || value.includes("unable to validate email") || value.includes("invalid format")) return "Digite um endereço de e-mail válido.";
  if (value.includes("signup_disabled") || value.includes("signups not allowed")) return "Novos cadastros estão temporariamente desativados.";
  if (value.includes("email_provider_disabled")) return "O cadastro por e-mail ainda não está habilitado.";
  if (value.includes("captcha")) return "A verificação de segurança não pôde ser concluída. Atualize a página e tente novamente.";
  if (value.includes("rate limit") || value.includes("too many") || value.includes("security purposes")) return "Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.";
  if (value.includes("error sending confirmation email") || value.includes("confirmation email")) return "A conta não pôde ser confirmada porque o serviço de e-mail está indisponível. Tente novamente em alguns minutos.";
  if (value.includes("redirect") && value.includes("not allowed")) return "O endereço de confirmação ainda não foi autorizado no sistema.";
  if (value.includes("network") || value.includes("fetch")) return "Não foi possível conectar. Verifique sua internet e tente novamente.";
  return message ? `Não foi possível concluir: ${message}` : "Não foi possível concluir. Confira os dados e tente novamente.";
}

function isStrongEnough(password: string) {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

export function LoginForm({ nextPath, initialError = "" }: { nextPath: string; initialError?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const [success, setSuccess] = useState("");
  const configured = getSupabaseConfig().configured;

  const changeMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError("");
    setSuccess("");
    setPassword("");
    setPasswordConfirmation("");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!configured) {
      setError("A autenticação ainda precisa ser conectada ao Supabase.");
      return;
    }
    if (!email.trim()) {
      setError("Digite seu e-mail.");
      return;
    }
    if (mode === "signup" && name.trim().length < 2) {
      setError("Digite seu nome com pelo menos 2 caracteres.");
      return;
    }
    if (mode !== "recovery" && !isStrongEnough(password)) {
      setError("Use pelo menos 8 caracteres, com uma letra e um número.");
      return;
    }
    if (mode === "signup" && password !== passwordConfirmation) {
      setError("As senhas digitadas não são iguais.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const normalizedEmail = email.trim().toLocaleLowerCase("pt-BR");

      if (mode === "login") {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (signInError) throw signInError;
        router.replace(nextPath);
        router.refresh();
        return;
      }

      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { display_name: name.trim() },
            emailRedirectTo: `${origin}/auth/callback`,
          },
        });
        if (signUpError) throw signUpError;
        if (data.user && data.user.identities?.length === 0) {
          setError("Este e-mail já possui uma conta. Use a opção Entrar ou recupere sua senha.");
          return;
        }
        if (data.session) {
          router.replace(nextPath);
          router.refresh();
          return;
        }
        setSuccess("Conta criada. Abra o e-mail de confirmação para ativar seu acesso.");
        setPassword("");
        setPasswordConfirmation("");
        return;
      }

      const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      });
      if (recoveryError) throw recoveryError;
      setSuccess("Enviamos um link de recuperação. Verifique também a caixa de spam.");
    } catch (caught) {
      setError(friendlyAuthError(caught));
    } finally {
      setLoading(false);
    }
  };

  const heading = mode === "login" ? "Entre no EscudoIA" : mode === "signup" ? "Crie sua conta" : "Recupere seu acesso";
  const description = mode === "login"
    ? "Acesse suas análises e sua pontuação de proteção."
    : mode === "signup"
      ? "Seus dados ficam separados e protegidos por conta."
      : "Informe seu e-mail para receber um link seguro.";

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <BrandMark />
          <div><strong>EscudoIA</strong><span>Seu escudo contra golpes digitais</span></div>
        </div>

        {mode === "recovery" && <button type="button" className="auth-back" onClick={() => changeMode("login")}><ArrowLeft />Voltar para o login</button>}
        <div className="auth-heading">
          <p className="auth-eyebrow">Acesso protegido</p>
          <h1>{heading}</h1>
          <p>{description}</p>
        </div>

        {mode !== "recovery" && <div className="auth-tabs" role="tablist" aria-label="Entrar ou criar conta">
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "is-active" : ""} onClick={() => changeMode("login")}>Entrar</button>
          <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "is-active" : ""} onClick={() => changeMode("signup")}>Criar conta</button>
        </div>}

        <form className="auth-form" onSubmit={submit}>
          {mode === "signup" && <label><span>Seu nome</span><div className="auth-input"><UserRound /><Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Como devemos chamar você?" autoComplete="name" maxLength={80} /></div></label>}
          <label><span>E-mail</span><div className="auth-input"><Mail /><Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@exemplo.com" autoComplete="email" inputMode="email" /></div></label>
          {mode !== "recovery" && <label><span>Senha</span><div className="auth-input"><LockKeyhole /><Input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === "signup" ? "8+ caracteres, letra e número" : "Digite sua senha"} autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}>{showPassword ? <EyeOff /> : <Eye />}</button></div></label>}
          {mode === "signup" && <label><span>Confirme a senha</span><div className="auth-input"><ShieldCheck /><Input type={showPassword ? "text" : "password"} value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} placeholder="Digite novamente" autoComplete="new-password" minLength={8} /></div></label>}

          {error && <div className="auth-message is-error" role="alert"><AlertTriangle />{error}</div>}
          {success && <div className="auth-message is-success" role="status"><CheckCircle2 />{success}</div>}

          <Button type="submit" className="auth-submit" disabled={loading || !configured}>
            {loading && <Loader2 className="animate-spin" />}
            {loading ? "Aguarde..." : mode === "login" ? "Entrar com segurança" : mode === "signup" ? "Criar minha conta" : "Enviar link de recuperação"}
          </Button>
        </form>

        {mode === "login" && <button type="button" className="auth-text-button" onClick={() => changeMode("recovery")}>Esqueci minha senha</button>}
        {!configured && <p className="auth-config-warning">Configure as variáveis públicas do Supabase para ativar o login.</p>}
        <p className="auth-footnote"><ShieldCheck />Login protegido e sessão persistente. Nunca compartilhe sua senha ou código de acesso.</p>
      </section>
    </main>
  );
}
