# EscudoIA

Aplicativo web independente para identificar sinais de possíveis golpes digitais e ensinar práticas de prevenção.

## O que funciona

- análise explicável de mensagens por múltiplos sinais;
- consulta segura do conteúdo de links públicos;
- verificação de domínio, HTTPS, encurtadores, redirecionamentos e campos de senha;
- inspeção local de imagens, áudios e vídeos;
- classificação em risco baixo, atenção ou risco alto;
- recomendações específicas para cada alerta;
- checklist de proteção, histórico local e tema claro/escuro;
- login e cadastro reais com sessão persistente pelo Supabase;
- recuperação de senha e confirmação de e-mail;
- histórico, pontuação e conversa separados por usuário no navegador;
- interface responsiva e instalável como aplicativo web.

## Configurar o login gratuito

1. Crie um projeto em [Supabase](https://supabase.com/dashboard).
2. Em **Project Settings → API**, copie a **Project URL** e a **Publishable key**.
3. Crie um arquivo `.env.local` com:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLICA
```

4. Em **Authentication → URL Configuration**, use:

```text
Site URL: https://escudo-ia.vercel.app
Redirect URLs:
https://escudo-ia.vercel.app/auth/callback
http://localhost:3000/auth/callback
```

5. No Vercel, adicione as mesmas duas variáveis em **Project Settings → Environment Variables** e faça um novo deploy.

Use somente a chave pública no aplicativo. Nunca adicione a `service_role` ao código ou a variáveis `NEXT_PUBLIC_*`.

## Rodar no computador

Requisitos: Node.js 22 ou superior e npm.

```bash
npm install
npm run dev
```

Depois, abra o endereço exibido no terminal.

## Gerar a versão final

```bash
npm run build
```

## Aviso

O EscudoIA é uma ferramenta educativa. O resultado indica sinais de risco e não comprova sozinho que um conteúdo é legítimo, fraudulento ou produzido por inteligência artificial.
