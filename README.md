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
- interface responsiva e instalável como aplicativo web.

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
