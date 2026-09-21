import { LoginForm } from "@/app/login/login-form";

export const dynamic = "force-dynamic";

function safeNext(value: string | string[] | undefined) {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate?.startsWith("/") && !candidate.startsWith("//") ? candidate : "/";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const initialError = params.erro === "callback" ? "O link de acesso expirou ou já foi utilizado. Tente novamente." : "";
  return <LoginForm nextPath={safeNext(params.next)} initialError={initialError} />;
}
