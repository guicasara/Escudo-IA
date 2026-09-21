import { analyzeText, clampScore, riskFromScore, titleForRisk, urlEvidence, type Evidence } from "@/lib/risk-engine";
import { createClient } from "@/lib/supabase/server";

const MAX_BYTES = 700_000;
const MAX_REDIRECTS = 4;
const REQUEST_TIMEOUT_MS = 9_000;

function normalizeSubmittedUrl(raw: string) {
  const trimmed = raw.trim();
  return /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function isPrivateIpv4(value: string) {
  const parts = value.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateIpv6(value: string) {
  const ip = value.toLowerCase().replace(/^\[|\]$/g, "");
  if (ip === "::" || ip === "::1") return true;
  if (ip.startsWith("fc") || ip.startsWith("fd") || /^fe[89ab]/.test(ip)) return true;
  const mapped = ip.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  return mapped ? isPrivateIpv4(mapped) : false;
}

function isForbiddenHostname(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return (
    host === "localhost" ||
    (!host.includes(".") && !host.includes(":")) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    host.endsWith(".home") ||
    isPrivateIpv4(host) ||
    isPrivateIpv6(host)
  );
}

async function assertPublicUrl(raw: string) {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Digite um link completo, começando com http:// ou https://.");
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error("Somente links http e https podem ser analisados.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Links com usuário ou senha embutidos não são permitidos.");
  }
  if (parsed.port && !["80", "443"].includes(parsed.port)) {
    throw new Error("Somente as portas públicas padrão podem ser analisadas.");
  }
  if (isForbiddenHostname(parsed.hostname)) {
    throw new Error("Esse endereço não pode ser acessado por segurança.");
  }
  return parsed;
}

async function readLimitedBody(response: Response) {
  if (!response.body) return { text: "", truncated: false };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (!value) continue;
    const remaining = MAX_BYTES - total;
    if (remaining <= 0) {
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value.length > remaining ? value.slice(0, remaining) : value);
    total += Math.min(value.length, remaining);
    if (value.length > remaining || total >= MAX_BYTES) {
      truncated = true;
      await reader.cancel();
      break;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return { text: new TextDecoder().decode(merged), truncated };
}

function decodeEntities(text: string) {
  const entities: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
  };
  return text.replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (match, key: string) => {
    if (key.startsWith("#x")) return String.fromCodePoint(Number.parseInt(key.slice(2), 16));
    if (key.startsWith("#")) return String.fromCodePoint(Number.parseInt(key.slice(1), 10));
    return entities[key.toLowerCase()] ?? match;
  });
}

function extractMeta(html: string, finalUrl: string) {
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  const descriptionMatch = html.match(
    /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["'][^>]*>/i,
  ) ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["'](?:description|og:description)["'][^>]*>/i);
  const description = decodeEntities(descriptionMatch?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 320);
  const text = decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--([\s\S]*?)-->/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 20_000);
  return { title, description, text, finalUrl };
}

function rootDomain(hostname: string) {
  const parts = hostname.toLowerCase().split(".").filter(Boolean);
  const commonTwoPartSuffixes = new Set(["com.br", "gov.br", "org.br", "net.br", "edu.br", "co.uk", "org.uk", "com.pt"]);
  const suffix = parts.slice(-2).join(".");
  return commonTwoPartSuffixes.has(suffix) && parts.length >= 3 ? parts.slice(-3).join(".") : suffix;
}

function inspectPageStructure(html: string, finalUrl: URL): Evidence[] {
  const evidence: Evidence[] = [];
  const formTags = html.match(/<form\b[^>]*>/gi) ?? [];
  for (const tag of formTags.slice(0, 12)) {
    const action = tag.match(/\baction\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!action) continue;
    try {
      const destination = new URL(decodeEntities(action), finalUrl);
      if (rootDomain(destination.hostname) !== rootDomain(finalUrl.hostname)) {
        evidence.push({
          label: "Formulário envia dados para outro domínio",
          detail: `As informações preenchidas seriam enviadas para ${destination.hostname}, diferente da página exibida.`,
          weight: 25,
          category: "dados",
        });
        break;
      }
    } catch {
      // Ações relativas ou inválidas são avaliadas apenas quando formam uma URL verificável.
    }
  }
  if (/<meta[^>]+http-equiv=["']?refresh["']?[^>]+url\s*=/i.test(html)) {
    evidence.push({
      label: "Redirecionamento automático oculto",
      detail: "A página tenta encaminhar o visitante automaticamente para outro endereço.",
      weight: 13,
      category: "link",
    });
  }
  if (/<iframe[^>]+(?:display\s*:\s*none|visibility\s*:\s*hidden|width=["']?0|height=["']?0)/i.test(html)) {
    evidence.push({
      label: "Conteúdo oculto incorporado",
      detail: "Foi encontrado um quadro invisível, técnica que pode esconder carregamentos e páginas externas.",
      weight: 14,
      category: "link",
    });
  }
  if (/(?:\.apk|\.exe|\.msi|\.scr)(?:["'?\s]|$)/i.test(html)) {
    evidence.push({
      label: "Página oferece programa executável",
      detail: "A página contém download de aplicativo ou programa. Não instale arquivos indicados por contatos inesperados.",
      weight: 21,
      category: "arquivo",
    });
  }
  if (/<input[^>]+(?:name|autocomplete)=["'][^"']*(?:card|cartao|cc-number|cvv|token|otp)[^"']*["']/i.test(html)) {
    evidence.push({
      label: "Página solicita dados financeiros sensíveis",
      detail: "Foram encontrados campos relacionados a cartão, CVV, token ou código de confirmação.",
      weight: 22,
      category: "dados",
    });
  }
  return evidence;
}

export async function POST(request: Request) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let validatedOriginal: URL | null = null;
  try {
    const supabase = await createClient();
    const { data: claimsData } = await supabase.auth.getClaims();
    if (!claimsData?.claims) {
      return Response.json({ error: "Entre na sua conta para analisar links." }, { status: 401 });
    }
    const body = (await request.json()) as { url?: unknown };
    if (typeof body.url !== "string" || !body.url.trim()) {
      return Response.json({ error: "Informe um link para analisar." }, { status: 400 });
    }

    const original = await assertPublicUrl(normalizeSubmittedUrl(body.url));
    validatedOriginal = original;
    let current = original;
    let response: Response | null = null;
    let redirects = 0;

    while (redirects <= MAX_REDIRECTS) {
      response = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          accept: "text/html,application/xhtml+xml,text/plain,application/json;q=0.8,*/*;q=0.1",
          "user-agent": "EscudoIA/1.0 (analise educativa de seguranca)",
        },
      });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get("location");
      if (!location) break;
      redirects += 1;
      if (redirects > MAX_REDIRECTS) throw new Error("O link possui redirecionamentos demais.");
      current = await assertPublicUrl(new URL(location, current).toString());
    }

    if (!response) throw new Error("Não foi possível abrir o endereço.");
    const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_BYTES) throw new Error("A página é grande demais para uma análise segura.");
    if (!/(text\/html|application\/xhtml\+xml|text\/plain|application\/json)/.test(contentType)) {
      throw new Error("O link não aponta para uma página de texto que possa ser lida.");
    }

    const { text: rawText, truncated } = await readLimitedBody(response);
    const page = contentType.includes("html") ? extractMeta(rawText, current.toString()) : {
      title: "",
      description: "",
      text: rawText.replace(/\s+/g, " ").trim().slice(0, 20_000),
      finalUrl: current.toString(),
    };

    const extra: Evidence[] = urlEvidence(original.toString());
    if (rootDomain(original.hostname) !== rootDomain(current.hostname)) {
      extra.push({
        label: "O link levou a outro domínio",
        detail: `O endereço terminou em ${current.hostname}, diferente do domínio inicialmente informado.`,
        weight: 10,
        category: "link",
      });
    }
    if (/<input[^>]+type=["']password["']/i.test(rawText)) {
      extra.push({
        label: "Página solicita senha",
        detail: "Foi encontrado um campo de senha. Confirme se o domínio pertence realmente ao serviço.",
        weight: 12,
        category: "dados",
      });
    }
    if (contentType.includes("html")) {
      extra.push(...inspectPageStructure(rawText, current));
    }
    if (!response.ok) {
      extra.push({
        label: `Página respondeu com erro ${response.status}`,
        detail: "O conteúdo não foi entregue normalmente; isso pode ser bloqueio, página removida ou configuração incorreta.",
        weight: 5,
        category: "link",
      });
    }

    const result = analyzeText(`${page.title} ${page.description} ${page.text}`, extra);
    const contentAmount = page.text.length;
    result.confidence = clampScore(Math.min(result.confidence, contentAmount > 1000 ? 90 : contentAmount > 250 ? 76 : 55));
    result.level = riskFromScore(result.score);
    result.title = titleForRisk(result.level);
    result.analysisScope = [
      "Domínio, HTTPS e formato do endereço",
      "Redirecionamentos e destino final",
      "Texto público, formulários e campos sensíveis da página",
      "Sinais de imitação de marcas e pedidos de dados ou pagamento",
    ];
    result.limitations = [
      "Uma página pode mudar depois da análise.",
      "Conteúdo protegido por login ou bloqueado pelo site pode não ser lido por completo.",
    ];
    result.needsContext = contentAmount < 120 && extra.filter((item) => item.weight > 0).length === 0;

    return Response.json({
      result,
      source: {
        requestedUrl: original.toString(),
        finalUrl: current.toString(),
        hostname: current.hostname,
        title: page.title || current.hostname,
        description: page.description,
        status: response.status,
        redirects,
        truncated,
        charactersRead: contentAmount,
      },
    });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : "Não foi possível analisar esse link.";
    const message = /internal error|reference\s*=/i.test(rawMessage)
      ? "O site não permitiu a leitura automática completa."
      : rawMessage;
    const friendly = error instanceof DOMException && error.name === "AbortError"
      ? "O site demorou demais para responder. Tente novamente ou cole o texto da página."
      : message;
    if (validatedOriginal) {
      const extra: Evidence[] = [
        ...urlEvidence(validatedOriginal.toString()),
        {
          label: "Leitura da página limitada",
          detail: `${friendly} A estrutura do endereço ainda foi verificada.`,
          weight: 0,
          category: "link",
        },
      ];
      const result = analyzeText(validatedOriginal.toString(), extra);
      result.score = Math.max(30, result.score);
      result.level = riskFromScore(result.score);
      result.title = "Análise parcial: confirme o endereço";
      result.confidence = Math.min(result.confidence, 44);
      result.summary = "A página externa não permitiu a leitura completa. O endereço foi analisado, mas confirme o conteúdo e o domínio manualmente.";
      result.analysisScope = ["Formato, domínio e HTTPS do endereço informado"];
      result.limitations = ["A página não pôde ser aberta; texto, formulários e destino final não foram confirmados."];
      result.needsContext = true;
      return Response.json({
        result,
        source: {
          requestedUrl: validatedOriginal.toString(),
          finalUrl: validatedOriginal.toString(),
          hostname: validatedOriginal.hostname,
          title: validatedOriginal.hostname,
          description: "Análise parcial do endereço",
          status: 0,
          redirects: 0,
          truncated: true,
          charactersRead: 0,
        },
      });
    }
    return Response.json({ error: friendly }, { status: 422 });
  } finally {
    clearTimeout(timeout);
  }
}
