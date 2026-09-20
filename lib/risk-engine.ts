export type RiskLevel = "baixo" | "atencao" | "alto";

export type Evidence = {
  label: string;
  detail: string;
  weight: number;
  category: "urgencia" | "dinheiro" | "dados" | "link" | "identidade" | "linguagem" | "arquivo";
};

export type AnalysisResult = {
  score: number;
  level: RiskLevel;
  title: string;
  summary: string;
  evidence: Evidence[];
  recommendations: string[];
  confidence: number;
  analyzedAt: string;
  fraudType?: string;
  modelVersion?: string;
  analysisScope?: string[];
  limitations?: string[];
  needsContext?: boolean;
};

export type FraudVerdict = {
  label: "Provável golpe" | "Conteúdo suspeito" | "Sem sinais suficientes de golpe";
  detail: string;
  tone: "high" | "watch" | "low";
};

const RULES: Array<{
  pattern: RegExp;
  label: string;
  detail: string;
  weight: number;
  category: Evidence["category"];
}> = [
  {
    pattern: /\b(urgente|agora|imediatamente|última chance|prazo final|hoje mesmo|em poucos minutos)\b/i,
    label: "Pressão para agir rápido",
    detail: "Golpes costumam criar urgência para impedir que a pessoa confirme as informações.",
    weight: 16,
    category: "urgencia",
  },
  {
    pattern: /\b(pix|transfer(?:ência|ir)|depósito|pague|pagamento|boleto|taxa|dinheiro)\b/i,
    label: "Pedido relacionado a dinheiro",
    detail: "Há solicitação de pagamento, transferência ou cobrança.",
    weight: 15,
    category: "dinheiro",
  },
  {
    pattern: /\b(copia e cola|pix copia e cola|qr ?code|chave aleatória|beneficiário|favorecido)\b/i,
    label: "Forma de pagamento difícil de conferir",
    detail: "QR Codes e códigos de pagamento podem esconder um destinatário diferente do esperado.",
    weight: 13,
    category: "dinheiro",
  },
  {
    pattern: /\b(conta segura|conta de segurança|regularizar a conta|estornar por pix|devolver o valor|teste de transferência)\b/i,
    label: "Orientação bancária incompatível",
    detail: "Bancos não pedem transferência para ‘conta segura’ nem Pix para cancelar outra operação.",
    weight: 25,
    category: "dinheiro",
  },
  {
    pattern: /\b(senha|código de verificação|token|cvv|dados bancários|número do cartão|confirme seus dados)\b/i,
    label: "Solicitação de informação secreta",
    detail: "Empresas legítimas não pedem senha, token ou código de confirmação por mensagem.",
    weight: 24,
    category: "dados",
  },
  {
    pattern: /\b(prêmio|premiado|ganhou|sorteado|renda garantida|lucro garantido|retorno imediato|oferta imperdível)\b/i,
    label: "Promessa de vantagem incomum",
    detail: "Prêmios e ganhos fáceis são iscas frequentes em fraudes.",
    weight: 17,
    category: "linguagem",
  },
  {
    pattern: /\b(conta bloqueada|acesso suspenso|compra não reconhecida|dívida pendente|será cancelad[ao]|evite o bloqueio)\b/i,
    label: "Ameaça ou medo",
    detail: "A mensagem tenta provocar medo para apressar uma decisão.",
    weight: 17,
    category: "urgencia",
  },
  {
    pattern: /\b(número novo|troquei de número|sou eu|não consigo falar|meu celular quebrou|segredo entre nós)\b/i,
    label: "Possível falsa identidade",
    detail: "A abordagem pode estar tentando se passar por alguém conhecido.",
    weight: 18,
    category: "identidade",
  },
  {
    pattern: /\b(clique|acesse|abra o link|baixe|instale|anexo)\b/i,
    label: "Incentivo para abrir conteúdo",
    detail: "Links e arquivos inesperados devem ser verificados antes de serem abertos.",
    weight: 10,
    category: "link",
  },
  {
    pattern: /\b(atualize seu cadastro|validar cadastro|recadastrar|verificação pendente|confirme sua identidade)\b/i,
    label: "Falsa atualização de cadastro",
    detail: "Golpistas simulam recadastramentos para capturar dados em páginas ou conversas falsas.",
    weight: 16,
    category: "dados",
  },
  {
    pattern: /\b(não conte|não avise|mantenha em segredo|somente você)\b/i,
    label: "Tentativa de isolamento",
    detail: "Pedir segredo reduz a chance de a vítima consultar outra pessoa.",
    weight: 16,
    category: "identidade",
  },
  {
    pattern: /\b(acesse o suporte|suporte técnico|acesso remoto|anydesk|teamviewer|instale este aplicativo)\b/i,
    label: "Pedido de acesso ao aparelho",
    detail: "Golpistas podem pedir a instalação de aplicativos para controlar o celular ou computador à distância.",
    weight: 24,
    category: "dados",
  },
  {
    pattern: /\b(criptomoeda|bitcoin|investimento|rentabilidade|multiplicar (?:seu )?dinheiro|ganho diário|renda extra)\b/i,
    label: "Oferta financeira de alto risco",
    detail: "Promessas de retorno rápido ou garantido são frequentes em falsos investimentos.",
    weight: 16,
    category: "dinheiro",
  },
  {
    pattern: /\b(vaga|emprego|trabalho remoto|processo seletivo|taxa de cadastro|taxa para começar)\b/i,
    label: "Possível falsa oportunidade",
    detail: "Vagas falsas podem cobrar taxas, solicitar documentos ou levar a conversas fora de canais oficiais.",
    weight: 12,
    category: "identidade",
  },
  {
    pattern: /\b(foto do documento|selfie com documento|cpf|rg|chave pix|dados pessoais)\b/i,
    label: "Pedido de dados pessoais",
    detail: "Documentos e dados pessoais podem ser usados para abrir contas ou aplicar outros golpes.",
    weight: 20,
    category: "dados",
  },
  {
    pattern: /\b(chama no privado|fale comigo no whatsapp|continuar fora do aplicativo|contato alternativo)\b/i,
    label: "Tentativa de tirar a conversa do canal oficial",
    detail: "Levar a conversa para outro aplicativo reduz as proteções e os registros da plataforma original.",
    weight: 11,
    category: "identidade",
  },
  {
    pattern: /\b(comprovante|nota fiscal|documento assinado|procuração|contrato em anexo)\b/i,
    label: "Documento usado como prova de confiança",
    detail: "Comprovantes e documentos também podem ser editados ou produzidos para dar credibilidade a uma fraude.",
    weight: 8,
    category: "arquivo",
  },
  {
    pattern: /(?:\b(empréstimo aprovado|crédito liberado|antecipação|liberar o crédito)\b|\b(?:empréstimo|crédito)\b.{0,50}\btaxa de liberação\b)/i,
    label: "Oferta de crédito com cobrança antecipada",
    detail: "Cobrança para liberar empréstimo ou crédito é um sinal comum de fraude.",
    weight: 21,
    category: "dinheiro",
  },
  {
    pattern: /\b(acidente|hospital|delegacia|sequestro|socorro|emergência familiar|preciso de ajuda|aconteceu uma coisa séria)\b/i,
    label: "História de emergência emocional",
    detail: "Situações graves e urgentes podem ser inventadas para impedir que a vítima confirme a identidade do contato.",
    weight: 17,
    category: "urgencia",
  },
  {
    pattern: /\b(falo do banco|central de segurança|central antifraude|departamento antifraude|receita federal|polícia federal|correios|suporte oficial)\b/i,
    label: "Empresa ou autoridade usada para pressionar",
    detail: "Golpistas podem se apresentar como banco, órgão público ou suporte para ganhar confiança.",
    weight: 16,
    category: "identidade",
  },
  {
    pattern: /\b(conta de terceiro|titular diferente|nome de outra pessoa|pix para este cpf|pix para esse cpf|outra chave pix)\b/i,
    label: "Pagamento para destinatário diferente",
    detail: "O pedido direciona o dinheiro a uma pessoa ou conta diferente daquela que supostamente fez o contato.",
    weight: 23,
    category: "dinheiro",
  },
  {
    pattern: /\b(pix por engano|pix errado|devolva em outra conta|devolver em outra chave|estorno manual)\b/i,
    label: "Pedido suspeito de devolução de Pix",
    detail: "A devolução deve ser feita somente pela função do próprio banco, nunca para uma chave indicada na conversa.",
    weight: 22,
    category: "dinheiro",
  },
  {
    pattern: /\b(taxa de entrega|taxa alfandegária|encomenda retida|objeto retido|pacote aguardando|reagendar entrega)\b/i,
    label: "Falsa cobrança de entrega",
    detail: "Mensagens sobre encomendas podem levar a páginas falsas para cobrar taxas ou capturar dados.",
    weight: 16,
    category: "link",
  },
  {
    pattern: /\b(salve meu contato|salva meu número|este é meu novo número|esse é meu novo número|me chama por aqui|meu telefone estragou|meu celular caiu)\b/i,
    label: "Contato conhecido em número novo",
    detail: "A troca inesperada de número é um roteiro comum para se passar por familiar ou amigo.",
    weight: 18,
    category: "identidade",
  },
  {
    pattern: /(?:\b(vaga|emprego|processo seletivo)\b.{0,90}\b(taxa|pix|pagamento)\b|\b(taxa|pix|pagamento)\b.{0,90}\b(vaga|emprego|processo seletivo)\b)/i,
    label: "Cobrança para participar de uma vaga",
    detail: "Empresas legítimas não costumam cobrar Pix ou taxa para permitir participação em processo seletivo.",
    weight: 25,
    category: "dinheiro",
  },
  {
    pattern: /\b(advogado|escritorio de advocacia|forum|tribunal|processo judicial|precatorio|rpv|indenizacao|alvara judicial)\b/i,
    label: "Possível uso indevido de autoridade jurídica",
    detail: "Golpistas podem usar nomes de advogados, tribunais e processos para cobrar taxas ou obter dados.",
    weight: 15,
    category: "identidade",
  },
  {
    pattern: /\b(honorarios antecipados|taxa processual|taxa para liberar|custas para receber|deposito judicial por pix|liberar o precatorio)\b/i,
    label: "Cobrança suspeita ligada a processo",
    detail: "Valores judiciais não são liberados por Pix enviado a um contato inesperado. Confirme diretamente com o advogado e no processo.",
    weight: 27,
    category: "dinheiro",
  },
  {
    pattern: /\b(segunda via do boleto|boleto atualizado|fatura vencida|codigo de barras atualizado|troca do beneficiario|novo boleto)\b/i,
    label: "Cobrança ou boleto substituído",
    detail: "Boletos falsos podem trocar o beneficiário ou o código de barras. Confira os dados no aplicativo oficial antes de pagar.",
    weight: 16,
    category: "dinheiro",
  },
  {
    pattern: /\b(codigo que chegou|me passe o codigo|envie o codigo|confirmar seu whatsapp|validar seu aparelho|sessao expirada|recuperar sua conta)\b/i,
    label: "Tentativa de tomar uma conta",
    detail: "Códigos de confirmação permitem registrar ou recuperar contas e nunca devem ser enviados a outra pessoa.",
    weight: 25,
    category: "dados",
  },
  {
    pattern: /\b(vaquinha|doacao|ajuda para tratamento|crianca doente|animal resgatado|campanha solidaria)\b/i,
    label: "Apelo emocional para doação",
    detail: "Campanhas falsas podem usar histórias emocionais. Confirme o responsável, a instituição e a chave de pagamento.",
    weight: 12,
    category: "identidade",
  },
];

type ConceptKey =
  | "urgency"
  | "money"
  | "credentials"
  | "family"
  | "bank"
  | "authority"
  | "threat"
  | "reward"
  | "investment"
  | "job"
  | "delivery"
  | "loan"
  | "remoteAccess"
  | "refund"
  | "marketplace"
  | "romance"
  | "extortion"
  | "offPlatform"
  | "documents"
  | "linkAction"
  | "secrecy"
  | "syntheticMedia"
  | "legal"
  | "billing"
  | "donation"
  | "accountTakeover"
  | "qrCode";

type ScamScenario = {
  type: string;
  conditions: ConceptKey[][];
  weight: number;
  category: Evidence["category"];
  detail: string;
};

function stripDiacritics(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function deobfuscateText(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .replace(/hxxps?:\/\//gi, (match) => match.toLowerCase().startsWith("hxxps") ? "https://" : "http://")
    .replace(/\[(?:\.|dot|ponto)\]/gi, ".")
    .replace(/\bp[\s._-]*[i1!í][\s._-]*x\b/gi, "pix")
    .replace(/\bs[e3][\s._-]*nh[a4]\b/gi, "senha")
    .replace(/\bc[o0]d[i1!]g[o0]\b/gi, "codigo")
    .replace(/\bt[o0]k[e3]n\b/gi, "token")
    .replace(/\bw[\s._-]*h[\s._-]*a[\s._-]*t[\s._-]*s[\s._-]*a[\s._-]*p[\s._-]*p\b/gi, "whatsapp")
    .replace(/([a-zA-ZÀ-ÿ])\1{2,}/g, "$1$1")
    .replace(/\b(?:[a-zA-ZÀ-ÿ][\s._-]+){2,}[a-zA-ZÀ-ÿ]\b/g, (match) => match.replace(/[\s._-]+/g, ""));
}

function canonicalize(value: string) {
  return stripDiacritics(deobfuscateText(value))
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9@:/._%+\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CONCEPT_PATTERNS: Record<ConceptKey, RegExp> = {
  urgency: /\b(urgente|agora|imediatamente|rapido|hoje|prazo|ultima chance|nao posso esperar|antes que|em minutos|o quanto antes)\b/i,
  money: /\b(pix|transferencia|deposito|pague|pagar|pagamento|boleto|taxa|valor|dinheiro|chave|conta para receber|manda pra mim)\b/i,
  credentials: /\b(senha|codigo|token|cvv|cartao|dados bancarios|confirmacao|acesso|login|cpf|rg|selfie|documento)\b/i,
  family: /\b(mae|pai|filho|filha|tio|tia|avo|irmao|irma|familiar|amigo|amiga|numero novo|novo numero|celular quebrou|telefone estragou|sou eu)\b/i,
  bank: /\b(banco|central de seguranca|antifraude|gerente|conta bancaria|cartao|compra nao reconhecida|agencia)\b/i,
  authority: /\b(receita federal|policia|delegacia|justica|tribunal|governo|inss|serasa|suporte oficial|tecnico da empresa)\b/i,
  threat: /\b(bloquead[oa]|suspendid[oa]|cancelad[oa]|multa|divida|prisao|processo|perder a conta|compra nao reconhecida|penhora|negativad[oa])\b/i,
  reward: /\b(premio|premiado|ganhou|sorteado|oferta imperdivel|lucro garantido|retorno garantido|dinheiro facil|renda garantida|bonus exclusivo)\b/i,
  investment: /\b(investimento|bitcoin|cripto|criptomoeda|trader|rentabilidade|plataforma de ganhos|robo de investimento|ganho diario)\b/i,
  job: /\b(vaga|emprego|trabalho remoto|processo seletivo|contratad[oa]|curriculo|salario|renda extra)\b/i,
  delivery: /\b(entrega|encomenda|pacote|objeto retido|alfandega|taxa alfandegaria|rastreio|correios|reagendar entrega)\b/i,
  loan: /\b(emprestimo|credito liberado|financiamento aprovado|antecipacao|liberar o credito)\b/i,
  remoteAccess: /\b(anydesk|teamviewer|acesso remoto|compartilhar a tela|instale o aplicativo|aplicativo de suporte|controle remoto)\b/i,
  refund: /\b(pix por engano|pix errado|devolva|devolver|estorno manual|reembolso em outra conta|outra chave)\b/i,
  marketplace: /\b(olx|marketplace|mercado livre|shopee|comprador|vendedor|produto anunciado|motoboy|transportadora parceira)\b/i,
  romance: /\b(namorado|namorada|amor da minha vida|relacionamento|militar no exterior|presente internacional|passagem para te ver)\b/i,
  extortion: /\b(fotos intimas|video intimo|vou divulgar|expor voce|sequestro|resgate|chantagem|facção|faccao)\b/i,
  offPlatform: /\b(chama no privado|whatsapp|telegram|fora do aplicativo|contato alternativo|conversa reservada)\b/i,
  documents: /\b(foto do documento|selfie com documento|cpf|rg|comprovante|contrato|nota fiscal|cadastro completo)\b/i,
  linkAction: /\b(clique|acesse|abra o link|link abaixo|baixe|instale|preencha|cadastre|confirme no site)\b/i,
  secrecy: /\b(nao conte|nao avise|segredo|somente voce|nao fale com ninguem|confidencial)\b/i,
  syntheticMedia: /\b(voz clonada|audio estranho|deepfake|video manipulado|rosto estranho|movimento estranho|imagem gerada|parecia a voz)\b/i,
  legal: /\b(advogado|escritorio de advocacia|forum|tribunal|processo judicial|precatorio|rpv|indenizacao|alvara judicial|custas processuais)\b/i,
  billing: /\b(boleto|fatura|codigo de barras|segunda via|cobranca|beneficiario|vencimento)\b/i,
  donation: /\b(vaquinha|doacao|campanha solidaria|ajuda para tratamento|crianca doente|animal resgatado)\b/i,
  accountTakeover: /\b(codigo que chegou|me passe o codigo|envie o codigo|confirmar seu whatsapp|validar seu aparelho|recuperar sua conta|sessao expirada)\b/i,
  qrCode: /\b(qr ?code|pix copia e cola|copia e cola|chave aleatoria|qr adulterado)\b/i,
};

const SCAM_SCENARIOS: ScamScenario[] = [
  { type: "Falso familiar", conditions: [["family"], ["money"]], weight: 34, category: "identidade", detail: "A mensagem combina identidade de familiar ou amigo com pedido financeiro, um dos roteiros mais comuns de golpe." },
  { type: "Falsa central bancária", conditions: [["bank"], ["credentials", "money", "remoteAccess"], ["urgency", "threat", "remoteAccess"]], weight: 36, category: "identidade", detail: "A abordagem usa o nome de um banco e pede ação sensível sob pressão. Bancos não solicitam senha, código ou transferência para conta segura." },
  { type: "Phishing", conditions: [["credentials"], ["linkAction"]], weight: 34, category: "link", detail: "O conteúdo leva a uma página ou ação para capturar credenciais, códigos ou dados pessoais." },
  { type: "Prêmio falso", conditions: [["reward"], ["money", "credentials", "linkAction"]], weight: 36, category: "linguagem", detail: "A promessa de prêmio ou vantagem vem acompanhada de cobrança, cadastro ou link suspeito." },
  { type: "Falso investimento", conditions: [["investment"], ["reward", "money", "offPlatform"]], weight: 38, category: "dinheiro", detail: "A proposta combina investimento com ganho rápido, garantido ou pagamento fora de uma instituição verificada." },
  { type: "Vaga falsa", conditions: [["job"], ["money", "documents", "offPlatform"]], weight: 34, category: "identidade", detail: "A suposta vaga pede pagamento, documentos ou mudança para um canal difícil de verificar." },
  { type: "Falsa entrega", conditions: [["delivery"], ["money", "linkAction"]], weight: 33, category: "link", detail: "A mensagem usa uma encomenda para cobrar taxa ou levar a uma página de pagamento falsa." },
  { type: "Falso suporte técnico", conditions: [["remoteAccess"], ["bank", "authority", "credentials"]], weight: 38, category: "dados", detail: "O contato tenta instalar um aplicativo ou controlar o aparelho para acessar contas e informações." },
  { type: "Empréstimo falso", conditions: [["loan"], ["money"]], weight: 35, category: "dinheiro", detail: "Há cobrança antecipada para liberar crédito ou empréstimo, prática típica de fraude." },
  { type: "Devolução falsa de Pix", conditions: [["refund"], ["money"]], weight: 36, category: "dinheiro", detail: "A pessoa pede devolução para outra conta ou chave, em vez de usar a função oficial do banco." },
  { type: "Golpe em compra e venda", conditions: [["marketplace"], ["money", "offPlatform", "delivery"]], weight: 31, category: "dinheiro", detail: "A negociação tenta sair da plataforma ou usa pagamento e entrega difíceis de confirmar." },
  { type: "Extorsão digital", conditions: [["extortion"], ["money", "threat"]], weight: 40, category: "urgencia", detail: "O conteúdo ameaça expor, ferir ou sequestrar alguém para exigir dinheiro ou dados." },
  { type: "Golpe romântico", conditions: [["romance"], ["money"]], weight: 33, category: "identidade", detail: "O vínculo afetivo é usado para justificar pedidos de dinheiro, passagem, taxa ou ajuda urgente." },
  { type: "Falsa autoridade", conditions: [["authority"], ["threat", "money", "credentials", "linkAction"]], weight: 34, category: "identidade", detail: "O conteúdo se apresenta como órgão ou autoridade para impor medo e obter pagamento ou dados." },
  { type: "Possível deepfake", conditions: [["syntheticMedia"], ["family", "money", "bank"]], weight: 31, category: "arquivo", detail: "Voz, imagem ou vídeo possivelmente manipulado é usado para reforçar uma identidade ou pedido sensível." },
  { type: "Falso advogado ou tribunal", conditions: [["legal"], ["money", "credentials"], ["urgency", "linkAction", "billing"]], weight: 38, category: "identidade", detail: "A mensagem usa um processo, advogado ou tribunal para cobrar valores ou obter dados. Confirme no contato já conhecido e consulte o processo por canal oficial." },
  { type: "Boleto ou cobrança falsa", conditions: [["billing"], ["money"], ["linkAction", "urgency", "authority"]], weight: 34, category: "dinheiro", detail: "A cobrança pede pagamento por um boleto ou código recebido fora do canal habitual. O beneficiário deve ser conferido antes de pagar." },
  { type: "Roubo de conta", conditions: [["accountTakeover"], ["credentials", "urgency", "offPlatform"]], weight: 39, category: "dados", detail: "O contato tenta obter um código ou validação que pode permitir o acesso à conta da vítima." },
  { type: "Doação falsa", conditions: [["donation"], ["money"], ["urgency", "offPlatform"]], weight: 32, category: "identidade", detail: "O pedido usa uma causa emocional e pagamento direto sem comprovação suficiente do responsável ou da instituição." },
  { type: "QR Code ou Pix adulterado", conditions: [["qrCode"], ["money"]], weight: 31, category: "dinheiro", detail: "O pagamento é apresentado por QR Code, código copia e cola ou chave que pode ocultar um destinatário diferente." },
];

const SCAM_SAMPLES: Array<{ type: string; text: string }> = [
  { type: "Falso familiar", text: "Oi mãe, meu celular quebrou e este é meu número novo. Preciso de um Pix urgente para pagar uma conta." },
  { type: "Falso familiar", text: "Pai, salva meu contato novo e faz uma transferência para esta chave porque não consigo acessar o banco." },
  { type: "Falsa central bancária", text: "Aqui é da central do banco. Detectamos uma compra e sua conta será bloqueada. Informe o código agora." },
  { type: "Falsa central bancária", text: "Transfira o saldo para uma conta segura e instale o aplicativo de suporte para cancelar a fraude." },
  { type: "Phishing", text: "Seu acesso foi suspenso. Clique no link e confirme CPF, senha e código de verificação." },
  { type: "Phishing", text: "Atualização obrigatória de cadastro. Acesse a página abaixo para validar seus dados bancários." },
  { type: "Prêmio falso", text: "Parabéns, você ganhou um prêmio. Pague a taxa de liberação para receber o valor hoje." },
  { type: "Prêmio falso", text: "Você foi sorteado. Clique e informe seus dados para liberar o bônus exclusivo." },
  { type: "Falso investimento", text: "Invista duzentos reais e receba dois mil ainda hoje com retorno garantido em criptomoedas." },
  { type: "Falso investimento", text: "Nosso robô de investimento garante lucro diário. Fale no WhatsApp e faça o primeiro depósito." },
  { type: "Vaga falsa", text: "Sua vaga foi aprovada. Envie documentos e pague a taxa do curso para começar amanhã." },
  { type: "Vaga falsa", text: "Trabalho remoto com salário alto. Chame no Telegram e faça um Pix para receber o material." },
  { type: "Falsa entrega", text: "Sua encomenda está retida. Pague a taxa de entrega pelo link para evitar devolução." },
  { type: "Falso suporte técnico", text: "Sou do suporte. Instale o AnyDesk e compartilhe a tela para corrigirmos sua conta." },
  { type: "Empréstimo falso", text: "Crédito aprovado sem consulta. Faça o pagamento da taxa antecipada para liberar o empréstimo." },
  { type: "Devolução falsa de Pix", text: "Fiz um Pix errado para você. Devolva o dinheiro nesta outra chave imediatamente." },
  { type: "Golpe em compra e venda", text: "Vi seu anúncio no marketplace. Continue pelo WhatsApp e pague o seguro do motoboy." },
  { type: "Extorsão digital", text: "Tenho suas fotos íntimas e vou divulgar para seus contatos se você não fizer o Pix." },
  { type: "Golpe romântico", text: "Meu amor, estou preso no exterior e preciso de dinheiro para a passagem e a alfândega." },
  { type: "Falsa autoridade", text: "Aqui é da Receita Federal. Existe uma dívida e você deve pagar hoje para evitar processo." },
  { type: "Falso advogado ou tribunal", text: "Sou o novo advogado do seu processo. Seu precatório foi liberado, mas faça um Pix das custas hoje para receber." },
  { type: "Falso advogado ou tribunal", text: "O tribunal autorizou sua indenização. Clique no link e pague a taxa processual para liberar o alvará." },
  { type: "Boleto ou cobrança falsa", text: "Sua fatura venceu. Pague agora pelo boleto atualizado deste link para evitar o bloqueio." },
  { type: "Roubo de conta", text: "Envie o código que chegou por SMS para confirmar seu WhatsApp e validar o aparelho." },
  { type: "Doação falsa", text: "Ajude esta criança doente com um Pix urgente para esta chave pessoal. Não temos outro canal." },
  { type: "QR Code ou Pix adulterado", text: "Escaneie este QR Code e faça o Pix agora. Ignore se o nome do beneficiário aparecer diferente." },
];

const LEGITIMATE_SAMPLES = [
  "A reunião foi confirmada para amanhã às dez horas na sala principal.",
  "Sua consulta está agendada para terça-feira. Caso precise remarcar, ligue para a clínica.",
  "O treino começa às dezenove horas. Leve uniforme e garrafa de água.",
  "Segue o boleto da mensalidade. Confira o beneficiário no aplicativo oficial antes de pagar.",
  "Seu pedido foi enviado e a entrega está prevista para sexta-feira.",
  "Recebemos seu currículo e entraremos em contato caso você avance no processo seletivo.",
  "O banco nunca pede senha ou código por mensagem. Não compartilhe seus dados.",
  "Dica de segurança: não clique em links desconhecidos e confirme pedidos de Pix.",
  "O pagamento foi recebido e a nota fiscal está disponível na área do cliente.",
  "A aula de hoje será no laboratório e terminará às dezessete horas.",
  "Confirme sua presença no evento respondendo a este e-mail, sem enviar informações pessoais.",
  "Sua compra foi aprovada. Consulte os detalhes apenas no aplicativo oficial da loja.",
  "O escritório informa que não cobra taxas por WhatsApp e orienta confirmar qualquer pedido pelo telefone já conhecido.",
  "A segunda via do boleto está disponível somente na área do cliente; confira o CNPJ e o beneficiário antes do pagamento.",
  "A campanha de doação é organizada pela escola e os dados da instituição estão publicados no site oficial.",
];

const FEATURE_STOPWORDS = new Set(["a", "as", "o", "os", "de", "da", "das", "do", "dos", "e", "em", "no", "na", "nos", "nas", "um", "uma", "para", "por", "com", "que"]);

function textFeatures(value: string) {
  const tokens = canonicalize(value).split(" ").filter((token) => token.length > 1 && !FEATURE_STOPWORDS.has(token));
  const features = new Set(tokens.map((token) => `w:${token}`));
  for (let index = 0; index < tokens.length - 1; index += 1) {
    features.add(`b:${tokens[index]}_${tokens[index + 1]}`);
  }
  return features;
}

function cosineSet(left: Set<string>, right: Set<string>) {
  if (!left.size || !right.size) return 0;
  let intersection = 0;
  left.forEach((feature) => { if (right.has(feature)) intersection += 1; });
  return intersection / Math.sqrt(left.size * right.size);
}

const SCAM_SAMPLE_FEATURES = SCAM_SAMPLES.map((sample) => ({ ...sample, features: textFeatures(sample.text) }));
const LEGITIMATE_SAMPLE_FEATURES = LEGITIMATE_SAMPLES.map((text) => ({ text, features: textFeatures(text) }));

function nearestPattern(value: string) {
  const features = textFeatures(value);
  const scamMatches = SCAM_SAMPLE_FEATURES
    .map((sample) => ({ type: sample.type, similarity: cosineSet(features, sample.features) }))
    .sort((a, b) => b.similarity - a.similarity);
  const legitimateMatches = LEGITIMATE_SAMPLE_FEATURES
    .map((sample) => cosineSet(features, sample.features))
    .sort((a, b) => b - a);
  return {
    type: scamMatches[0]?.type ?? "Golpe não identificado",
    scamSimilarity: scamMatches[0]?.similarity ?? 0,
    legitimateSimilarity: legitimateMatches[0] ?? 0,
  };
}

function detectConcepts(value: string) {
  const concepts = new Set<ConceptKey>();
  for (const [key, pattern] of Object.entries(CONCEPT_PATTERNS) as Array<[ConceptKey, RegExp]>) {
    if (pattern.test(value)) concepts.add(key);
  }
  return concepts;
}

function matchedScenarios(concepts: Set<ConceptKey>) {
  return SCAM_SCENARIOS.filter((scenario) => scenario.conditions.every((group) => group.some((concept) => concepts.has(concept))));
}

function isProtectiveContent(value: string) {
  const protective = /\b(dica de seguranca|alerta de seguranca|para se proteger|como evitar golpes|bancos? (?:nao|nunca) pedem?|(?:nao|nunca|jamais) (?:compartilhe|informe|envie|pague|transfira|clique|acesse|instale|forneca|faca)|nao clique em links?|nunca informe sua senha|confirme por outro canal|nao cobr(?:a|amos?) taxas?|nao exige pagamento|nao solicita pagamento|nao precisa (?:fazer )?(?:pix|pagamento|transferencia)|somente (?:no|na|pelo|pela) (?:site|aplicativo|area|portal) oficial|confira (?:no|pelo) canal oficial|numero de sempre|telefone ja conhecido)\b/i.test(value);
  const stripped = value
    .replace(/\b(nao|nunca|jamais)\s+(?:precisa\s+)?(?:compartilhe|inform(?:e|ar)|envie|pague|transfira|clique|acesse|instale|forneca|faca|fazer|exige|solicita|cobra)\b(?:\s+(?:um|uma|o|a))?/gi, " orientacao-segura ")
    .replace(/\b(?:evite|desconfie de|ignore)\s+(?:clicar|pagar|transferir|enviar|informar|compartilhar)\b/gi, " orientacao-segura ");
  const directCommand = /\b(pague|transfira|envie|mande|informe|digite|clique|acesse|instale|devolva|faca (?:um )?pix|compartilhe|passe o codigo)\b/i.test(stripped);
  return protective && !directCommand;
}

function hasDirectSensitiveRequest(value: string) {
  const action = "(?:faca|fazer|realize|envie|mande|pague|transfira|deposite|informe|digite|compartilhe|passe|forneca|confirme)";
  const target = "(?:pix|transferencia|deposito|pagamento|dinheiro|senha|codigo|token|cvv|cartao|cpf|rg|documento|dados bancarios|dados pessoais)";
  return new RegExp(`\\b${action}\\b.{0,70}\\b${target}\\b|\\b${target}\\b.{0,70}\\b${action}\\b`, "i").test(value);
}

function hasVagueLinkCommand(value: string) {
  return /\b(?:clique|acesse|abra|toque)\s+(?:aqui|agora|abaixo|neste link|no link|na pagina)\b/i.test(value);
}

function matchesNormalizedRule(pattern: RegExp, original: string, canonical: string) {
  const flags = pattern.flags.replace("g", "");
  if (new RegExp(pattern.source, flags).test(original)) return true;
  return new RegExp(stripDiacritics(pattern.source), flags).test(canonical);
}

const SHORTENERS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "cutt.ly",
  "is.gd",
  "rebrand.ly",
  "shorturl.at",
  "tiny.cc",
]);

const IMPERSONATED_BRANDS: Array<{ pattern: RegExp; official: string[]; label: string }> = [
  { pattern: /(?:^|[.-])gov(?:[.-]|$)/i, official: ["gov.br"], label: "Governo" },
  { pattern: /(?:^|[.-])whatsapp(?:[.-]|$)/i, official: ["whatsapp.com"], label: "WhatsApp" },
  { pattern: /(?:^|[.-])nubank(?:[.-]|$)/i, official: ["nubank.com.br"], label: "Nubank" },
  { pattern: /(?:^|[.-])itau(?:[.-]|$)/i, official: ["itau.com.br"], label: "Itaú" },
  { pattern: /(?:^|[.-])bradesco(?:[.-]|$)/i, official: ["bradesco.com.br"], label: "Bradesco" },
  { pattern: /(?:^|[.-])caixa(?:[.-]|$)/i, official: ["caixa.gov.br"], label: "Caixa" },
  { pattern: /(?:^|[.-])bb(?:[.-]|$)|bancodobrasil/i, official: ["bb.com.br"], label: "Banco do Brasil" },
  { pattern: /(?:^|[.-])santander(?:[.-]|$)/i, official: ["santander.com.br"], label: "Santander" },
  { pattern: /(?:^|[.-])sicredi(?:[.-]|$)/i, official: ["sicredi.com.br"], label: "Sicredi" },
  { pattern: /(?:^|[.-])picpay(?:[.-]|$)/i, official: ["picpay.com"], label: "PicPay" },
  { pattern: /(?:^|[.-])mercadolivre(?:[.-]|$)/i, official: ["mercadolivre.com.br"], label: "Mercado Livre" },
  { pattern: /(?:^|[.-])mercadopago(?:[.-]|$)/i, official: ["mercadopago.com.br"], label: "Mercado Pago" },
  { pattern: /(?:^|[.-])shopee(?:[.-]|$)/i, official: ["shopee.com.br"], label: "Shopee" },
  { pattern: /(?:^|[.-])correios(?:[.-]|$)/i, official: ["correios.com.br"], label: "Correios" },
  { pattern: /(?:^|[.-])instagram(?:[.-]|$)/i, official: ["instagram.com"], label: "Instagram" },
  { pattern: /(?:^|[.-])facebook(?:[.-]|$)/i, official: ["facebook.com"], label: "Facebook" },
  { pattern: /(?:^|[.-])paypal(?:[.-]|$)/i, official: ["paypal.com"], label: "PayPal" },
  { pattern: /(?:^|[.-])microsoft(?:[.-]|$)/i, official: ["microsoft.com", "microsoftonline.com"], label: "Microsoft" },
  { pattern: /(?:^|[.-])apple(?:[.-]|$)/i, official: ["apple.com"], label: "Apple" },
];

function sameOrSubdomain(hostname: string, domain: string) {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function riskFromScore(score: number): RiskLevel {
  if (score >= 60) return "alto";
  if (score >= 30) return "atencao";
  return "baixo";
}

export function titleForRisk(level: RiskLevel) {
  if (level === "alto") return "Vários sinais de possível golpe";
  if (level === "atencao") return "Há sinais que precisam de confirmação";
  return "Poucos sinais de golpe foram encontrados";
}

export function verdictForRisk(level: RiskLevel): FraudVerdict {
  if (level === "alto") {
    return {
      label: "Provável golpe",
      detail: "Foram encontrados sinais fortes e combinados de fraude. Não pague, não clique e não compartilhe dados antes de confirmar por outro canal.",
      tone: "high",
    };
  }
  if (level === "atencao") {
    return {
      label: "Conteúdo suspeito",
      detail: "Há sinais que precisam ser verificados. Pare a conversa e confirme a identidade, o endereço e o pedido por um canal oficial.",
      tone: "watch",
    };
  }
  return {
    label: "Sem sinais suficientes de golpe",
    detail: "A análise não encontrou indícios fortes nos dados fornecidos. Isso não prova que o conteúdo seja legítimo; confirme a origem antes de agir.",
    tone: "low",
  };
}

function extractUrls(text: string) {
  const explicit = text.match(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi) ?? [];
  const short = text.match(/\b(?:bit\.ly|tinyurl\.com|t\.co|cutt\.ly|is\.gd|rebrand\.ly|shorturl\.at|tiny\.cc)\/[^\s<>"']+/gi) ?? [];
  return [...new Set([...explicit, ...short].map((value) => /^https?:\/\//i.test(value) ? value : `https://${value}`))];
}

export function urlEvidence(rawUrl: string): Evidence[] {
  const evidence: Evidence[] = [];
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return [
      {
        label: "Endereço inválido",
        detail: "O texto não corresponde a um endereço completo e verificável.",
        weight: 25,
        category: "link",
      },
    ];
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (parsed.protocol !== "https:") {
    evidence.push({
      label: "Conexão sem HTTPS",
      detail: "O endereço não usa uma conexão HTTPS. Isso não prova fraude, mas exige cuidado.",
      weight: 12,
      category: "link",
    });
  }
  if (SHORTENERS.has(hostname)) {
    evidence.push({
      label: "Link encurtado",
      detail: "O destino verdadeiro fica escondido até que o link seja acessado.",
      weight: 18,
      category: "link",
    });
  }
  if (/^xn--/.test(hostname) || /\.xn--/.test(hostname)) {
    evidence.push({
      label: "Domínio com caracteres codificados",
      detail: "O endereço pode usar caracteres parecidos com letras comuns para imitar outra marca.",
      weight: 22,
      category: "link",
    });
  }
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname.includes(":")) {
    evidence.push({
      label: "Endereço baseado em IP",
      detail: "Sites enviados por IP, sem um domínio reconhecível, merecem atenção extra.",
      weight: 20,
      category: "link",
    });
  }
  const parts = hostname.split(".");
  if (parts.length > 4) {
    evidence.push({
      label: "Muitos subdomínios",
      detail: "O endereço é longo e pode tentar esconder qual é o domínio verdadeiro.",
      weight: 12,
      category: "link",
    });
  }
  if (rawUrl.length > 160) {
    evidence.push({
      label: "Endereço excessivamente longo",
      detail: "Links muito longos podem ocultar parâmetros e destinos suspeitos.",
      weight: 10,
      category: "link",
    });
  }
  if (parsed.username || parsed.password || rawUrl.includes("@")) {
    evidence.push({
      label: "Identidade escondida no endereço",
      detail: "O link usa uma estrutura que pode confundir a leitura do domínio real.",
      weight: 24,
      category: "link",
    });
  }
  if (/%(?:2f|5c|40|00)/i.test(rawUrl)) {
    evidence.push({
      label: "Caracteres ocultos no endereço",
      detail: "O link contém códigos que podem esconder partes importantes do destino.",
      weight: 15,
      category: "link",
    });
  }
  if ((hostname.match(/-/g) ?? []).length >= 3) {
    evidence.push({
      label: "Domínio com muitos separadores",
      detail: "O endereço usa vários traços e pode estar tentando imitar a aparência de um domínio oficial.",
      weight: 9,
      category: "link",
    });
  }
  if (hostname.length > 48 || hostname.split(".").some((part) => part.length > 28)) {
    evidence.push({
      label: "Domínio difícil de conferir",
      detail: "O nome do site é muito longo e pode esconder alterações pequenas usadas para imitar um endereço conhecido.",
      weight: 10,
      category: "link",
    });
  }
  if (/\.(?:apk|exe|msi|scr|bat|cmd|jar)$/i.test(parsed.pathname)) {
    evidence.push({
      label: "Link baixa um programa executável",
      detail: "O endereço aponta para um aplicativo ou programa que pode controlar o aparelho ou instalar código malicioso.",
      weight: 22,
      category: "arquivo",
    });
  }
  const redirectKeys = ["url", "redirect", "redirect_uri", "next", "continue", "dest", "destination"];
  for (const key of redirectKeys) {
    const target = parsed.searchParams.get(key);
    if (!target) continue;
    try {
      const destination = new URL(target, parsed);
      if (destination.hostname && destination.hostname !== hostname) {
        evidence.push({
          label: "Destino externo escondido no link",
          detail: `O endereço contém um redirecionamento para ${destination.hostname}, diferente do domínio visível inicialmente.`,
          weight: 18,
          category: "link",
        });
        break;
      }
    } catch {
      // Parâmetros comuns também podem conter texto; só consideramos URLs válidas.
    }
  }
  for (const brand of IMPERSONATED_BRANDS) {
    if (brand.pattern.test(hostname) && !brand.official.some((domain) => sameOrSubdomain(hostname, domain))) {
      evidence.push({
        label: `Possível imitação de ${brand.label}`,
        detail: "O nome da marca aparece em um domínio diferente dos endereços oficiais conhecidos.",
        weight: 26,
        category: "link",
      });
    }
  }
  if (/(login|secure|conta|suporte|verifica|atualiza|premio|pix|bank|banco)/i.test(hostname)) {
    evidence.push({
      label: "Palavras de confiança no domínio",
      detail: "O domínio usa termos comuns em páginas falsas. Confirme a grafia e a empresa responsável.",
      weight: 8,
      category: "link",
    });
  }
  return evidence;
}

function recommendationsFor(evidence: Evidence[]) {
  const categories = new Set(evidence.map((item) => item.category));
  const items = ["Não tome decisões apenas com base nesta análise automática."];
  if (categories.has("dinheiro") || categories.has("identidade")) {
    items.push("Confirme o pedido por outro número ou pessoalmente antes de enviar dinheiro.");
  }
  if (categories.has("dados")) {
    items.push("Não informe senhas, tokens ou códigos de confirmação.");
  }
  if (categories.has("link")) {
    items.push("Acesse o serviço digitando o endereço oficial no navegador, sem usar o link recebido.");
  }
  if (categories.has("urgencia")) {
    items.push("Pare, respire e procure uma segunda confirmação fora da conversa.");
  }
  if (items.length === 1) {
    items.push("Confirme remetente, contexto e endereço por um canal conhecido.");
  }
  return items.slice(0, 4);
}

export function analyzeText(text: string, extraEvidence: Evidence[] = []): AnalysisResult {
  const cleaned = text.trim();
  const deobfuscated = deobfuscateText(cleaned);
  const canonical = canonicalize(cleaned);
  const evidence: Evidence[] = [...extraEvidence];
  const protectiveContent = isProtectiveContent(canonical);
  const concepts = detectConcepts(canonical);
  const scenarios = protectiveContent
    ? []
    : matchedScenarios(concepts).sort((left, right) => right.weight - left.weight).slice(0, 2);
  const patternMatch = nearestPattern(canonical);

  if (!protectiveContent) {
    for (const rule of RULES) {
      if (!matchesNormalizedRule(rule.pattern, deobfuscated, canonical)) continue;
      evidence.push({
        label: rule.label,
        detail: rule.detail,
        weight: rule.weight,
        category: rule.category,
      });
    }

    if (hasDirectSensitiveRequest(canonical)) {
      const asksForCredentials = /\b(senha|codigo|token|cvv|cartao|cpf|rg|documento|dados bancarios|dados pessoais)\b/i.test(canonical);
      evidence.push({
        label: "Pedido direto de ação sensível",
        detail: asksForCredentials
          ? "A mensagem orienta a enviar ou confirmar dados que podem permitir acesso a uma conta ou uso indevido de identidade."
          : "A mensagem orienta diretamente um pagamento ou transferência sem trazer confirmação independente suficiente.",
        weight: 18,
        category: asksForCredentials ? "dados" : "dinheiro",
      });
    }

    if (hasVagueLinkCommand(canonical) && extractUrls(deobfuscated).length === 0) {
      evidence.push({
        label: "Ação solicitada sem destino verificável",
        detail: "A mensagem manda abrir ou clicar, mas não apresenta um endereço que permita conferir o domínio real.",
        weight: 20,
        category: "link",
      });
    }
  }

  for (const rawUrl of extractUrls(deobfuscated).slice(0, 3)) {
    evidence.push(...urlEvidence(rawUrl));
  }

  for (const scenario of scenarios) {
    evidence.push({
      label: `Roteiro compatível com ${scenario.type.toLocaleLowerCase("pt-BR")}`,
      detail: scenario.detail,
      weight: scenario.weight,
      category: scenario.category,
    });
  }

  const classifierMargin = patternMatch.scamSimilarity - patternMatch.legitimateSimilarity;
  if (!protectiveContent && patternMatch.scamSimilarity >= 0.2 && classifierMargin >= 0.035 && !scenarios.some((scenario) => scenario.type === patternMatch.type)) {
    const patternWeight = Math.min(24, Math.max(10, Math.round(8 + patternMatch.scamSimilarity * 42)));
    evidence.push({
      label: `Padrão semelhante a ${patternMatch.type.toLocaleLowerCase("pt-BR")}`,
      detail: "A combinação das palavras e intenções se aproxima de exemplos conhecidos desse tipo de fraude.",
      weight: patternWeight,
      category: patternMatch.type === "Phishing" || patternMatch.type === "Falsa entrega" ? "link" : "linguagem",
    });
  }

  if (protectiveContent) {
    evidence.push({
      label: "Conteúdo de orientação preventiva",
      detail: "A mensagem alerta para não enviar dinheiro, clicar ou compartilhar dados, em vez de solicitar essas ações.",
      weight: 0,
      category: "linguagem",
    });
  }

  const repeatedPunctuation = /[!?]{3,}/.test(cleaned);
  if (repeatedPunctuation && !protectiveContent) {
    evidence.push({
      label: "Pontuação insistente",
      detail: "O excesso de exclamações ou interrogações pode reforçar pressão emocional.",
      weight: 6,
      category: "linguagem",
    });
  }

  const initialCategories = new Set(evidence.filter((item) => item.weight > 0).map((item) => item.category));
  if (initialCategories.has("urgencia") && initialCategories.has("dinheiro")) {
    evidence.push({
      label: "Urgência combinada com pagamento",
      detail: "A combinação reduz o tempo para conferir o destinatário e é especialmente comum em golpes.",
      weight: 14,
      category: "urgencia",
    });
  }
  if (initialCategories.has("identidade") && initialCategories.has("dinheiro")) {
    evidence.push({
      label: "Identidade usada para pedir dinheiro",
      detail: "O pedido financeiro depende de acreditar rapidamente que o contato é uma pessoa ou empresa conhecida.",
      weight: 15,
      category: "identidade",
    });
  }
  if (initialCategories.has("urgencia") && initialCategories.has("identidade")) {
    evidence.push({
      label: "Identidade combinada com pressão emocional",
      detail: "A mensagem usa uma pessoa ou instituição conhecida e pressiona para impedir uma confirmação cuidadosa.",
      weight: 13,
      category: "identidade",
    });
  }
  if (initialCategories.has("dinheiro") && initialCategories.has("linguagem")) {
    evidence.push({
      label: "Vantagem combinada com cobrança",
      detail: "Prometer prêmio ou ganho e depois cobrar dinheiro é um roteiro típico de fraude.",
      weight: 24,
      category: "dinheiro",
    });
  }
  if (initialCategories.has("dados") && initialCategories.has("link")) {
    evidence.push({
      label: "Link associado a pedido de dados",
      detail: "Páginas falsas costumam ser usadas para capturar senhas, códigos e informações pessoais.",
      weight: 18,
      category: "link",
    });
  }
  if (initialCategories.has("urgencia") && initialCategories.has("dados")) {
    evidence.push({
      label: "Pressão combinada com pedido de dados",
      detail: "A urgência tenta reduzir o tempo disponível para perceber que senhas, códigos ou documentos estão sendo solicitados.",
      weight: 15,
      category: "dados",
    });
  }
  if (initialCategories.has("dinheiro") && initialCategories.has("link")) {
    evidence.push({
      label: "Cobrança associada a link",
      detail: "O pagamento é direcionado por um endereço recebido na própria mensagem, sem confirmação independente do destinatário.",
      weight: 13,
      category: "link",
    });
  }
  if (initialCategories.has("arquivo") && (initialCategories.has("urgencia") || initialCategories.has("dinheiro"))) {
    evidence.push({
      label: "Arquivo usado para pressionar uma decisão",
      detail: "Imagem, áudio, vídeo ou comprovante não deve ser tratado como prova suficiente de identidade ou pagamento.",
      weight: 10,
      category: "arquivo",
    });
  }

  const uniqueEvidence = evidence.filter(
    (item, index, list) => list.findIndex((other) => other.label === item.label) === index,
  );
  const weightedEvidence = uniqueEvidence.filter((item) => item.weight > 0);
  const distinctCategories = new Set(weightedEvidence.map((item) => item.category));
  const combinationBonus = Math.max(0, distinctCategories.size - 1) * 5;
  const legitimateMargin = patternMatch.legitimateSimilarity - patternMatch.scamSimilarity;
  const safetyCredit = protectiveContent
    ? 60
    : scenarios.length === 0 && legitimateMargin >= 0.055
      ? Math.min(28, Math.round(legitimateMargin * 110))
      : 0;
  let score = clampScore(uniqueEvidence.reduce((sum, item) => sum + Math.max(0, item.weight), 0) + combinationBonus - safetyCredit);
  if (protectiveContent) score = Math.min(score, 18);
  if ((scenarios[0]?.weight ?? 0) >= 36 && !protectiveContent) score = Math.max(score, 62);
  const level = riskFromScore(score);
  let confidence = clampScore(
    (cleaned.length >= 120 ? 54 : cleaned.length >= 40 ? 45 : 31)
      + Math.min(24, weightedEvidence.length * 4)
      + Math.min(12, distinctCategories.size * 3)
      + Math.min(14, Math.abs(classifierMargin) * 55)
      + (scenarios.length ? 8 : 0),
  );
  if (protectiveContent) confidence = Math.max(confidence, 78);
  if (cleaned.length < 12 && extraEvidence.length === 0) confidence = Math.min(confidence, 48);
  if (level === "baixo" && weightedEvidence.length === 0 && !protectiveContent) confidence = Math.min(confidence, 72);
  confidence = Math.min(confidence, 96);
  const fraudType = protectiveContent
    ? undefined
    : scenarios[0]?.type ?? (patternMatch.scamSimilarity >= 0.22 && classifierMargin >= 0.05 ? patternMatch.type : undefined);
  const needsContext = cleaned.length < 36 && weightedEvidence.length < 3;
  const title = needsContext && level === "baixo" ? "Faltam informações para concluir" : titleForRisk(level);
  const summary = needsContext && level === "baixo"
    ? "O conteúdo é curto e não oferece contexto suficiente para uma classificação segura. Confirme quem enviou, qual ação foi pedida e por qual canal."
    : level === "alto"
      ? `O conteúdo combina sinais fortes${fraudType ? ` de ${fraudType.toLocaleLowerCase("pt-BR")}` : " de fraude"}. Não realize pagamentos nem compartilhe dados antes de confirmar a origem.`
      : level === "atencao"
        ? `A análise encontrou elementos que merecem verificação${fraudType ? ` e se aproximam de ${fraudType.toLocaleLowerCase("pt-BR")}` : ""}.`
        : protectiveContent
          ? "O texto parece apresentar orientações de segurança, e não um pedido para executar uma ação arriscada."
          : "Não foram encontrados sinais fortes, mas um conteúdo bem produzido ainda pode ser falso.";

  return {
    score,
    level,
    title,
    summary,
    evidence: uniqueEvidence.sort((a, b) => b.weight - a.weight).slice(0, 10),
    recommendations: recommendationsFor(uniqueEvidence),
    confidence,
    analyzedAt: new Date().toISOString(),
    fraudType,
    modelVersion: "EscudoIA Híbrido 3.0",
    analysisScope: [
      "Linguagem e intenção da mensagem",
      "Combinação de pedidos, pressão, identidade e dinheiro",
      "Links e endereços presentes no texto",
      "Semelhança com roteiros conhecidos de fraude",
    ],
    limitations: [
      "A análise não confirma a identidade real do remetente.",
      "Mensagens curtas ou sem contexto podem produzir um resultado inconclusivo.",
    ],
    needsContext,
  };
}
