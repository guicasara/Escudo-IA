import { analyzeText, verdictForRisk, type AnalysisResult } from "@/lib/risk-engine";
import { createClient } from "@/lib/supabase/server";

type ChatRequest = {
  message?: unknown;
};

function list(items: string[]) {
  return items.map((item) => `• ${item}`).join("\n");
}

function analysisReply(result: AnalysisResult) {
  const verdict = verdictForRisk(result.level);
  const type = result.fraudType ? `\nTipo provável: ${result.fraudType}.` : "";
  const signs = result.evidence.length
    ? list(result.evidence.slice(0, 4).map((item) => item.label))
    : "• Nenhum sinal forte foi reconhecido automaticamente.";
  const actions = list(result.recommendations.slice(0, 3));
  return `Conclusão da IA: ${verdict.label} (${result.score}/100).${type}\n${verdict.detail}\n\nSinais observados:\n${signs}\n\nO que fazer:\n${actions}`;
}

function buildReply(message: string) {
  const normalized = message.toLocaleLowerCase("pt-BR");
  const preliminary = analyzeText(message);

  if (/^(oi+|olá|ola|opa|bom dia|boa tarde|boa noite|e aí|eai|tudo bem)[!.?\s]*$/i.test(message.trim())) {
    return "Olá! 👋 Estou aqui para ajudar. Você pode colar uma mensagem suspeita, enviar um link ou perguntar como agir diante de um possível golpe.";
  }

  if (preliminary.evidence.filter((item) => item.weight > 0).length >= 2) {
    return analysisReply(preliminary);
  }

  if (/\b(o que (é|e)|explique|significa)\b.*\b(phishing)\b/i.test(normalized)) {
    return "Phishing é uma tentativa de enganar você com mensagens, e-mails ou páginas falsas para roubar senhas, códigos, dados pessoais ou dinheiro. Antes de clicar, confira o remetente e abra o serviço pelo aplicativo ou endereço oficial.";
  }

  if (/\b(deepfake|voz clonada|clonagem de voz|áudio falso|audio falso|vídeo falso|video falso)\b/i.test(normalized)) {
    return `Conteúdos falsos feitos por IA podem imitar voz, rosto e movimentos. A aparência sozinha não confirma a identidade.\n\n${list([
      "Ligue para um número que você já conhecia.",
      "Faça uma pergunta pessoal inesperada.",
      "Combine uma palavra-código com a família.",
      "Nunca envie dinheiro antes da confirmação por outro canal.",
    ])}`;
  }

  if (/\b(whatsapp|familiar|parente|mãe|mae|pai|filho|filha|número novo|numero novo)\b/i.test(normalized)) {
    return `Se alguém conhecido aparecer com número novo e pedir dinheiro, trate como suspeito até confirmar.\n\n${list([
      "Não transfira nem continue sob pressão.",
      "Ligue para o número antigo ou fale pessoalmente.",
      "Faça uma pergunta que só a pessoa verdadeira saberia responder.",
      "Bloqueie e denuncie o contato se a identidade não for confirmada.",
    ])}`;
  }

  if (/\b(pix|transferência|transferencia|boleto|comprovante|dinheiro|pagamento)\b/i.test(normalized) && message.length < 180) {
    return `Antes de pagar ou fazer um Pix: pare e confirme o pedido fora da conversa. Verifique o nome completo do destinatário no aplicativo do banco, não aceite comprovante como prova de pagamento e nunca devolva um valor recebido sem falar com o banco.`;
  }

  if (/\b(link|site|url|endereço|endereco)\b/i.test(normalized) && !/https?:\/\//i.test(message)) {
    return `Para verificar um link, abra a área “Analisar”, escolha “Link” e cole o endereço completo. O EscudoIA consulta a página pública, acompanha redirecionamentos e procura sinais suspeitos. Não informe senha nem dados bancários na página durante a verificação.`;
  }

  if (/\b(senha|código|codigo|token|cvv|cartão|cartao|dados bancários|dados bancarios)\b/i.test(normalized)) {
    return `Não compartilhe senhas, CVV, tokens ou códigos recebidos por SMS e aplicativo. Bancos e empresas legítimas não pedem esses dados por mensagem ou ligação. Se você já compartilhou, altere as senhas e fale imediatamente com a instituição pelo canal oficial.`;
  }

  if (/\b(investimento|criptomoeda|bitcoin|renda|lucro|retorno garantido)\b/i.test(normalized)) {
    return `Desconfie de retorno alto ou garantido, urgência para investir e pedido para enviar dinheiro a uma pessoa física. Consulte o registro da empresa nos órgãos oficiais, não instale aplicativos indicados pelo contato e não faça depósitos só porque a tela mostra um suposto lucro.`;
  }

  if (/\b(prêmio|premio|promoção|promocao|sorteio|ganhou|cupom)\b/i.test(normalized)) {
    return `Promoções verdadeiras não exigem Pix, taxa de liberação, senha ou código para entregar um prêmio. Confira a campanha diretamente no site ou perfil oficial da empresa, sem usar o link recebido.`;
  }

  if (/\b(emprego|vaga|trabalho|processo seletivo|currículo|curriculo)\b/i.test(normalized)) {
    return `Uma empresa séria normalmente não cobra taxa para participar de seleção, comprar material ou liberar salário. Confirme a vaga no site oficial, pesquise o domínio do e-mail e evite enviar documentos completos antes de validar a empresa.`;
  }

  if (/\b(banco|conta bloqueada|compra não reconhecida|compra nao reconhecida|central de segurança|central de seguranca)\b/i.test(normalized)) {
    return `Encerre a ligação ou conversa e procure o banco pelo número que está no cartão ou pelo aplicativo oficial. Não instale programas, não mova dinheiro para uma “conta segura” e não entregue o cartão a desconhecidos.`;
  }

  if (/\b(já paguei|ja paguei|enviei dinheiro|caí no golpe|cai no golpe|fui vítima|fui vitima)\b/i.test(normalized)) {
    return `Sinto muito. Aja rapidamente:\n\n${list([
      "Avise o banco e peça o bloqueio ou contestação da operação.",
      "Troque senhas e encerre sessões abertas.",
      "Guarde mensagens, números, links e comprovantes.",
      "Registre um boletim de ocorrência e denuncie o perfil ou contato.",
    ])}`;
  }

  const result = preliminary;
  if (message.length >= 28 || result.evidence.length > 0) {
    return analysisReply(result);
  }

  return "Posso ajudar a reconhecer golpes de WhatsApp, Pix, links, bancos, promoções, investimentos, vagas falsas e conteúdos criados por IA. Conte o que aconteceu ou cole aqui a mensagem que você recebeu.";
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData } = await supabase.auth.getClaims();
    if (!claimsData?.claims) {
      return Response.json({ error: "Entre na sua conta para usar o assistente." }, { status: 401 });
    }
    const body = (await request.json()) as ChatRequest;
    if (typeof body.message !== "string" || body.message.trim().length === 0) {
      return Response.json({ error: "Digite uma pergunta ou mensagem para analisar." }, { status: 400 });
    }
    const message = body.message.trim().slice(0, 6_000);
    return Response.json({ reply: buildReply(message) });
  } catch {
    return Response.json({ error: "Não foi possível ler a mensagem." }, { status: 400 });
  }
}
