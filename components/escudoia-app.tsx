"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Bot,
  BookOpen,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Filter,
  Gift,
  Home,
  Image as ImageIcon,
  Link2,
  Loader2,
  LogOut,
  LockKeyhole,
  Mail,
  MessageCircle,
  MessageSquareText,
  Mic2,
  Moon,
  Monitor,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  ScanLine,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Table2,
  Trash2,
  Upload,
  UserRound,
  UserRoundSearch,
  Video,
  X,
} from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { inspectAiTextLocally, inspectMetadataSignatures } from "@/lib/content-authenticity";
import { analyzeText, urlEvidence, verdictForRisk, type AnalysisResult, type Evidence, type RiskLevel } from "@/lib/risk-engine";
import { createClient } from "@/lib/supabase/client";

export type EscudoIAUser = {
  id: string;
  email: string;
  displayName: string;
  emailConfirmed: boolean;
};

type MainView = "inicio" | "analisar" | "prevencao" | "perfil";
type View = MainView | "chat";
type ThemeMode = "light" | "dark" | "auto";
type AnalysisMode = "golpes" | "ia";
type AnalysisKind = "imagem" | "video" | "link" | "texto" | "audio";
type AssessmentAnswer = 0 | 1 | 2;
type InstallPlatform = "android" | "ios";
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type AssessmentQuestion = { id: string; question: string; hint: string };
type MediaSignalKey = "unexpected" | "money" | "urgency" | "secret" | "unknownSource" | "mismatch" | "qrCode" | "recipientMismatch" | "impersonation" | "documents";
type SourceInfo = {
  requestedUrl: string;
  finalUrl: string;
  hostname: string;
  title: string;
  description: string;
  status: number;
  redirects: number;
  truncated: boolean;
  charactersRead: number;
};
type HistoryEntry = {
  id: string;
  kind: AnalysisKind;
  mode?: AnalysisMode;
  label: string;
  result: AnalysisResult;
  source?: SourceInfo | null;
};
type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  content: string;
};

const HISTORY_KEY = "escudoia-history-v3";
const THEME_KEY = "escudoia-theme-video-v1";
const SCORE_KEY = "escudoia-security-score-v1";
const ASSESSMENT_KEY = "escudoia-security-assessment-v2";
const CHAT_KEY = "escudoia-chat-v1";
const STORAGE_MIGRATION_KEY = "escudoia-user-storage-migrated-v1";
const DEFAULT_SCORE = 63;

let activeStorageScope = "guest";

function setActiveStorageScope(userId: string) {
  activeStorageScope = userId.replace(/[^a-zA-Z0-9-]/g, "");
}

function scopedStorageKey(baseKey: string) {
  return `${baseKey}:${activeStorageScope}`;
}

function migrateLegacyStorage() {
  if (typeof window === "undefined" || localStorage.getItem(STORAGE_MIGRATION_KEY)) return;
  [HISTORY_KEY, SCORE_KEY, ASSESSMENT_KEY, CHAT_KEY].forEach((baseKey) => {
    const legacyValue = localStorage.getItem(baseKey);
    const nextKey = scopedStorageKey(baseKey);
    if (legacyValue !== null && localStorage.getItem(nextKey) === null) {
      localStorage.setItem(nextKey, legacyValue);
    }
  });
  localStorage.setItem(STORAGE_MIGRATION_KEY, "1");
}

function accountInitials(name: string, email: string) {
  const source = name.trim() || email.split("@")[0] || "EI";
  const parts = source.split(/\s+/).filter(Boolean);
  const initials = parts.length > 1
    ? `${parts[0][0]}${parts.at(-1)?.[0] ?? ""}`
    : source.slice(0, 2);
  return initials.toLocaleUpperCase("pt-BR");
}

function maskedEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(3, local.length));
  return `${visible}${"•".repeat(Math.max(3, Math.min(6, local.length - visible.length)))}@${domain}`;
}

const assessmentQuestions: AssessmentQuestion[] = [
  { id: "confirm-money", question: "Quando alguém pede dinheiro, você confirma por outro número ou pessoalmente?", hint: "Não confie somente no contato que fez o pedido." },
  { id: "two-factor", question: "Você usa confirmação em duas etapas nas contas importantes?", hint: "Ela dificulta o acesso mesmo quando uma senha vaza." },
  { id: "passwords", question: "Você usa senhas fortes e diferentes para cada serviço?", hint: "Reutilizar senha permite que um único vazamento afete várias contas." },
  { id: "official-bank", question: "Você acessa o banco somente pelo aplicativo ou site oficial?", hint: "Evite entrar no banco por links recebidos em mensagens." },
  { id: "codes", question: "Você evita compartilhar senhas, tokens e códigos de confirmação?", hint: "Nem bancos nem plataformas pedem esses códigos por conversa." },
  { id: "links", question: "Você verifica o endereço e o remetente antes de abrir um link?", hint: "Leia o domínio real e desconfie de endereços encurtados." },
  { id: "deepfake", question: "Você sabe como confirmar uma voz ou videochamada suspeita?", hint: "Faça uma pergunta pessoal ou use uma palavra-código da família." },
  { id: "updates", question: "Você mantém o celular e os aplicativos atualizados?", hint: "Atualizações corrigem falhas de segurança conhecidas." },
  { id: "alerts", question: "Você mantém alertas bancários e de acesso ativados?", hint: "Avisos rápidos ajudam a interromper uma fraude cedo." },
  { id: "pressure", question: "Você costuma parar e conferir antes de agir sob pressão?", hint: "Urgência é uma das técnicas mais usadas em golpes." },
];

const assessmentChoices: Array<{ value: AssessmentAnswer; label: string; description: string }> = [
  { value: 2, label: "Sempre", description: "Faço isso de forma consistente" },
  { value: 1, label: "Às vezes", description: "Ainda posso melhorar" },
  { value: 0, label: "Ainda não", description: "Quero aprender e ativar" },
];

const mediaSignalOptions: Array<{ key: MediaSignalKey; label: string; detail: string; weight: number; category: Evidence["category"] }> = [
  { key: "unexpected", label: "Contato inesperado", detail: "O arquivo chegou de um contato novo ou em uma situação fora do comum.", weight: 10, category: "identidade" },
  { key: "money", label: "Pede dinheiro", detail: "O conteúdo está ligado a Pix, transferência, boleto ou outro pagamento.", weight: 18, category: "dinheiro" },
  { key: "urgency", label: "Cria urgência", detail: "Há pressão para agir sem tempo de confirmar a história.", weight: 16, category: "urgencia" },
  { key: "secret", label: "Pede senha ou código", detail: "Há solicitação de senha, token, código ou dado bancário.", weight: 24, category: "dados" },
  { key: "unknownSource", label: "Fonte desconhecida", detail: "Não foi possível localizar a publicação ou gravação original.", weight: 10, category: "arquivo" },
  { key: "mismatch", label: "Voz, rosto ou movimento estranho", detail: "Foram percebidas inconsistências que podem indicar edição ou geração artificial.", weight: 18, category: "arquivo" },
  { key: "qrCode", label: "Tem QR Code ou código de pagamento", detail: "QR Codes, códigos de barras e Pix copia e cola podem ocultar um destinatário diferente.", weight: 13, category: "dinheiro" },
  { key: "recipientMismatch", label: "Destinatário não confere", detail: "O nome, CPF, CNPJ ou banco do recebedor é diferente do esperado.", weight: 24, category: "dinheiro" },
  { key: "impersonation", label: "Diz ser familiar, banco ou autoridade", detail: "A identidade apresentada precisa ser confirmada em outro canal conhecido.", weight: 18, category: "identidade" },
  { key: "documents", label: "Pede documentos ou dados pessoais", detail: "Há solicitação de CPF, documento, selfie, endereço ou outras informações sensíveis.", weight: 20, category: "dados" },
];

const emptyMediaSignals: Record<MediaSignalKey, boolean> = {
  unexpected: false,
  money: false,
  urgency: false,
  secret: false,
  unknownSource: false,
  mismatch: false,
  qrCode: false,
  recipientMismatch: false,
  impersonation: false,
  documents: false,
};

const initialChat: ChatMessage[] = [
  {
    id: "welcome",
    role: "assistant",
    content:
      "Olá! Sou o assistente do EscudoIA. Pergunte sobre golpes, conteúdos suspeitos ou como se proteger no mundo digital.",
  },
];

const mainNavigation: Array<{ value: MainView; label: string; icon: typeof Home }> = [
  { value: "inicio", label: "Início", icon: Home },
  { value: "analisar", label: "Análise", icon: ScanLine },
  { value: "prevencao", label: "Prevenção", icon: BookOpen },
  { value: "perfil", label: "Perfil", icon: UserRound },
];

const analysisKinds: Array<{ value: AnalysisKind; label: string }> = [
  { value: "texto", label: "Texto" },
  { value: "link", label: "Link" },
  { value: "imagem", label: "Imagem" },
  { value: "video", label: "Vídeo" },
  { value: "audio", label: "Áudio" },
];

const aiAnalysisKinds = analysisKinds.filter((item) => item.value !== "link");

const kindInfo: Record<AnalysisKind, { title: string; subtitle: string; accept?: string; icon: typeof ImageIcon }> = {
  imagem: {
    title: "Escolher imagem",
    subtitle: "Captura de tela, anúncio, documento ou perfil",
    accept: "image/*",
    icon: ImageIcon,
  },
  video: {
    title: "Escolher vídeo",
    subtitle: "Vídeo recebido, anúncio ou possível deepfake",
    accept: "video/*",
    icon: Video,
  },
  link: {
    title: "Cole o link ou domínio",
    subtitle: "O EscudoIA tentará abrir a página pública e também verificará o endereço",
    icon: Link2,
  },
  texto: {
    title: "Cole a mensagem",
    subtitle: "WhatsApp, e-mail, anúncio ou conversa suspeita",
    icon: FileText,
  },
  audio: {
    title: "Escolher áudio",
    subtitle: "Mensagem de voz ou possível voz clonada",
    accept: "audio/*",
    icon: Mic2,
  },
};

const aiKindInfo: Partial<Record<AnalysisKind, { title: string; subtitle: string; accept?: string; icon: typeof ImageIcon }>> = {
  imagem: { title: "Escolher imagem", subtitle: "Fotografia, arte ou captura possivelmente criada ou alterada por IA", accept: "image/*", icon: ImageIcon },
  video: { title: "Escolher vídeo", subtitle: "Vídeo ou possível deepfake", accept: "video/*", icon: Video },
  texto: { title: "Cole o texto", subtitle: "Mensagem ou publicação com possíveis sinais de automação", icon: FileText },
  audio: { title: "Escolher áudio", subtitle: "Mensagem de voz ou possível voz clonada", accept: "audio/*", icon: Mic2 },
};

const quickOptions: Array<{ label: string; icon: typeof MessageSquareText; kind: AnalysisKind }> = [
  { label: "Mensagem ou WhatsApp", icon: MessageSquareText, kind: "texto" },
  { label: "Link ou site", icon: Link2, kind: "link" },
  { label: "E-mail", icon: Mail, kind: "texto" },
  { label: "Pix, boleto ou comprovante", icon: ReceiptText, kind: "imagem" },
  { label: "Promoção ou prêmio", icon: Gift, kind: "texto" },
  { label: "Perfil social", icon: UserRoundSearch, kind: "imagem" },
  { label: "Áudio ou voz", icon: Mic2, kind: "audio" },
  { label: "Vídeo ou deepfake", icon: Video, kind: "video" },
  { label: "Emprego ou investimento", icon: BriefcaseBusiness, kind: "texto" },
];

const riskVisual: Record<RiskLevel, { label: string; badge: string; panel: string; icon: typeof CheckCircle2; bar: string }> = {
  baixo: {
    label: "Baixo",
    badge: "risk-low",
    panel: "border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/25",
    icon: CheckCircle2,
    bar: "bg-emerald-400",
  },
  atencao: {
    label: "Atenção",
    badge: "risk-watch",
    panel: "border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/25",
    icon: AlertTriangle,
    bar: "bg-amber-400",
  },
  alto: {
    label: "Alto",
    badge: "risk-high",
    panel: "border-rose-200 bg-rose-50/80 dark:border-rose-900 dark:bg-rose-950/25",
    icon: AlertTriangle,
    bar: "bg-rose-500",
  },
};

const preventionScenarios = {
  familiar: {
    label: "Familiar ou conhecido no WhatsApp",
    alerts: ["Número novo pedindo dinheiro", "Urgência e recusa em conversar", "Pedido para manter segredo"],
    actions: ["Ligue para o número antigo", "Faça uma pergunta pessoal inesperada", "Não transfira antes de confirmar"],
    after: ["Avise o banco imediatamente", "Guarde as mensagens e o comprovante", "Avise contatos em comum sobre o número clonado"],
  },
  investimento: {
    label: "Falso investimento ou criptomoeda",
    alerts: ["Lucro alto ou garantido", "Pressão para depositar mais", "Plataforma sem registro verificável"],
    actions: ["Não envie novos valores", "Confira a empresa nos órgãos oficiais", "Não instale aplicativos indicados pelo contato"],
    after: ["Avise o banco ou a corretora", "Registre links, carteiras e comprovantes", "Faça um boletim de ocorrência"],
  },
  promocao: {
    label: "Promoção ou prêmio",
    alerts: ["Prêmio que você não lembra de disputar", "Taxa para liberar o benefício", "Link diferente do site oficial"],
    actions: ["Abra o site oficial sem usar o link", "Não informe códigos ou cartão", "Confirme a campanha com a empresa"],
    after: ["Conteste cobranças no banco", "Troque as senhas informadas", "Denuncie o anúncio ou perfil"],
  },
  emprego: {
    label: "Falso emprego ou vaga",
    alerts: ["Cobrança para participar da seleção", "Salário muito alto sem entrevista", "Pedido antecipado de documentos completos"],
    actions: ["Confirme a vaga no site da empresa", "Verifique o domínio do e-mail", "Não pague por curso ou material obrigatório"],
    after: ["Avise o banco se houve pagamento", "Proteja seus documentos e contas", "Denuncie o falso recrutador"],
  },
  banco: {
    label: "Falso funcionário do banco",
    alerts: ["Pedido de senha, token ou código", "Orientação para instalar aplicativo", "Transferência para uma ‘conta segura’"],
    actions: ["Encerre a conversa", "Ligue para o número do cartão", "Abra somente o aplicativo oficial"],
    after: ["Bloqueie cartões e acessos", "Conteste movimentações", "Troque as senhas em aparelho seguro"],
  },
  amor: {
    label: "Golpe do amor (namoro online)",
    alerts: ["Evita chamadas de vídeo", "Cria emergência financeira", "Pede segredo sobre a relação"],
    actions: ["Não envie dinheiro ou documentos", "Converse com alguém de confiança", "Faça busca reversa das fotos"],
    after: ["Interrompa o contato", "Avise o banco", "Guarde provas e registre ocorrência"],
  },
  compra: {
    label: "Compra online ou delivery",
    alerts: ["Preço muito abaixo do mercado", "Pagamento somente fora da plataforma", "Entregador pede nova cobrança na maquininha"],
    actions: ["Pague dentro da plataforma", "Confira o valor na tela", "Pesquise reputação e endereço"],
    after: ["Conteste a compra", "Avise a plataforma", "Guarde anúncio, conversa e comprovante"],
  },
  suporte: {
    label: "Falso suporte técnico",
    alerts: ["Contato inesperado sobre problema urgente", "Pedido de acesso remoto", "Solicitação de código ou pagamento"],
    actions: ["Não instale programas", "Encerre a chamada", "Procure o suporte no site oficial"],
    after: ["Desinstale o acesso remoto", "Troque senhas em outro aparelho", "Avise banco e contatos"],
  },
  aluguel: {
    label: "Falso aluguel de imóvel",
    alerts: ["Preço muito abaixo da região", "Proprietário não aceita visita", "Sinal exigido com urgência"],
    actions: ["Visite o imóvel", "Confirme a identidade do proprietário", "Leia o contrato antes de pagar"],
    after: ["Avise o banco", "Guarde anúncio e contrato", "Registre ocorrência"],
  },
  qrcode: {
    label: "Clonagem de cartão ou QR Code",
    alerts: ["QR Code colado sobre outro", "Valor diferente na confirmação", "Pedido de foto do cartão"],
    actions: ["Confira destinatário e valor", "Use apenas o aplicativo oficial", "Cubra a senha e não entregue o cartão"],
    after: ["Bloqueie o cartão", "Conteste as operações", "Altere senhas e ative alertas"],
  },
  boleto: {
    label: "Boleto ou cobrança falsa",
    alerts: ["Boleto recebido fora do canal oficial", "Beneficiário ou valor diferente", "Pressão para pagar imediatamente"],
    actions: ["Emita a segunda via no site ou aplicativo oficial", "Confira nome, CPF/CNPJ e banco antes de pagar", "Não use boletos enviados por números desconhecidos"],
    after: ["Avise o banco e conteste o pagamento", "Guarde boleto, conversa e comprovante", "Registre ocorrência se houve fraude"],
  },
  phishing: {
    label: "Link falso ou phishing",
    alerts: ["Domínio parecido com o oficial", "Pedido de senha, código ou atualização urgente", "Página com erros ou redirecionamentos"],
    actions: ["Digite o endereço oficial manualmente", "Não informe dados por links recebidos", "Confirme a oferta no canal oficial"],
    after: ["Troque a senha em aparelho seguro", "Ative duas etapas e revise acessos", "Avise a empresa imitada"],
  },
  falsoAdvogado: {
    label: "Falso advogado ou processo",
    alerts: ["Uso de nome ou número de processo real", "Cobrança para liberar alvará ou precatório", "Urgência e pedido de sigilo"],
    actions: ["Confirme o advogado no cadastro da OAB", "Consulte o processo diretamente no tribunal", "Não pague para liberar valores judiciais"],
    after: ["Avise o banco", "Guarde prints, telefones e comprovantes", "Comunique a OAB ou o tribunal"],
  },
  falsoInss: {
    label: "Falso INSS ou benefício",
    alerts: ["Pedido de taxa para liberar benefício", "Promessa de revisão ou pagamento imediato", "Solicitação de senha ou documento por WhatsApp"],
    actions: ["Use somente o Meu INSS e canais oficiais", "Confirme o profissional e o protocolo", "Não envie senha ou código de acesso"],
    after: ["Troque senhas e bloqueie acessos", "Avise o banco se houve pagamento", "Registre a ocorrência"],
  },
  falsoImposto: {
    label: "Falsa restituição ou imposto",
    alerts: ["Mensagem sobre restituição inesperada", "Link para ‘regularizar’ CPF", "Pedido de Pix, cartão ou código"],
    actions: ["Consulte diretamente o portal oficial", "Não clique no link recebido", "Confira o domínio antes de informar qualquer dado"],
    after: ["Troque senhas informadas", "Avise o banco pelos canais oficiais", "Guarde a mensagem original"],
  },
  falsoComprovante: {
    label: "Comprovante falso ou Pix agendado",
    alerts: ["Comprovante enviado antes do dinheiro cair", "Pagamento aparece como agendado", "Pressão para entregar produto ou devolver valor"],
    actions: ["Confira o saldo no aplicativo do banco", "Aguarde a compensação efetiva", "Não devolva dinheiro para outra conta"],
    after: ["Não entregue o produto", "Avise o banco e a plataforma", "Guarde o comprovante e a conversa"],
  },
  whatsapp: {
    label: "WhatsApp clonado",
    alerts: ["Código de verificação não solicitado", "Sessão aberta em aparelho desconhecido", "Contatos recebem pedidos em seu nome"],
    actions: ["Não compartilhe o código recebido", "Encerre sessões desconhecidas", "Ative a confirmação em duas etapas"],
    after: ["Avise seus contatos por outro canal", "Recupere a conta pelo número oficial", "Registre ocorrência se houve prejuízo"],
  },
  consorcio: {
    label: "Consórcio ou crédito falso",
    alerts: ["Contemplação garantida", "Taxa antecipada para liberar crédito", "Empresa ou contrato sem registro verificável"],
    actions: ["Consulte a instituição no Banco Central", "Leia o contrato completo", "Não faça pagamento antecipado por pressão"],
    after: ["Conteste o pagamento", "Guarde contrato e anúncio", "Registre ocorrência"],
  },
  doacao: {
    label: "Doação ou vaquinha falsa",
    alerts: ["História urgente sem fonte verificável", "Pix em nome de pessoa diferente", "Imagens copiadas ou pedido de compartilhamento em massa"],
    actions: ["Confirme a campanha em fonte independente", "Confira o beneficiário do Pix", "Doe apenas por plataforma confiável"],
    after: ["Avise o banco", "Denuncie a campanha", "Guarde o link e o comprovante"],
  },
  entrega: {
    label: "Falsa entrega ou taxa alfandegária",
    alerts: ["Taxa inesperada para liberar encomenda", "Link imitando transportadora", "Pedido de dados ou pagamento fora do site oficial"],
    actions: ["Consulte o rastreio no site oficial", "Não instale aplicativos enviados por mensagem", "Confira o domínio antes de pagar"],
    after: ["Troque senhas se informou dados", "Conteste pagamentos", "Denuncie o número ou anúncio"],
  },
};

type ScenarioKey = keyof typeof preventionScenarios;

const scamOccurrence: Record<ScenarioKey, { label: string; tone: "very-high" | "high" | "moderate" }> = {
  familiar: { label: "Muito alta", tone: "very-high" },
  investimento: { label: "Alta", tone: "high" },
  promocao: { label: "Muito alta", tone: "very-high" },
  emprego: { label: "Alta", tone: "high" },
  banco: { label: "Muito alta", tone: "very-high" },
  amor: { label: "Moderada", tone: "moderate" },
  compra: { label: "Muito alta", tone: "very-high" },
  suporte: { label: "Alta", tone: "high" },
  aluguel: { label: "Moderada", tone: "moderate" },
  qrcode: { label: "Alta", tone: "high" },
  boleto: { label: "Muito alta", tone: "very-high" },
  phishing: { label: "Muito alta", tone: "very-high" },
  falsoAdvogado: { label: "Muito alta", tone: "very-high" },
  falsoInss: { label: "Alta", tone: "high" },
  falsoImposto: { label: "Alta", tone: "high" },
  falsoComprovante: { label: "Alta", tone: "high" },
  whatsapp: { label: "Muito alta", tone: "very-high" },
  consorcio: { label: "Moderada", tone: "moderate" },
  doacao: { label: "Moderada", tone: "moderate" },
  entrega: { label: "Muito alta", tone: "very-high" },
};

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function readHistory() {
  if (typeof window === "undefined") return [] as HistoryEntry[];
  try {
    const value = JSON.parse(localStorage.getItem(scopedStorageKey(HISTORY_KEY)) ?? "[]") as HistoryEntry[];
    return Array.isArray(value) ? value.slice(0, 30) : [];
  } catch {
    return [];
  }
}

function saveHistory(entry: HistoryEntry) {
  const items = [entry, ...readHistory()].slice(0, 30);
  localStorage.setItem(scopedStorageKey(HISTORY_KEY), JSON.stringify(items));
  window.dispatchEvent(new Event("escudoia-history"));
}

function formatHistoryDate(value: string) {
  try {
    return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
  } catch {
    return value;
  }
}

function readSecurityScore() {
  if (typeof window === "undefined") return DEFAULT_SCORE;
  const stored = Number(localStorage.getItem(scopedStorageKey(SCORE_KEY)));
  return Number.isFinite(stored) && stored >= 0 && stored <= 100 ? stored : DEFAULT_SCORE;
}

function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "duração não informada";
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.round(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remaining}`;
}

type BrowserDetection = { rawValue?: string };
type BrowserDetector = { detect: (source: ImageBitmap) => Promise<BrowserDetection[]> };
type BrowserDetectorConstructor = new (options?: { formats?: string[] }) => BrowserDetector;

type MediaInspection = {
  evidence: Evidence[];
  aiSignalScore: number;
  generatorMarker: string | null;
  methods: string[];
};

async function embeddedMetadataText(file: File) {
  const headSize = Math.min(file.size, 4 * 1024 * 1024);
  const tailSize = file.size > headSize ? Math.min(file.size - headSize, 1024 * 1024) : 0;
  const chunks = await Promise.all([
    file.slice(0, headSize).arrayBuffer(),
    tailSize ? file.slice(file.size - tailSize).arrayBuffer() : Promise.resolve(new ArrayBuffer(0)),
  ]);
  const decoder = new TextDecoder("utf-8", { fatal: false });
  return `${decoder.decode(chunks[0])}\n${decoder.decode(chunks[1])}`.toLocaleLowerCase("pt-BR");
}

async function inspectEmbeddedMetadata(file: File) {
  const evidence: Evidence[] = [];
  let aiSignalScore = 0;
  let generatorMarker: string | null = null;
  let hasCameraMetadata = false;
  try {
    const metadata = await embeddedMetadataText(file);
    const signatures = inspectMetadataSignatures(metadata);
    hasCameraMetadata = signatures.hasCameraMetadata;
    if (signatures.generatorMarker) {
      generatorMarker = signatures.generatorMarker;
      aiSignalScore += 54;
      evidence.push({
        label: "Indício técnico: assinatura de gerador",
        detail: `Os metadados internos mencionam ${signatures.generatorMarker}. É um indício relevante de criação ou processamento por ferramenta de IA.`,
        weight: 42,
        category: "arquivo",
      });
    }
    if (signatures.editorMarker) {
      aiSignalScore += 4;
      evidence.push({
        label: "Ferramenta de edição identificada",
        detail: `O arquivo contém referência a ${signatures.editorMarker}. Isso indica edição, mas não comprova uso de inteligência artificial.`,
        weight: 5,
        category: "arquivo",
      });
    }
    if (signatures.hasC2paReference) {
      evidence.push({
        label: "Registro de procedência encontrado",
        detail: "O arquivo contém referência a C2PA ou Content Credentials. Isso ajuda na investigação, mas a validade ainda depende de verificar a assinatura original.",
        weight: 0,
        category: "arquivo",
      });
    }
    if (signatures.hasSynthIdReference) {
      aiSignalScore += 28;
      evidence.push({
        label: "Referência a marca d’água SynthID",
        detail: "O arquivo contém uma referência interna ao SynthID. É um indício de procedência, mas a confirmação exige um verificador compatível.",
        weight: 20,
        category: "arquivo",
      });
    }
    if (hasCameraMetadata) {
      evidence.push({
        label: "Metadados de captura presentes",
        detail: "Foram encontrados sinais de câmera ou aparelho nos metadados. Eles ajudam a rastrear a origem, mas também podem ser removidos ou copiados.",
        weight: 0,
        category: "arquivo",
      });
    }
  } catch {
    // A inspeção binária é complementar; formatos protegidos ou muito comprimidos podem ocultar os campos.
  }
  return { evidence, aiSignalScore, generatorMarker, hasCameraMetadata };
}

function inspectImagePixels(bitmap: ImageBitmap, hasCameraMetadata: boolean) {
  const evidence: Evidence[] = [];
  let aiSignalScore = 0;
  const maxSide = 144;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return { evidence, aiSignalScore };
  context.drawImage(bitmap, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  let sum = 0;
  let sumSquares = 0;
  let edgeSum = 0;
  let edgeCount = 0;
  let saturated = 0;
  const luma = new Float32Array(width * height);
  for (let index = 0, pixel = 0; index < pixels.length; index += 4, pixel += 1) {
    const red = pixels[index];
    const green = pixels[index + 1];
    const blue = pixels[index + 2];
    const value = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    luma[pixel] = value;
    sum += value;
    sumSquares += value * value;
    if (Math.max(red, green, blue) - Math.min(red, green, blue) > 180) saturated += 1;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    if (x > 0) { edgeSum += Math.abs(value - luma[pixel - 1]); edgeCount += 1; }
    if (y > 0) { edgeSum += Math.abs(value - luma[pixel - width]); edgeCount += 1; }
  }
  const count = Math.max(1, luma.length);
  const mean = sum / count;
  const variance = Math.max(0, sumSquares / count - mean * mean);
  const edgeEnergy = edgeCount ? edgeSum / edgeCount : 0;
  evidence.push({
    label: "Pixels inspecionados localmente",
    detail: `Foram comparadas luminosidade, cores e bordas em uma amostra de ${width} × ${height} pixels, sem enviar a imagem para outro serviço.`,
    weight: 0,
    category: "arquivo",
  });
  if (!hasCameraMetadata && bitmap.width === bitmap.height && [512, 768, 1024, 1536, 2048].includes(bitmap.width)) {
    aiSignalScore += 5;
    evidence.push({
      label: "Indício técnico fraco: formato padronizado",
      detail: "A imagem é quadrada e usa uma dimensão comum em exportações e geradores. Esse formato também é usado por fotos e designs legítimos.",
      weight: 4,
      category: "arquivo",
    });
  }
  if (variance < 140 && edgeEnergy < 4 && saturated / count < 0.01) {
    evidence.push({
      label: "Imagem visualmente muito uniforme",
      detail: "A amostra tem pouca variação de luz e bordas. Isso pode ocorrer em fundos simples, documentos, desenhos ou conteúdo processado.",
      weight: 2,
      category: "arquivo",
    });
  }
  return { evidence, aiSignalScore };
}

async function inspectAudioSignal(file: File) {
  const evidence: Evidence[] = [];
  let aiSignalScore = 0;
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return { evidence, aiSignalScore };
  const context = new AudioContextClass();
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const samples = buffer.getChannelData(0);
    const step = Math.max(1, Math.floor(samples.length / 220_000));
    const segmentCount = 48;
    const energies = Array.from({ length: segmentCount }, () => ({ sum: 0, count: 0 }));
    let peak = 0;
    let silence = 0;
    let clipping = 0;
    let inspected = 0;
    for (let index = 0; index < samples.length; index += step) {
      const value = Math.abs(samples[index]);
      peak = Math.max(peak, value);
      if (value < 0.003) silence += 1;
      if (value > 0.995) clipping += 1;
      const segment = Math.min(segmentCount - 1, Math.floor(index / samples.length * segmentCount));
      energies[segment].sum += value * value;
      energies[segment].count += 1;
      inspected += 1;
    }
    const rmsValues = energies.filter((item) => item.count > 0).map((item) => Math.sqrt(item.sum / item.count));
    const voiced = rmsValues.filter((value) => value > 0.01);
    const meanRms = voiced.length ? voiced.reduce((total, value) => total + value, 0) / voiced.length : 0;
    const rmsVariance = voiced.length ? voiced.reduce((total, value) => total + (value - meanRms) ** 2, 0) / voiced.length : 0;
    const variation = meanRms ? Math.sqrt(rmsVariance) / meanRms : 0;
    evidence.push({
      label: "Forma de onda inspecionada localmente",
      detail: `${formatDuration(buffer.duration)} · ${buffer.sampleRate} Hz · ${buffer.numberOfChannels} canal(is). Foram avaliados silêncio, picos e variação de volume no aparelho.`,
      weight: 0,
      category: "arquivo",
    });
    if (voiced.length >= 12 && variation < 0.13 && buffer.duration > 5) {
      aiSignalScore += 8;
      evidence.push({
        label: "Indício técnico fraco: dinâmica muito regular",
        detail: "O volume varia pouco entre os trechos com som. Voz sintetizada pode apresentar esse padrão, mas compressão e gravações normais também podem produzi-lo.",
        weight: 7,
        category: "arquivo",
      });
    }
    if (inspected && clipping / inspected > 0.012 && peak > 0.99) {
      aiSignalScore += 3;
      evidence.push({
        label: "Áudio fortemente processado",
        detail: "Foram encontrados muitos picos próximos do limite. Isso sugere normalização ou edição, não necessariamente geração por IA.",
        weight: 4,
        category: "arquivo",
      });
    }
    if (inspected && silence / inspected > 0.82 && buffer.duration > 4) {
      evidence.push({
        label: "Pouco conteúdo sonoro detectado",
        detail: "Grande parte do arquivo está silenciosa; isso reduz a qualidade da análise.",
        weight: 0,
        category: "arquivo",
      });
    }
  } catch {
    evidence.push({
      label: "Forma de onda indisponível",
      detail: "O navegador não conseguiu decodificar este formato de áudio para a inspeção local.",
      weight: 0,
      category: "arquivo",
    });
  } finally {
    await context.close().catch(() => undefined);
  }
  return { evidence, aiSignalScore };
}

function videoFrameSignature(context: CanvasRenderingContext2D, width: number, height: number) {
  const pixels = context.getImageData(0, 0, width, height).data;
  const signature = new Float32Array(Math.ceil(pixels.length / 16));
  let target = 0;
  for (let index = 0; index < pixels.length; index += 16) {
    signature[target] = 0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2];
    target += 1;
  }
  return signature;
}

function signatureDifference(left: Float32Array, right: Float32Array) {
  const length = Math.min(left.length, right.length);
  if (!length) return 0;
  let difference = 0;
  for (let index = 0; index < length; index += 1) difference += Math.abs(left[index] - right[index]);
  return difference / length;
}

async function inspectVideoFrames(file: File) {
  const evidence: Evidence[] = [];
  let aiSignalScore = 0;
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "metadata";
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("timeout")), 6_000);
      video.onloadedmetadata = () => { window.clearTimeout(timer); resolve(); };
      video.onerror = () => { window.clearTimeout(timer); reject(new Error("decode")); };
      video.src = objectUrl;
    });
    evidence.push({
      label: "Metadados de reprodução",
      detail: `Vídeo com ${formatDuration(video.duration)} · ${video.videoWidth} × ${video.videoHeight} pixels.`,
      weight: 0,
      category: "arquivo",
    });
    if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth || !video.videoHeight) return { evidence, aiSignalScore };
    const width = 96;
    const height = Math.max(54, Math.round(width * video.videoHeight / video.videoWidth));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return { evidence, aiSignalScore };
    const positions = [0.12, 0.36, 0.62, 0.86].map((position) => Math.min(Math.max(0.05, video.duration * position), Math.max(0.05, video.duration - 0.05)));
    const signatures: Float32Array[] = [];
    for (const position of positions) {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error("seek")), 4_000);
        video.onseeked = () => { window.clearTimeout(timer); resolve(); };
        video.onerror = () => { window.clearTimeout(timer); reject(new Error("seek")); };
        video.currentTime = position;
      });
      context.drawImage(video, 0, 0, width, height);
      signatures.push(videoFrameSignature(context, width, height));
    }
    const differences = signatures.slice(1).map((signature, index) => signatureDifference(signatures[index], signature));
    const averageDifference = differences.length ? differences.reduce((total, value) => total + value, 0) / differences.length : 0;
    evidence.push({
      label: "Quadros comparados localmente",
      detail: `${signatures.length} quadros distribuídos pelo vídeo foram comparados no aparelho para localizar repetições e mudanças muito abruptas.`,
      weight: 0,
      category: "arquivo",
    });
    if (video.duration > 4 && averageDifference < 2.6) {
      aiSignalScore += 6;
      evidence.push({
        label: "Indício técnico fraco: quadros muito semelhantes",
        detail: "Os quadros amostrados mudam pouco. Isso pode ocorrer em imagem estática, repetição, edição ou vídeo gerado, sem comprovar nenhuma dessas hipóteses.",
        weight: 5,
        category: "arquivo",
      });
    }
  } catch {
    evidence.push({
      label: "Amostragem de vídeo indisponível",
      detail: "O navegador não conseguiu comparar os quadros deste formato; ainda é possível usar os metadados e o contexto informado.",
      weight: 0,
      category: "arquivo",
    });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
  return { evidence, aiSignalScore };
}

async function inspectMediaFile(file: File, kind: AnalysisKind): Promise<MediaInspection> {
  const evidence: Evidence[] = [
    {
      label: "Dados técnicos do arquivo",
      detail: `${file.type || "tipo não informado"} · ${(file.size / 1024 / 1024).toFixed(2)} MB`,
      weight: 0,
      category: "arquivo",
    },
  ];
  const methods = ["Tipo, tamanho e metadados incorporados no arquivo"];
  const embedded = await inspectEmbeddedMetadata(file);
  evidence.push(...embedded.evidence);
  let aiSignalScore = embedded.aiSignalScore;

  if (kind === "imagem") {
    try {
      const bitmap = await createImageBitmap(file);
      evidence.push({
        label: "Dimensões verificadas",
        detail: `${bitmap.width} × ${bitmap.height} pixels. A resolução ajuda a estimar os limites da inspeção visual.`,
        weight: 0,
        category: "arquivo",
      });
      if (bitmap.width < 420 || bitmap.height < 420) {
        evidence.push({
          label: "Imagem com poucos detalhes",
          detail: "A baixa resolução reduz a capacidade de perceber recortes, deformações e outros sinais de manipulação.",
          weight: 5,
          category: "arquivo",
        });
      }
      const pixelInspection = inspectImagePixels(bitmap, embedded.hasCameraMetadata);
      evidence.push(...pixelInspection.evidence);
      aiSignalScore += pixelInspection.aiSignalScore;
      methods.push("Pixels, luminosidade, cores e bordas em amostra reduzida");
      const detectors = globalThis as typeof globalThis & {
        BarcodeDetector?: BrowserDetectorConstructor;
        TextDetector?: BrowserDetectorConstructor;
      };
      if (detectors.BarcodeDetector) {
        try {
          const codes = await new detectors.BarcodeDetector({ formats: ["qr_code"] }).detect(bitmap);
          for (const code of codes.slice(0, 3)) {
            const rawValue = code.rawValue?.trim();
            if (!rawValue) continue;
            evidence.push({
              label: "QR Code lido na imagem",
              detail: rawValue.length > 160 ? `${rawValue.slice(0, 157)}...` : rawValue,
              weight: 7,
              category: "link",
            });
            if (/^(?:https?:\/\/|www\.)/i.test(rawValue)) evidence.push(...urlEvidence(rawValue.startsWith("www.") ? `https://${rawValue}` : rawValue));
          }
        } catch {
          // Alguns navegadores expõem o detector, mas não aceitam todos os formatos de imagem.
        }
      }
      if (detectors.TextDetector) {
        try {
          const blocks = await new detectors.TextDetector().detect(bitmap);
          const extractedText = blocks.map((block) => block.rawValue?.trim()).filter(Boolean).join(" ").slice(0, 6_000);
          if (extractedText.length >= 8) {
            const textAnalysis = analyzeText(extractedText);
            evidence.push({
              label: "Texto identificado na imagem",
              detail: extractedText.length > 220 ? `${extractedText.slice(0, 217)}...` : extractedText,
              weight: 0,
              category: "arquivo",
            });
            evidence.push(...textAnalysis.evidence.filter((item) => item.weight > 0).slice(0, 6));
          }
        } catch {
          // A leitura de texto é opcional e permanece local quando suportada pelo navegador.
        }
      }
      bitmap.close();
    } catch {
      evidence.push({
        label: "Metadados visuais indisponíveis",
        detail: "O navegador não conseguiu ler as dimensões; confirme o formato e a origem do arquivo.",
        weight: 4,
        category: "arquivo",
      });
    }
  }

  if (kind === "audio") {
    const objectUrl = URL.createObjectURL(file);
    try {
      const detail = await new Promise<string>((resolve) => {
        const media = document.createElement("audio");
        const finish = (value: string) => {
          media.removeAttribute("src");
          media.load();
          resolve(value);
        };
        media.preload = "metadata";
        media.onloadedmetadata = () => {
          finish(formatDuration(media.duration));
        };
        media.onerror = () => finish("metadados indisponíveis");
        media.src = objectUrl;
      });
      evidence.push({
        label: "Metadados de reprodução",
        detail: `Áudio com ${detail}.`,
        weight: detail === "metadados indisponíveis" ? 4 : 0,
        category: "arquivo",
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
    const audioInspection = await inspectAudioSignal(file);
    evidence.push(...audioInspection.evidence);
    aiSignalScore += audioInspection.aiSignalScore;
    methods.push("Forma de onda, silêncio, picos e variação de volume");
  }

  if (kind === "video") {
    const videoInspection = await inspectVideoFrames(file);
    evidence.push(...videoInspection.evidence);
    aiSignalScore += videoInspection.aiSignalScore;
    methods.push("Metadados e quatro quadros distribuídos pelo vídeo");
  }

  return { evidence, aiSignalScore: Math.min(92, aiSignalScore), generatorMarker: embedded.generatorMarker, methods };
}

function GradientIcon({ children, size = "md" }: { children: ReactNode; size?: "sm" | "md" | "lg" }) {
  return <span className={`gradient-icon gradient-icon-${size}`}>{children}</span>;
}

function Header({ dark, initials, onTheme, onNotify, onProfile }: { dark: boolean; initials: string; onTheme: () => void; onNotify: () => void; onProfile: () => void }) {
  return (
    <header className="app-header">
      <div className="flex min-w-0 items-center gap-3">
        <BrandMark />
        <div className="min-w-0">
          <p className="truncate text-[17px] font-extrabold leading-5 tracking-tight">EscudoIA</p>
          <p className="truncate text-[11px] leading-4 text-muted-foreground">Seu escudo contra golpes digitais</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button type="button" className="header-icon" onClick={onTheme} aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}>{dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}</button>
        <button type="button" className="header-icon relative" onClick={onNotify} aria-label="Abrir notificações"><Bell className="h-[18px] w-[18px]" /><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-emerald-400" /></button>
        <button type="button" className="avatar-button" onClick={onProfile} aria-label="Abrir perfil">{initials}</button>
      </div>
    </header>
  );
}

function BottomNavigation({ view, onNavigate }: { view: View; onNavigate: (next: MainView) => void }) {
  return (
    <nav className="bottom-navigation" aria-label="Navegação principal">
      {mainNavigation.map((item) => {
        const Icon = item.icon;
        const active = view === item.value;
        return (
          <button key={item.value} type="button" onClick={() => onNavigate(item.value)} className={`bottom-navigation-item ${active ? "is-active" : ""}`} aria-current={active ? "page" : undefined}>
            <Icon className="h-5 w-5" /><span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

function ResultCard({ result, source, mode }: { result: AnalysisResult; source?: SourceInfo | null; mode: AnalysisMode }) {
  const visual = riskVisual[result.level];
  const isAiAnalysis = mode === "ia";
  const verdict = isAiAnalysis
    ? result.level === "alto"
      ? { label: "Muitos indícios", detail: "Há sinais descritos que exigem confirmar a origem antes de confiar no conteúdo.", tone: "high" as const }
      : result.level === "atencao"
        ? { label: "Requer verificação", detail: "Existem sinais compatíveis com manipulação, mas eles não comprovam autoria por IA.", tone: "watch" as const }
        : { label: "Poucos indícios", detail: "Poucos sinais foram encontrados. Isso não comprova que o conteúdo seja autêntico.", tone: "low" as const }
    : verdictForRisk(result.level);
  const statusLabel = isAiAnalysis ? (result.level === "alto" ? "Muitos indícios" : result.level === "atencao" ? "Atenção" : "Poucos indícios") : visual.label;
  const Icon = visual.icon;
  return (
    <section className={`result-card ${visual.panel}`} aria-live="polite">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className={`result-icon ${visual.badge}`}><Icon className="h-5 w-5" /></span>
          <div className="min-w-0"><span className={`risk-pill ${visual.badge}`}>{statusLabel}</span><h2 className="mt-2 text-lg font-extrabold leading-6">{result.title}</h2></div>
        </div>
        <div className="score-box" aria-label={`${result.score} de 100 pontos de ${isAiAnalysis ? "indícios" : "risco"}`}><small>{isAiAnalysis ? "indícios" : "risco"}</small><strong>{result.score}</strong><span>/100</span></div>
      </div>
      <div className={`ai-verdict ai-verdict-${verdict.tone}`}>
        <span className="ai-verdict-icon"><Bot className="h-5 w-5" /></span>
        <div><p>{isAiAnalysis ? "Conclusão da análise de IA" : "Conclusão da análise de golpes"}</p><strong>{verdict.label}</strong>{result.fraudType && <span className="fraud-type-chip">{isAiAnalysis ? "Sinal provável" : "Tipo provável"}: {result.fraudType}</span>}<span>{verdict.detail}</span></div>
      </div>
      <p className="mt-4 text-sm leading-6 text-muted-foreground">{result.summary}</p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-black/5 dark:bg-white/10"><div className={`h-full rounded-full ${visual.bar}`} style={{ width: `${Math.max(result.score, 4)}%` }} /></div>
      {source && (
        <div className="mt-4 rounded-2xl border border-border/80 bg-background/65 p-4">
          <p className="text-[11px] font-bold uppercase tracking-[.14em] text-muted-foreground">Página consultada</p>
          <p className="mt-1 truncate text-sm font-bold">{source.title || source.hostname}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{source.hostname} · status {source.status} · {source.redirects} redirecionamento(s)</p>
        </div>
      )}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="section-eyebrow">Sinais encontrados</p>
          <ul className="mt-3 space-y-2.5">
            {result.evidence.length ? result.evidence.slice(0, 5).map((item) => (
              <li key={item.label} className="flex gap-2.5 text-sm leading-5"><ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" /><span><strong className="font-semibold">{item.label}.</strong> <span className="text-muted-foreground">{item.detail}</span></span></li>
            )) : <li className="text-sm leading-5 text-muted-foreground">Nenhum sinal forte foi reconhecido automaticamente.</li>}
          </ul>
        </div>
        <div>
          <p className="section-eyebrow">O que fazer agora</p>
          <ul className="mt-3 space-y-2.5">{result.recommendations.slice(0, 4).map((item) => <li key={item} className="flex gap-2.5 text-sm leading-5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" /><span>{item}</span></li>)}</ul>
        </div>
      </div>
      {(result.analysisScope?.length || result.limitations?.length) && <div className="analysis-explain-grid mt-5">
        {result.analysisScope?.length ? <div><p className="section-eyebrow">O que foi analisado</p><ul>{result.analysisScope.slice(0, 4).map((item) => <li key={item}><Check className="h-3.5 w-3.5" />{item}</li>)}</ul></div> : null}
        {result.limitations?.length ? <div><p className="section-eyebrow">O que não pode ser confirmado</p><ul>{result.limitations.slice(0, 3).map((item) => <li key={item}><AlertTriangle className="h-3.5 w-3.5" />{item}</li>)}</ul></div> : null}
      </div>}
      {result.needsContext && <p className="context-needed-note mt-4"><MessageSquareText className="h-4 w-4" /><span><strong>Resultado inconclusivo:</strong> {isAiAnalysis ? "informe a origem do conteúdo e quais alterações, falhas ou comportamentos chamaram sua atenção." : "informe quem enviou, o que foi pedido e se houve pressão, pagamento ou solicitação de dados."}</span></p>}
      <p className="mt-5 rounded-2xl bg-sky-50 p-3.5 text-xs leading-5 text-sky-900 dark:bg-sky-950/35 dark:text-sky-100">Confiança da análise: <strong>{result.confidence}%</strong>. {isAiAnalysis ? "Os indícios não garantem que o conteúdo tenha ou não sido criado por inteligência artificial." : "O resultado indica sinais de risco, mas não garante que o conteúdo seja verdadeiro ou falso."}{result.modelVersion ? <span className="mt-1 block opacity-75">Motor: {result.modelVersion}.</span> : null}</p>
    </section>
  );
}

function Analyzer({ initialKind, onKindChange }: { initialKind: AnalysisKind; onKindChange?: (kind: AnalysisKind) => void }) {
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>("golpes");
  const [kind, setKind] = useState<AnalysisKind>(initialKind);
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [source, setSource] = useState<SourceInfo | null>(null);
  const [contextNote, setContextNote] = useState("");
  const [mediaSignals, setMediaSignals] = useState<Record<MediaSignalKey, boolean>>(emptyMediaSignals);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const resultAnchor = useRef<HTMLDivElement>(null);
  const availableKinds = analysisMode === "ia" ? aiAnalysisKinds : analysisKinds;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    if (!result) return;
    const frame = window.requestAnimationFrame(() => resultAnchor.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    return () => window.cancelAnimationFrame(frame);
  }, [result]);

  const invalidateResult = () => {
    setResult(null);
    setSource(null);
    setError("");
  };

  const resetAnalysis = () => {
    if (preview) URL.revokeObjectURL(preview);
    setText("");
    setUrl("");
    setFile(null);
    setPreview(null);
    setResult(null);
    setSource(null);
    setContextNote("");
    setMediaSignals(emptyMediaSignals);
    setError("");
    if (fileInput.current) fileInput.current.value = "";
  };

  const changeKind = (next: AnalysisKind) => {
    if (next === kind) return;
    resetAnalysis();
    setKind(next);
    onKindChange?.(next);
  };

  const changeMode = (next: AnalysisMode) => {
    if (next === analysisMode) return;
    resetAnalysis();
    setAnalysisMode(next);
    if (next === "ia" && kind === "link") {
      setKind("imagem");
      onKindChange?.("imagem");
    }
  };

  const selectFile = (next: File) => {
    const selectedInfo = (analysisMode === "ia" ? aiKindInfo[kind] : kindInfo[kind]) ?? kindInfo[kind];
    const accept = selectedInfo.accept?.split("/")[0];
    if (accept && !next.type.startsWith(`${accept}/`)) {
      setError(`Escolha um arquivo do tipo ${selectedInfo.title.toLocaleLowerCase("pt-BR").replace("escolher ", "")}.`);
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    if (next.size > 35 * 1024 * 1024) {
      setError("Escolha um arquivo de até 35 MB.");
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(URL.createObjectURL(next));
    setError("");
    setResult(null);
    setSource(null);
    setContextNote("");
    setMediaSignals(emptyMediaSignals);
  };

  const commit = (next: AnalysisResult, label: string, nextSource?: SourceInfo | null) => {
    setResult(next);
    setSource(nextSource ?? null);
    saveHistory({ id: makeId(), kind, mode: analysisMode, label: label.slice(0, 120), result: next, source: nextSource });
  };

  const analyzeFile = async () => {
    if (!file) {
      setError(`Escolha ${kind === "audio" ? "um áudio" : kind === "video" ? "um vídeo" : "uma imagem"} antes de analisar.`);
      return;
    }
    setLoading(true);
    try {
      const inspection = await inspectMediaFile(file, kind);
      const technicalEvidence = inspection.evidence;
      const contextEvidence = mediaSignalOptions
        .filter((option) => mediaSignals[option.key])
        .map<Evidence>((option) => ({ label: option.label, detail: option.detail, weight: option.weight, category: option.category }));
      const hasSelectedSignals = contextEvidence.length > 0;
      if (!contextNote.trim() && contextEvidence.length === 0) {
        contextEvidence.push({
          label: "Contexto ainda não informado",
          detail: "Sem saber quem enviou e o que foi pedido, a análise tem menor confiança.",
          weight: 0,
          category: "arquivo",
        });
      }
      const combinedText = `${file.name}\n${contextNote}`;
      const evidenceForRisk = analysisMode === "golpes"
        ? technicalEvidence.map((item) => item.label.startsWith("Indício técnico") || item.label === "Ferramenta de edição identificada" ? { ...item, weight: 0 } : item)
        : technicalEvidence;
      const mediaResult = analyzeText(combinedText, [...evidenceForRisk, ...contextEvidence]);
      const suppliedContext = contextNote.trim().length >= 12 || hasSelectedSignals;
      mediaResult.confidence = Math.min(88, Math.max(suppliedContext ? 58 : 38, mediaResult.confidence));
      mediaResult.needsContext = !suppliedContext;
      if (analysisMode === "ia") {
        const note = contextNote.toLocaleLowerCase("pt-BR");
        const describedManipulation = /\b(?:ia|intelig[eê]ncia artificial|deepfake|clonad[ao]|gerad[ao]|manipulad[ao]|editad[ao]|sincronia|rosto estranho|voz estranha|movimento estranho)\b/i.test(note);
        const aiScore = Math.min(92, inspection.aiSignalScore + (describedManipulation ? 18 : 0));
        const hasTechnicalFinding = inspection.aiSignalScore >= 30;
        const enoughInformation = suppliedContext || hasTechnicalFinding;
        mediaResult.evidence = [
          ...technicalEvidence,
          ...(describedManipulation ? [{
            label: "Possível manipulação descrita",
            detail: "A descrição menciona geração, clonagem, edição ou falta de sincronia. Esse relato orienta a avaliação, mas não comprova a origem do conteúdo.",
            weight: 0,
            category: "arquivo" as const,
          }] : []),
        ];
        mediaResult.score = aiScore;
        mediaResult.level = aiScore >= 60 ? "alto" : aiScore >= 25 ? "atencao" : "baixo";
        mediaResult.fraudType = aiScore >= 25 ? "Sinais de geração ou edição digital" : undefined;
        mediaResult.needsContext = !enoughInformation;
        mediaResult.confidence = inspection.generatorMarker
          ? 86
          : Math.min(76, Math.max(suppliedContext ? 58 : 42, 42 + Math.round(inspection.aiSignalScore * 0.45)));
        mediaResult.analysisScope = [...inspection.methods, ...(kind === "imagem" ? ["Texto e QR Code, quando o navegador permite a leitura local"] : []), "Alterações e inconsistências informadas", "Origem e contexto descritos pelo usuário"];
        mediaResult.limitations = kind === "imagem"
          ? ["Metadados podem ser removidos ou copiados, e padrões visuais não comprovam autoria por IA.", "A confirmação exige comparar o arquivo com a publicação ou fotografia original."]
          : kind === "audio"
            ? ["A voz não foi comparada biometricamente com a pessoa verdadeira.", "Regularidade, ruído ou compressão não comprovam que o áudio seja sintético."]
            : ["A amostragem gratuita compara alguns quadros, não cada quadro do vídeo.", "A origem, a voz e a identidade precisam ser confirmadas por outra fonte."];
        mediaResult.title = !enoughInformation
          ? "Faltam informações para concluir"
          : inspection.generatorMarker
            ? "Metadados indicam uma ferramenta de geração"
          : mediaResult.level === "alto"
            ? "Muitos sinais de possível manipulação"
            : mediaResult.level === "atencao"
              ? "O conteúdo precisa de verificação"
              : "Poucos sinais de manipulação foram identificados";
        mediaResult.summary = !enoughInformation
          ? "O arquivo foi inspecionado localmente, mas os sinais técnicos encontrados são fracos. Informe onde recebeu o conteúdo e o que parece estranho para melhorar a avaliação."
          : inspection.generatorMarker
            ? `O arquivo contém uma referência interna a ${inspection.generatorMarker}. Esse é um indício técnico relevante, embora os metadados ainda precisem ser confirmados com a fonte original.`
          : mediaResult.level === "alto"
            ? "A inspeção técnica e o contexto reúnem vários sinais compatíveis com conteúdo alterado ou gerado. Procure a fonte original e não use o arquivo como prova de identidade."
            : mediaResult.level === "atencao"
              ? "Há sinais técnicos ou contextuais que podem indicar edição, clonagem ou geração artificial, mas eles precisam ser comparados com a fonte original."
              : "A inspeção local não encontrou sinais fortes de geração ou manipulação. Isso não comprova que o conteúdo seja autêntico ou humano.";
        mediaResult.recommendations = ["Procure a publicação ou gravação original.", "Confira os metadados e credenciais de conteúdo quando disponíveis.", "Confirme a identidade por um contato conhecido.", "Se houver pedido de dinheiro ou dados, interrompa o contato."];
        mediaResult.modelVersion = "EscudoIA Autenticidade 3.0";
      } else {
        mediaResult.analysisScope = ["Formato, tamanho e dados técnicos do arquivo", ...(kind === "imagem" ? ["Texto e QR Code, quando o navegador permite a leitura local"] : []), "Contexto escrito pelo usuário", "Sinais de risco selecionados no formulário"];
        mediaResult.limitations = kind === "imagem"
          ? ["A identidade das pessoas e a autenticidade da fotografia não podem ser confirmadas apenas por metadados.", "Uma imagem real também pode ser usada dentro de um golpe."]
          : kind === "audio"
            ? ["A voz não foi comparada biometricamente com a pessoa verdadeira.", "A ausência de ruídos ou falhas não comprova que o áudio seja autêntico."]
            : ["O sistema não confirma identidade apenas pelo rosto ou pela voz.", "Sincronização labial e origem do vídeo exigem comparação com a fonte original."];
        mediaResult.title = !suppliedContext ? "Faltam informações para concluir" : mediaResult.title;
        mediaResult.summary = !suppliedContext
          ? "O arquivo foi lido, mas sem contexto não é possível decidir se ele faz parte de um golpe. Informe quem enviou, o que foi pedido e o que aconteceu antes e depois."
          : mediaResult.level === "alto"
            ? "O arquivo e o contexto informado reúnem vários sinais associados a fraude ou manipulação. Não tome nenhuma decisão antes de confirmar a identidade e a fonte original."
            : mediaResult.level === "atencao"
              ? "Foram encontrados sinais que precisam de confirmação. Compare com a fonte original e valide o pedido por outro canal."
              : "No contexto informado, não foram encontrados sinais fortes. Isso não comprova autenticidade; confirme a origem antes de agir.";
      }
      commit(mediaResult, contextNote.trim() || file.name);
    } catch {
      setError("Não foi possível ler todos os dados do arquivo. Tente outro arquivo ou descreva o conteúdo no campo de contexto.");
    } finally {
      setLoading(false);
    }
  };

  const run = async () => {
    setError("");
    if (kind === "texto") {
      if (text.trim().length < 5) { setError("Cole uma mensagem com pelo menos 5 caracteres."); return; }
      const textResult = analyzeText(text);
      if (analysisMode === "ia") {
        const localTextInspection = inspectAiTextLocally(text);
        textResult.score = localTextInspection.score;
        textResult.level = localTextInspection.score >= 60 ? "alto" : localTextInspection.score >= 25 ? "atencao" : "baixo";
        textResult.confidence = localTextInspection.confidence;
        textResult.title = localTextInspection.explicitDisclosure
          ? "O texto declara uso de inteligência artificial"
          : localTextInspection.assistedDisclosure
            ? "O texto declara apoio de uma ferramenta de IA"
          : localTextInspection.score > 0
            ? "Há padrões de escrita, mas a autoria é inconclusiva"
            : "Não é possível confirmar autoria por IA";
        textResult.summary = localTextInspection.explicitDisclosure
          ? "Foi encontrada uma declaração explícita relacionada à geração por inteligência artificial. Ainda assim, confirme a origem e o contexto da publicação."
          : localTextInspection.assistedDisclosure
            ? "O próprio texto informa que uma ferramenta de IA ajudou na elaboração ou revisão. Isso confirma assistência, mas não permite medir quanto do conteúdo foi produzido pela ferramenta."
          : localTextInspection.score > 0
            ? "A análise local encontrou padrões de estrutura ou cadência compatíveis com escrita automatizada, mas esses mesmos padrões também aparecem em textos humanos revisados."
            : "Um texto bem escrito, organizado ou sem erros também pode ter sido produzido por uma pessoa. A escrita isolada não permite identificar com segurança o autor.";
        textResult.fraudType = localTextInspection.explicitDisclosure
          ? "Texto declarado como gerado por IA"
          : localTextInspection.assistedDisclosure
            ? "Texto com assistência de IA declarada"
            : undefined;
        textResult.evidence = localTextInspection.evidence;
        textResult.analysisScope = ["Estrutura e linguagem do texto", "Regularidade aproximada das frases", "Listas e conectivos padronizados", "Declarações explícitas sobre autoria"];
        textResult.limitations = ["Não existe confirmação segura de autoria por IA apenas pela escrita.", "Revisões humanas podem alterar completamente o estilo de um texto gerado."];
        textResult.recommendations = ["Verifique quem publicou o conteúdo.", "Peça a fonte ou o arquivo original.", "Confirme dados e afirmações importantes em fontes confiáveis."];
        textResult.modelVersion = "EscudoIA Autenticidade 3.0";
      }
      commit(textResult, text.trim().replace(/\s+/g, " "));
      return;
    }
    if (kind === "link") {
      if (!url.trim()) { setError("Cole um link completo para analisar."); return; }
      setLoading(true);
      try {
        const response = await fetch("/api/analyze-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: url.trim() }) });
        const body = (await response.json()) as { result?: AnalysisResult; source?: SourceInfo; error?: string };
        if (!response.ok || !body.result) throw new Error(body.error || "Não foi possível analisar o link.");
        commit(body.result, body.source?.hostname || url, body.source);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Não foi possível consultar o link.");
      } finally {
        setLoading(false);
      }
      return;
    }
    await analyzeFile();
  };

  const info = (analysisMode === "ia" ? aiKindInfo[kind] : kindInfo[kind]) ?? kindInfo[kind];
  const KindIcon = info.icon;
  const fraudActionLabel: Record<AnalysisKind, string> = {
    texto: "Analisar mensagem",
    link: "Verificar link",
    imagem: "Analisar imagem",
    video: "Analisar vídeo",
    audio: "Analisar áudio",
  };
  const actionLabel = analysisMode === "ia" ? `Verificar sinais de IA` : fraudActionLabel[kind];

  return (
    <div className="space-y-5">
      <section className="analysis-heading">
        <p className="section-eyebrow">Central de verificação</p>
        <h1>Análise</h1>
        <p>Escolha o objetivo e depois envie o conteúdo que deseja verificar.</p>
      </section>
      <div className="analysis-mode-switch" role="tablist" aria-label="Objetivo da análise">
        <button type="button" role="tab" aria-selected={analysisMode === "golpes"} className={analysisMode === "golpes" ? "is-active" : ""} onClick={() => changeMode("golpes")}><ScanLine className="h-5 w-5" /><span><strong>Análise de golpes</strong><small>Fraudes, links e pedidos suspeitos</small></span></button>
        <button type="button" role="tab" aria-selected={analysisMode === "ia"} className={analysisMode === "ia" ? "is-active" : ""} onClick={() => changeMode("ia")}><Sparkles className="h-5 w-5" /><span><strong>Análise de IA</strong><small>Imagens, vídeos, textos e áudios</small></span></button>
      </div>
      {analysisMode === "ia" && <div className="local-ai-note"><ShieldCheck className="h-5 w-5" /><div><strong>Verificação multimodal local e gratuita</strong><span>O arquivo é inspecionado no aparelho por assinaturas de geradores, procedência, metadados e sinais técnicos.</span></div><small>Sem enviar o arquivo</small></div>}
      <div className={`kind-tabs ${analysisMode === "ia" ? "kind-tabs-four" : ""}`} role="tablist" aria-label="Tipo de conteúdo">
        {availableKinds.map((item) => {
          const TabIcon = kindInfo[item.value].icon;
          return <button key={item.value} type="button" role="tab" aria-selected={kind === item.value} onClick={() => changeKind(item.value)} className={kind === item.value ? "is-active" : ""}><TabIcon className="h-4 w-4" /><span>{item.label}</span></button>;
        })}
      </div>
      {kind === "texto" ? (
        <div className="input-panel text-input-panel">
          <GradientIcon size="lg"><FileText className="h-6 w-6" /></GradientIcon>
          <h2 className="mt-3 text-base font-bold">{info.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{info.subtitle}</p>
          <Textarea value={text} onChange={(event) => { setText(event.target.value); invalidateResult(); }} placeholder="Cole ou digite o texto..." className="mt-4 min-h-32 resize-y rounded-2xl bg-background text-sm leading-6" />
        </div>
      ) : kind === "link" ? (
        <div className="input-panel">
          <GradientIcon size="lg"><Link2 className="h-6 w-6" /></GradientIcon>
          <h2 className="mt-3 text-base font-bold">{info.title}</h2><p className="mt-1 text-xs text-muted-foreground">{info.subtitle}</p>
          <Input value={url} onChange={(event) => { setUrl(event.target.value); invalidateResult(); }} onKeyDown={(event) => { if (event.key === "Enter" && !loading) void run(); }} placeholder="exemplo.com/pagina ou https://..." inputMode="url" className="mt-4 h-12 rounded-2xl bg-background text-sm" />
        </div>
      ) : (
        <div className={`input-panel ${file ? "has-file" : ""}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const next = event.dataTransfer.files?.[0]; if (next) selectFile(next); }}>
          <input ref={fileInput} type="file" accept={info.accept} className="sr-only" onChange={(event) => { const next = event.target.files?.[0]; if (next) selectFile(next); }} />
          <GradientIcon size="lg"><KindIcon className="h-6 w-6" /></GradientIcon>
          <h2 className="mt-3 text-base font-bold">{info.title}</h2><p className="mt-1 text-xs text-muted-foreground">{info.subtitle}</p>
          <Button type="button" variant="outline" className="file-picker-button mt-3 rounded-xl bg-background" onClick={() => { if (fileInput.current) fileInput.current.value = ""; fileInput.current?.click(); }}><Upload className="h-4 w-4" /> {file ? "Trocar arquivo" : "Escolher arquivo"}</Button>
          {!file && <p className="mt-3 max-w-full truncate text-xs text-muted-foreground">Toque no botão ou arraste o arquivo para esta área</p>}
          {file && <div className="selected-file"><span><CheckCircle2 className="h-4 w-4" /><strong>{file.name}</strong><small>{(file.size / 1024 / 1024).toFixed(2)} MB</small></span><button type="button" onClick={resetAnalysis} aria-label="Remover arquivo"><X className="h-4 w-4" /></button></div>}
          {preview && <div className="mt-4 w-full overflow-hidden rounded-2xl border border-border bg-background p-2">
            {/* A prévia usa uma URL local blob:, que não pode passar pelo otimizador do Next. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {kind === "imagem" && <img src={preview} alt="Prévia do arquivo escolhido" className="mx-auto max-h-64 rounded-xl object-contain" />}
            {kind === "video" && <video src={preview} controls className="mx-auto max-h-72 w-full rounded-xl bg-black" />}
            {kind === "audio" && <audio src={preview} controls className="w-full" />}
          </div>}
          {file && <div className="media-context-card">
            <div className="text-left">
              <p className="text-sm font-extrabold">{analysisMode === "ia" ? "Descreva os sinais que percebeu" : "Ajude a análise com o contexto"}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{analysisMode === "ia" ? "Informe a origem e o que parece estranho, editado ou fora de sincronia." : "Quanto mais contexto você informar, mais criteriosa será a classificação."}</p>
            </div>
            <Textarea value={contextNote} onChange={(event) => { setContextNote(event.target.value); invalidateResult(); }} placeholder={analysisMode === "ia" ? "Ex.: recebi este vídeo sem fonte e a boca parece fora de sincronia com a voz..." : "Ex.: recebi de um número novo dizendo ser meu filho e pedindo um Pix urgente..."} className="mt-3 min-h-24 resize-y rounded-2xl bg-background text-sm leading-6" />
            {analysisMode === "golpes" && <div className="context-grid mt-3">
              {mediaSignalOptions.map((option) => <button key={option.key} type="button" aria-pressed={mediaSignals[option.key]} className={`context-chip ${mediaSignals[option.key] ? "is-selected" : ""}`} onClick={() => { invalidateResult(); setMediaSignals((current) => ({ ...current, [option.key]: !current[option.key] })); }}><Check className="h-3.5 w-3.5" />{option.label}</button>)}
            </div>}
          </div>}
        </div>
      )}
      <section className="verify-list"><p className="section-eyebrow">A análise combina</p>{analysisMode === "golpes" ? <ul className="mt-2 space-y-1 text-sm leading-6 text-muted-foreground"><li>• pedidos de dinheiro, senhas, códigos e dados;</li><li>• pressão, urgência, identidade e promessas exageradas;</li><li>• estrutura do link, domínio, redirecionamentos e página pública;</li><li>• contexto informado e dados técnicos do arquivo.</li></ul> : <><ul className="mt-2 space-y-1 text-sm leading-6 text-muted-foreground"><li>• assinaturas de geradores, C2PA, Content Credentials e SynthID;</li><li>• metadados de câmera, edição e dimensões do arquivo;</li><li>• pixels, forma de onda, silêncio, picos e regularidade;</li><li>• quadros distribuídos pelo vídeo e contexto informado.</li></ul><p className="analysis-limit-note"><AlertTriangle className="h-4 w-4" />Ausência de assinatura não prova que o conteúdo seja humano. O resultado indica evidências e sempre pode ser inconclusivo.</p></>}</section>
      {error && <div role="alert" className="flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm leading-5 text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-100"><AlertTriangle className="h-5 w-5 shrink-0" /><span>{error}</span></div>}
      <Button type="button" className="gradient-button analysis-primary-button h-14 w-full rounded-2xl text-base font-bold text-white" disabled={loading} aria-busy={loading} onClick={() => void run()}>
        {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : analysisMode === "ia" ? <Sparkles className="h-5 w-5" /> : <ScanLine className="h-5 w-5" />}
        {loading ? (kind === "link" ? "Consultando a página..." : "Verificando conteúdo...") : actionLabel}
      </Button>
      {loading && <div className="analysis-progress" role="status"><span /><p>{kind === "link" ? "Verificando domínio, redirecionamentos e conteúdo público…" : analysisMode === "ia" ? "Organizando indícios de manipulação e as informações do arquivo…" : "Organizando os sinais do arquivo e do contexto informado…"}</p></div>}
      <div className="privacy-note"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" /><p>Não envie senhas, códigos, números completos de documentos ou cartões. {analysisMode === "ia" ? "A inspeção do arquivo acontece no aparelho e indica indícios, mas não confirma com certeza a autoria por inteligência artificial." : "O resultado indica sinais de risco, mas não garante que o conteúdo seja verdadeiro ou falso."}</p></div>
      {result && <div ref={resultAnchor} className="result-reveal"><ResultCard result={result} source={source} mode={analysisMode} /><button type="button" className="new-analysis-button" onClick={resetAnalysis}><RotateCcw className="h-4 w-4" />Fazer outra análise</button></div>}
    </div>
  );
}

function scamTypeFor(item: HistoryEntry) {
  if (item.result.level === "baixo") return "Sem golpe identificado";
  if (item.result.fraudType) return item.result.fraudType;
  const content = [item.label, ...item.result.evidence.flatMap((evidence) => [evidence.label, evidence.detail])]
    .join(" ")
    .toLocaleLowerCase("pt-BR");
  if (/banco|conta segura|central de segurança|antifraude|cartão|compra não reconhecida/.test(content)) return "Falso banco";
  if (/familiar|parente|mãe|mae|pai|filho|filha|número novo|numero novo|falsa identidade|contato conhecido/.test(content)) return "Falso familiar";
  if (/entrega|encomenda|pacote|alfandegária|correios/.test(content)) return "Falsa entrega";
  if (/investimento|bitcoin|criptomoeda|rentabilidade|renda garantida|lucro garantido/.test(content)) return "Falso investimento";
  if (/prêmio|premio|promoção|promocao|sorteio|vantagem incomum/.test(content)) return "Prêmio falso";
  if (/vaga|emprego|processo seletivo|oportunidade/.test(content)) return "Vaga falsa";
  if (/deepfake|voz|rosto|movimento|manipula|conteúdo artificial/.test(content) || (["audio", "video", "imagem"].includes(item.kind) && item.result.evidence.some((evidence) => evidence.category === "arquivo"))) return "Deepfake";
  if (/phishing|link|domínio|dominio|página falsa|site falso|endereço/.test(content) || item.kind === "link") return "Phishing";
  if (/pix|boleto|transferência|transferencia|pagamento|depósito|deposito/.test(content)) return "Pagamento falso";
  if (/senha|código|codigo|token|dados pessoais|documento|cadastro/.test(content)) return "Roubo de dados";
  return "Outro golpe";
}

function aiContentTypeFor(item: HistoryEntry) {
  if (item.kind === "imagem") return "Imagem";
  if (item.kind === "video") return "Vídeo";
  if (item.kind === "audio") return "Áudio";
  return "Texto";
}

function LowProtectionAlert({ score, onReview }: { score: number; onReview: () => void }) {
  if (score >= 50) return null;
  return <section className="low-protection-alert" role="alert">
    <div className="low-protection-heading"><span><AlertTriangle className="h-5 w-5" /></span><div><p>Alerta de prevenção</p><h2>Sua proteção digital está baixa ({score}%)</h2></div></div>
    <p className="mt-3 text-sm leading-6">Faça estas ações agora para reduzir o risco:</p>
    <ul className="low-protection-actions">
      <li><CheckCircle2 className="h-4 w-4" /><span>Ative a confirmação em duas etapas nas contas importantes.</span></li>
      <li><CheckCircle2 className="h-4 w-4" /><span>Use senhas fortes e diferentes em cada serviço.</span></li>
      <li><CheckCircle2 className="h-4 w-4" /><span>Confirme pedidos de Pix por outro número ou pessoalmente.</span></li>
      <li><CheckCircle2 className="h-4 w-4" /><span>Nunca compartilhe senhas, tokens ou códigos de confirmação.</span></li>
      <li><CheckCircle2 className="h-4 w-4" /><span>Abra o banco somente pelo aplicativo ou site oficial.</span></li>
    </ul>
    <Button type="button" className="low-protection-button" onClick={onReview}><ShieldCheck className="h-4 w-4" />Revisar minha segurança</Button>
  </section>;
}

function InstallAppGuide() {
  const [platform, setPlatform] = useState<InstallPlatform>("android");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const synchronizeDevice = window.setTimeout(() => {
      const browserNavigator = navigator as Navigator & { standalone?: boolean };
      if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) setPlatform("ios");
      setInstalled(window.matchMedia("(display-mode: standalone)").matches || browserNavigator.standalone === true);
    }, 0);
    const rememberPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const confirmInstallation = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", rememberPrompt);
    window.addEventListener("appinstalled", confirmInstallation);
    return () => {
      window.clearTimeout(synchronizeDevice);
      window.removeEventListener("beforeinstallprompt", rememberPrompt);
      window.removeEventListener("appinstalled", confirmInstallation);
    };
  }, []);

  const installNow = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
    } finally {
      setInstallPrompt(null);
    }
  };

  const steps = platform === "android"
    ? [
        { title: "Abra no Google Chrome", detail: "Acesse o EscudoIA pelo navegador Chrome do seu celular." },
        { title: "Toque no menu", detail: "Use os três pontos ao lado da barra de endereço." },
        { title: "Escolha Instalar", detail: "Toque em “Instalar e criar atalho” e depois em “Instalar”." },
        { title: "Confirme a instalação", detail: "O ícone do EscudoIA aparecerá na tela inicial do Android." },
      ]
    : [
        { title: "Abra no Safari", detail: "No iPhone ou iPad, acesse o EscudoIA pelo navegador Safari." },
        { title: "Toque em Compartilhar", detail: "Use o botão com um quadrado e uma seta apontando para cima." },
        { title: "Adicione à Tela de Início", detail: "Role as opções e toque em “Adicionar à Tela de Início”." },
        { title: "Finalize", detail: "Ative “Abrir como App”, se aparecer, e toque em “Adicionar”." },
      ];

  return (
    <section className="install-guide" aria-labelledby="install-guide-title">
      <div className="install-guide-heading">
        <span className="install-guide-icon"><Smartphone className="h-6 w-6" /></span>
        <div>
          <p className="section-eyebrow">Instale no seu celular</p>
          <h2 id="install-guide-title">Use o EscudoIA como um aplicativo</h2>
          <p>Sem App Store e sem Play Store. O site cria um ícone na tela inicial e abre como app.</p>
        </div>
      </div>

      <div className="install-platform-tabs" role="tablist" aria-label="Escolha o tipo de celular">
        <button type="button" role="tab" aria-selected={platform === "android"} aria-controls="install-guide-panel" className={platform === "android" ? "is-active" : ""} onClick={() => setPlatform("android")}>
          <Smartphone className="h-4 w-4" />Android
        </button>
        <button type="button" role="tab" aria-selected={platform === "ios"} aria-controls="install-guide-panel" className={platform === "ios" ? "is-active" : ""} onClick={() => setPlatform("ios")}>
          <Share2 className="h-4 w-4" />iPhone / iPad
        </button>
      </div>

      <div id="install-guide-panel" className="install-guide-panel" role="tabpanel">
        <ol className="install-steps">
          {steps.map((step, index) => (
            <li key={step.title}>
              <span className="install-step-number">{index + 1}</span>
              <div><strong>{step.title}</strong><p>{step.detail}</p></div>
            </li>
          ))}
        </ol>

        {installed ? (
          <div className="install-success"><CheckCircle2 className="h-4 w-4" />O EscudoIA já está instalado neste aparelho.</div>
        ) : platform === "android" && installPrompt ? (
          <button type="button" className="install-now-button" onClick={() => void installNow()}><Download className="h-4 w-4" />Instalar agora</button>
        ) : null}

        <p className="install-guide-note"><CheckCircle2 className="h-4 w-4" />Depois de instalado, abra pelo ícone EscudoIA na tela inicial.</p>
      </div>
    </section>
  );
}

function HomeView({ onAnalyze, onReviewSecurity, score, historyItems, userName }: { onAnalyze: (kind: AnalysisKind) => void; onReviewSecurity: () => void; score: number; historyItems: HistoryEntry[]; userName: string }) {
  const scoreLabel = score >= 80 ? "Ótimo" : score >= 60 ? "Bom" : score >= 40 ? "Atenção" : "Prioridade";
  const chartData = useMemo(() => {
    const counts: Record<string, number> = {};
    historyItems.filter((item) => item.mode !== "ia").forEach((item) => {
      const type = scamTypeFor(item);
      counts[type] = (counts[type] ?? 0) + 1;
    });
    return Object.entries(counts)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"))
      .slice(0, 5);
  }, [historyItems]);
  const highestCount = Math.max(1, ...chartData.map((item) => item.value));
  const analysisCount = historyItems.filter((item) => item.mode !== "ia").length;
  const aiChartData = useMemo(() => {
    const counts: Record<string, { value: number; flagged: number }> = {};
    historyItems.filter((item) => item.mode === "ia").forEach((item) => {
      const label = aiContentTypeFor(item);
      const current = counts[label] ?? { value: 0, flagged: 0 };
      current.value += 1;
      if (item.result.level !== "baixo") current.flagged += 1;
      counts[label] = current;
    });
    return Object.entries(counts)
      .map(([label, values]) => ({ label, ...values }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));
  }, [historyItems]);
  const highestAiCount = Math.max(1, ...aiChartData.map((item) => item.value));
  const aiAnalysisCount = historyItems.filter((item) => item.mode === "ia").length;

  return (
    <div className="space-y-5">
      <section className="flex items-start justify-between gap-3"><div><p className="text-sm text-muted-foreground">Olá, {userName.split(/\s+/)[0] || "usuário"} 👋</p><h1 className="mt-1 text-[22px] font-black leading-7 tracking-tight">Vamos manter você protegido</h1></div><span className="account-chip"><span />Conta ativa</span></section>
      <section className="care-card"><div className="care-card-gradient" /><div className="care-card-content"><div className="min-w-0"><p className="section-eyebrow">Seu autocuidado digital</p><h2 className="mt-8 text-[25px] font-black leading-8">Você se cuida em <span className="text-teal-500">{score}%</span></h2></div><div className="care-ring" style={{ "--care-score": `${score}%` } as CSSProperties} aria-label={`${score} por cento de autocuidado`}><div><strong>{score}%</strong><span>de cuidado</span></div></div><p className="col-span-full mt-1 text-sm leading-6 text-muted-foreground">O índice considera sua avaliação mais recente e muda assim que você conclui um novo teste.</p></div></section>
      <LowProtectionAlert score={score} onReview={onReviewSecurity} />
      <section className="clean-card p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><h2 className="font-extrabold">O que você deve melhorar</h2><span className="soft-chip">{scoreLabel}</span></div><ul className="mt-4 space-y-3 text-sm text-muted-foreground"><li className="flex gap-2.5"><ChevronRight className="h-4 w-4 shrink-0 text-teal-400" /><span>Confirmar todo pedido de Pix por outro canal.</span></li><li className="flex gap-2.5"><ChevronRight className="h-4 w-4 shrink-0 text-teal-400" /><span>Treinar a identificação de vozes e vídeos criados por IA.</span></li><li className="flex gap-2.5"><ChevronRight className="h-4 w-4 shrink-0 text-teal-400" /><span>Ativar alertas para movimentações e acessos importantes.</span></li></ul></section>
      <section className="clean-card p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><h2 className="font-extrabold">Golpes mais analisados</h2><span className="text-xs text-muted-foreground">{analysisCount} {analysisCount === 1 ? "análise" : "análises"}</span></div>{chartData.length > 0 ? <div className="mini-chart mini-chart-five mt-5" style={{ gridTemplateColumns: `repeat(${chartData.length}, minmax(0, 1fr))` }} aria-label="Gráfico dos tipos de golpe mais analisados">{chartData.map((item) => <div key={item.label} className="mini-chart-column chart-tooltip-trigger" tabIndex={0} aria-label={`${item.label}: ${item.value} ${item.value === 1 ? "vez analisado" : "vezes analisado"}`}><span className="mini-chart-value">{item.value}</span><span className="mini-chart-bar" style={{ height: `${12 + (item.value / highestCount) * 78}px` }} /><span className="mini-chart-label">{item.label}</span><span className="chart-tooltip" role="tooltip"><strong>{item.label}</strong><span>{item.value} {item.value === 1 ? "vez analisado" : "vezes analisado"}</span></span></div>)}</div> : <div className="empty-inline mt-4"><ScanLine className="h-5 w-5" /><span>Cada nova análise de golpes preencherá este gráfico automaticamente.</span></div>}</section>
      <section className="clean-card ai-chart-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div><p className="section-eyebrow">Autenticidade digital</p><h2 className="mt-1 font-extrabold">Conteúdos de IA mais analisados</h2></div>
          <span className="text-xs text-muted-foreground">{aiAnalysisCount} {aiAnalysisCount === 1 ? "análise" : "análises"}</span>
        </div>
        {aiChartData.length > 0 ? (
          <div className="mini-chart mini-chart-ai mt-5" style={{ gridTemplateColumns: `repeat(${aiChartData.length}, minmax(0, 1fr))` }} aria-label="Gráfico dos tipos de conteúdo mais verificados na análise de IA">
            {aiChartData.map((item) => (
              <div key={item.label} className="mini-chart-column chart-tooltip-trigger" tabIndex={0} aria-label={`${item.label}: ${item.value} ${item.value === 1 ? "análise" : "análises"}, ${item.flagged} com indícios de IA`}>
                <span className="mini-chart-value">{item.value}</span>
                <span className="mini-chart-bar is-ai" style={{ height: `${12 + (item.value / highestAiCount) * 78}px` }} />
                <span className="mini-chart-label">{item.label}</span>
                <span className="chart-tooltip chart-tooltip-ai" role="tooltip"><strong>{item.label}</strong><span>{item.value} {item.value === 1 ? "análise realizada" : "análises realizadas"}</span><span>{item.flagged} {item.flagged === 1 ? "com indício de IA" : "com indícios de IA"}</span></span>
              </div>
            ))}
          </div>
        ) : <div className="empty-inline mt-4"><Sparkles className="h-5 w-5" /><span>Cada análise de texto, imagem, áudio ou vídeo na opção IA preencherá este gráfico.</span></div>}
      </section>
      <button type="button" className="analysis-callout" onClick={() => onAnalyze("texto")}><GradientIcon size="lg"><ScanLine className="h-6 w-6" /></GradientIcon><span className="min-w-0 flex-1 text-left"><strong className="block text-base">Recebeu algo suspeito?</strong><small className="mt-0.5 block text-muted-foreground">Analise mensagens, links, imagens, áudios ou vídeos</small></span><ArrowRight className="h-5 w-5 text-teal-500" /></button>
      <section><h2 className="text-lg font-black">O que você deseja verificar?</h2><div className="quick-grid mt-4">{quickOptions.map((item) => { const Icon = item.icon; return <button key={item.label} type="button" className="quick-option" onClick={() => onAnalyze(item.kind)}><GradientIcon size="sm"><Icon className="h-4 w-4" /></GradientIcon><span>{item.label}</span></button>; })}</div></section>
      <aside className="quick-tip"><strong>Dica rápida</strong><p>Recebeu um pedido urgente de dinheiro? Confirme usando um número que você já conhece.</p></aside>
      <InstallAppGuide />
    </div>
  );
}

function PreventionView() {
  const iconTones = ["is-teal", "is-blue", "is-violet", "is-amber", "is-red"] as const;

  return <div className="space-y-5">
    <section><p className="section-eyebrow">Central de proteção</p><h1 className="mt-2 text-[22px] font-black leading-7">Prevenção contra os golpes mais comuns</h1><p className="mt-1 text-sm leading-6 text-muted-foreground">Abra um cartão para ver os sinais, o que fazer e como agir se o golpe já aconteceu.</p></section>
    <Accordion type="single" collapsible className="prevention-list">
      {(Object.entries(preventionScenarios) as Array<[ScenarioKey, (typeof preventionScenarios)[ScenarioKey]]>).map(([key, scenario], index) => {
        const occurrence = scamOccurrence[key];
        return <AccordionItem key={key} value={key} className="prevention-card">
          <AccordionTrigger className="prevention-trigger hover:no-underline">
            <span className={`prevention-icon ${iconTones[index % iconTones.length]}`}><ShieldCheck className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><strong>{scenario.label}</strong><small>{scenario.alerts[0]}.</small><em>Ver detalhes</em></span>
            <span className={`prevention-frequency is-${occurrence.tone}`} aria-label={`Chance estimada de ocorrência: ${occurrence.label}`} title="Frequência geral estimada; não é uma previsão individual.">
              <span className="prevention-frequency-dot" aria-hidden="true" />
              <span className="prevention-frequency-prefix">Chance: </span>{occurrence.label}
            </span>
          </AccordionTrigger>
          <AccordionContent className="prevention-content">
            <PreventionDetail title="Sinais de alerta" tone="warning" items={scenario.alerts} />
            <PreventionDetail title="O que fazer" tone="action" items={scenario.actions} />
            <PreventionDetail title="Se já enviou dinheiro ou dados" tone="after" items={scenario.after} />
          </AccordionContent>
        </AccordionItem>;
      })}
    </Accordion>
    <aside className="codeword-tip"><strong>Regra de ouro:</strong> pare, confirme por outro canal e só depois tome uma decisão.</aside>
  </div>;
}

function PreventionDetail({ title, tone, items }: { title: string; tone: "warning" | "action" | "after"; items: string[] }) {
  return <section className={`prevention-detail prevention-detail-${tone}`}><h2>{title}</h2><ul>{items.map((item) => <li key={item}><span /><p>{item}</p></li>)}</ul></section>;
}

function SecurityAssessment({ currentScore, onComplete, onClose }: { currentScore: number; onComplete: (score: number) => void; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AssessmentAnswer>>({});
  const question = assessmentQuestions[step];
  const selected = answers[question.id];
  const progress = Math.round(((step + 1) / assessmentQuestions.length) * 100);

  const finish = () => {
    const total = assessmentQuestions.reduce((sum, item) => sum + (answers[item.id] ?? 0), 0);
    const nextScore = Math.round((total / (assessmentQuestions.length * 2)) * 100);
    localStorage.setItem(scopedStorageKey(ASSESSMENT_KEY), JSON.stringify({ answers, completedAt: new Date().toISOString() }));
    onComplete(nextScore);
  };

  return <section className="assessment-card" aria-label="Avaliação de segurança">
    <div className="assessment-heading">
      <div><p className="section-eyebrow">Novo teste</p><h3 className="mt-1 font-extrabold">Avaliação de autocuidado</h3></div>
      <button type="button" className="round-action" onClick={onClose} aria-label="Fechar avaliação"><X className="h-4 w-4" /></button>
    </div>
    <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground"><span>Pergunta {step + 1} de {assessmentQuestions.length}</span><span>{progress}% concluído</span></div>
    <Progress value={progress} className="assessment-progress mt-2 h-2 bg-muted [&>div]:bg-gradient-to-r [&>div]:from-emerald-400 [&>div]:to-sky-400" />
    <div className="assessment-question">
      <h4>{question.question}</h4>
      <p>{question.hint}</p>
    </div>
    <div className="assessment-options">
      {assessmentChoices.map((choice) => <button key={choice.value} type="button" className={`assessment-option ${selected === choice.value ? "is-selected" : ""}`} aria-pressed={selected === choice.value} onClick={() => setAnswers((current) => ({ ...current, [question.id]: choice.value }))}><span className="assessment-radio">{selected === choice.value && <Check className="h-3.5 w-3.5" />}</span><span><strong>{choice.label}</strong><small>{choice.description}</small></span></button>)}
    </div>
    <div className="assessment-actions">
      <Button type="button" variant="outline" className="rounded-xl bg-transparent" disabled={step === 0} onClick={() => setStep((value) => Math.max(0, value - 1))}><ChevronLeft className="h-4 w-4" />Voltar</Button>
      {step < assessmentQuestions.length - 1 ? <Button type="button" className="gradient-button rounded-xl text-white" disabled={selected === undefined} onClick={() => setStep((value) => value + 1)}>Próxima<ChevronRight className="h-4 w-4" /></Button> : <Button type="button" className="gradient-button rounded-xl text-white" disabled={selected === undefined} onClick={finish}>Concluir e atualizar</Button>}
    </div>
    <p className="mt-4 text-center text-[11px] leading-5 text-muted-foreground">Sua pontuação atual é {currentScore}%. Ela será substituída ao concluir este teste.</p>
  </section>;
}

function conclusionForHistory(item: HistoryEntry) {
  return item.mode === "ia"
    ? item.result.level === "alto" ? "Muitos indícios" : item.result.level === "atencao" ? "Requer verificação" : "Poucos indícios"
    : verdictForRisk(item.result.level).label;
}

function AnalysisDataTable({ items, onDelete, onClear }: { items: HistoryEntry[]; onDelete: (id: string) => void; onClear: () => void }) {
  const [query, setQuery] = useState("");
  const [risk, setRisk] = useState<"todos" | RiskLevel>("todos");
  const [kind, setKind] = useState<"todos" | AnalysisKind>("todos");
  const [sort, setSort] = useState<"recentes" | "maior" | "menor">("recentes");
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    const next = items.filter((item) => {
      const matchesQuery = !normalized || `${item.label} ${kindInfo[item.kind].title} ${item.mode === "ia" ? "análise de ia" : "análise de golpes"} ${riskVisual[item.result.level].label} ${conclusionForHistory(item)}`.toLocaleLowerCase("pt-BR").includes(normalized);
      return matchesQuery && (risk === "todos" || item.result.level === risk) && (kind === "todos" || item.kind === kind);
    });
    return [...next].sort((a, b) => {
      if (sort === "maior") return b.result.score - a.result.score;
      if (sort === "menor") return a.result.score - b.result.score;
      return new Date(b.result.analyzedAt).getTime() - new Date(a.result.analyzedAt).getTime();
    });
  }, [items, query, risk, kind, sort]);

  const selectedItem = items.find((item) => item.id === openId);
  const exportCsv = () => {
    const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
    const rows = [
      ["Data", "Objetivo", "Tipo", "Conteúdo", "Conclusão", "Pontuação", "Confiança"],
      ...filtered.map((item) => [formatHistoryDate(item.result.analyzedAt), item.mode === "ia" ? "Análise de IA" : "Análise de golpes", item.kind, item.label, conclusionForHistory(item), item.result.score, item.result.confidence]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(escape).join(";")).join("\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `escudoia-analises-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return <section className="clean-card data-card p-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><GradientIcon size="sm"><Table2 className="h-4 w-4" /></GradientIcon><div><h2 className="font-extrabold">Tabela de dados</h2><p className="mt-0.5 text-xs text-muted-foreground">Pesquise, filtre e abra cada análise</p></div></div><div className="flex gap-2">{items.length > 0 && <button type="button" className="table-toolbar-button" onClick={exportCsv} disabled={filtered.length === 0}><Download className="h-4 w-4" />Exportar</button>}{items.length > 0 && <button type="button" className="table-toolbar-button is-danger" onClick={onClear}><Trash2 className="h-4 w-4" />Limpar</button>}</div></div>
    <div className="data-toolbar mt-5">
      <label className="data-search"><Search className="h-4 w-4" /><Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar conteúdo..." aria-label="Buscar na tabela" /></label>
      <label><Filter className="h-4 w-4" /><select value={risk} onChange={(event) => setRisk(event.target.value as "todos" | RiskLevel)} aria-label="Filtrar por risco"><option value="todos">Todos os riscos</option><option value="alto">Alto</option><option value="atencao">Atenção</option><option value="baixo">Baixo</option></select></label>
      <label><Filter className="h-4 w-4" /><select value={kind} onChange={(event) => setKind(event.target.value as "todos" | AnalysisKind)} aria-label="Filtrar por tipo"><option value="todos">Todos os tipos</option>{analysisKinds.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      <label><ChevronDown className="h-4 w-4" /><select value={sort} onChange={(event) => setSort(event.target.value as "recentes" | "maior" | "menor")} aria-label="Ordenar tabela"><option value="recentes">Mais recentes</option><option value="maior">Maior risco</option><option value="menor">Menor risco</option></select></label>
    </div>
    {items.length === 0 ? <div className="table-empty"><ScanLine className="h-6 w-6" /><strong>Nenhuma análise salva</strong><span>Os próximos resultados aparecerão aqui automaticamente.</span></div> : filtered.length === 0 ? <div className="table-empty"><Search className="h-6 w-6" /><strong>Nenhum resultado para esses filtros</strong><button type="button" onClick={() => { setQuery(""); setRisk("todos"); setKind("todos"); }}>Limpar filtros</button></div> : <div className="data-table-wrap mt-4"><table className="data-table"><thead><tr><th>Data</th><th>Tipo</th><th>Conteúdo</th><th>Conclusão</th><th>Pontos</th><th><span className="sr-only">Ações</span></th></tr></thead><tbody>{filtered.map((item) => { const Icon = kindInfo[item.kind].icon; return <tr key={item.id}><td>{formatHistoryDate(item.result.analyzedAt)}</td><td><span className="table-kind"><Icon className="h-3.5 w-3.5" />{analysisKinds.find((entry) => entry.value === item.kind)?.label}{item.mode === "ia" ? " · IA" : ""}</span></td><td><span className="table-label" title={item.label}>{item.label}</span></td><td><span className={`risk-pill ${riskVisual[item.result.level].badge}`}>{conclusionForHistory(item)}</span></td><td><strong>{item.result.score}</strong>/100</td><td><span className="table-actions"><button type="button" aria-label={`Ver detalhes de ${item.label}`} aria-expanded={openId === item.id} onClick={() => setOpenId((current) => current === item.id ? null : item.id)}><Eye className="h-4 w-4" /></button><button type="button" aria-label={`Excluir ${item.label}`} onClick={() => onDelete(item.id)}><Trash2 className="h-4 w-4" /></button></span></td></tr>; })}</tbody></table></div>}
    {selectedItem && <div className="data-detail mt-5"><div className="mb-3 flex items-center justify-between gap-3"><p className="text-sm font-extrabold">Detalhes da análise selecionada</p><button type="button" className="round-action" onClick={() => setOpenId(null)} aria-label="Fechar detalhes"><X className="h-4 w-4" /></button></div><ResultCard result={selectedItem.result} source={selectedItem.source} mode={selectedItem.mode ?? "golpes"} /></div>}
  </section>;
}

function ProfileView({
  themeMode,
  onTheme,
  historyItems,
  onClearHistory,
  onDeleteHistory,
  score,
  onScoreChange,
  user,
  onUpdateName,
  onSignOut,
  signingOut,
}: {
  themeMode: ThemeMode;
  onTheme: (next: ThemeMode) => void;
  historyItems: HistoryEntry[];
  onClearHistory: () => void;
  onDeleteHistory: (id: string) => void;
  score: number;
  onScoreChange: (score: number) => void;
  user: EscudoIAUser;
  onUpdateName: (name: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  signingOut: boolean;
}) {
  const [showAssessment, setShowAssessment] = useState(false);
  const [assessmentVersion, setAssessmentVersion] = useState(0);
  const [savedMessage, setSavedMessage] = useState("");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.displayName);
  const [savingName, setSavingName] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [alerts, setAlerts] = useState(true);
  const [onDevice, setOnDevice] = useState(true);
  const alertCount = historyItems.filter((item) => item.result.level !== "baixo").length;
  const scoreLabel = score >= 80 ? "Ótimo" : score >= 60 ? "Bom" : score >= 40 ? "Atenção" : "Prioridade";

  useEffect(() => setName(user.displayName), [user.displayName]);

  const startAssessment = () => {
    setSavedMessage("");
    setAssessmentVersion((value) => value + 1);
    setShowAssessment(true);
  };
  const completeAssessment = (nextScore: number) => {
    onScoreChange(nextScore);
    setShowAssessment(false);
    setSavedMessage(`Pontuação atualizada para ${nextScore}%.`);
  };

  const saveName = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setProfileError("Digite um nome com pelo menos 2 caracteres.");
      return;
    }
    setSavingName(true);
    setProfileError("");
    try {
      await onUpdateName(trimmed);
      setEditing(false);
    } catch (caught) {
      setProfileError(caught instanceof Error ? caught.message : "Não foi possível salvar o nome.");
    } finally {
      setSavingName(false);
    }
  };

  return <div className="space-y-5">
    <section><p className="section-eyebrow">Minha conta</p><h1 className="mt-2 text-[22px] font-black leading-7">Perfil e segurança</h1></section>
    <section className="profile-card">
      <div className="profile-card-gradient" />
      <div className="flex items-center gap-4 p-5 sm:p-6">
        <div className="profile-avatar">{accountInitials(user.displayName, user.email)}</div>
        <div className="min-w-0 flex-1">
          {editing
            ? <Input value={name} onChange={(event) => setName(event.target.value)} className="h-10 rounded-xl bg-background" maxLength={80} autoFocus />
            : <h2 className="truncate text-lg font-black">{user.displayName}</h2>}
          <p className="mt-1 text-sm text-muted-foreground" title={user.email}>{maskedEmail(user.email)}</p>
          <span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${user.emailConfirmed ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200" : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200"}`}>
            {user.emailConfirmed ? <CheckCircle2 className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
            {user.emailConfirmed ? "E-mail confirmado" : "Confirme seu e-mail"}
          </span>
        </div>
        <button
          type="button"
          className="header-icon"
          onClick={() => editing ? void saveName() : setEditing(true)}
          disabled={savingName}
          aria-label={editing ? "Salvar nome" : "Editar nome"}
        >
          {savingName ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? <Check className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
        </button>
      </div>
      {profileError && <p className="profile-inline-error">{profileError}</p>}
      <div className="profile-stats"><div><strong>{historyItems.length}</strong><span>análises realizadas</span></div><div><strong>{alertCount}</strong><span>alertas encontrados</span></div><div><strong>{score}%</strong><span>autocuidado digital</span></div></div>
    </section>
    <section className="clean-card p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="font-extrabold">Quanto você se cuida</h2><span className="soft-chip">{scoreLabel}</span></div><Progress value={score} className="profile-progress mt-5 h-2.5 bg-muted [&>div]:bg-gradient-to-r [&>div]:from-emerald-400 [&>div]:via-sky-300 [&>div]:to-violet-400" /><p className="mt-3 text-xs leading-5 text-muted-foreground">Este é o resultado do teste mais recente. Ao concluir outro teste, ele muda em todas as telas.</p>{savedMessage && <p className="score-saved-message mt-3"><CheckCircle2 className="h-4 w-4" />{savedMessage}</p>}</section>
    <LowProtectionAlert score={score} onReview={startAssessment} />
    <section className="priority-card"><div className="flex items-center justify-between"><h2 className="font-extrabold">Prioridades de melhoria</h2><span className="text-xs text-muted-foreground">Plano pessoal</span></div><ul className="mt-4 space-y-3 text-sm text-muted-foreground"><li className="flex gap-2.5"><ChevronRight className="h-4 w-4 text-sky-400" /><span>Confirmar pedidos de dinheiro por um canal conhecido.</span></li><li className="flex gap-2.5"><ChevronRight className="h-4 w-4 text-sky-400" /><span>Verificar links e remetentes antes de abrir.</span></li><li className="flex gap-2.5"><ChevronRight className="h-4 w-4 text-sky-400" /><span>Usar confirmação em duas etapas e alertas bancários.</span></li></ul><Button type="button" variant="outline" className="mt-5 h-10 w-full rounded-2xl bg-transparent" onClick={startAssessment}><RotateCcw className="h-4 w-4" />Refazer avaliação de segurança</Button>{showAssessment && <SecurityAssessment key={assessmentVersion} currentScore={score} onComplete={completeAssessment} onClose={() => setShowAssessment(false)} />}</section>
    <AnalysisDataTable items={historyItems} onDelete={onDeleteHistory} onClear={onClearHistory} />
    <section className="clean-card p-5 sm:p-6"><h2 className="font-extrabold">Preferências da conta</h2><PreferenceRow title="Alertas de segurança" description="Receber avisos e novas orientações"><Switch checked={alerts} onCheckedChange={setAlerts} /></PreferenceRow><PreferenceRow title="Análise no aparelho" description="Priorizar privacidade quando disponível"><Switch checked={onDevice} onCheckedChange={setOnDevice} /></PreferenceRow><div className="appearance-preference"><div><p className="text-sm font-semibold">Aparência</p><p className="mt-0.5 text-xs text-muted-foreground">Escolha o modo do aplicativo</p></div><div className="appearance-segmented" role="group" aria-label="Aparência do aplicativo"><button type="button" className={themeMode === "light" ? "is-active" : ""} aria-pressed={themeMode === "light"} onClick={() => onTheme("light")}><Sun className="h-4 w-4" />Claro</button><button type="button" className={themeMode === "dark" ? "is-active" : ""} aria-pressed={themeMode === "dark"} onClick={() => onTheme("dark")}><Moon className="h-4 w-4" />Escuro</button><button type="button" className={themeMode === "auto" ? "is-active" : ""} aria-pressed={themeMode === "auto"} onClick={() => onTheme("auto")}><Monitor className="h-4 w-4" />Auto</button></div></div><PreferenceRow title="Sessão protegida" description="Autenticação gerenciada pelo Supabase"><span className="verified-chip"><ShieldCheck className="h-3 w-3" />Ativa</span></PreferenceRow></section>
    <div className="space-y-3"><Button type="button" variant="outline" className="h-11 w-full rounded-2xl bg-transparent" onClick={() => setEditing(true)}>Editar nome da conta</Button><Button type="button" variant="outline" className="h-11 w-full rounded-2xl bg-transparent" onClick={() => alert("Seu histórico, sua pontuação e suas conversas ficam separados por conta neste navegador. A sessão é protegida pelo Supabase.")}>Privacidade e segurança</Button><Button type="button" variant="ghost" className="h-11 w-full rounded-2xl text-rose-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/20" onClick={() => void onSignOut()} disabled={signingOut}>{signingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}{signingOut ? "Saindo..." : "Sair da conta"}</Button></div>
  </div>;
}

function PreferenceRow({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <div className="preference-row"><div><p className="text-sm font-semibold">{title}</p><p className="mt-0.5 text-xs text-muted-foreground">{description}</p></div><div className="shrink-0">{children}</div></div>;
}

function fallbackChatReply(message: string) {
  const result = analyzeText(message);
  const verdict = verdictForRisk(result.level);
  if (/^(oi|olá|ola|opa)/i.test(message.trim())) return "Olá! 👋 Pode me contar o que aconteceu ou colar uma mensagem suspeita para eu verificar.";
  if (result.evidence.length) return `Conclusão da IA: ${verdict.label} (${result.score}/100).${result.fraudType ? ` Tipo provável: ${result.fraudType}.` : ""} ${verdict.detail} Os principais sinais são: ${result.evidence.slice(0, 3).map((item) => item.label).join(", ")}.`;
  return "Posso ajudar com golpes de WhatsApp, Pix, links, bancos, promoções, vagas falsas e deepfakes. Conte mais detalhes para eu orientar você.";
}

function ChatView({ onBack }: { onBack: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialChat);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = JSON.parse(localStorage.getItem(scopedStorageKey(CHAT_KEY)) ?? "[]") as ChatMessage[];
        if (Array.isArray(stored) && stored.length) setMessages(stored.slice(-40));
      } catch {
        setMessages(initialChat);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); if (messages.length) localStorage.setItem(scopedStorageKey(CHAT_KEY), JSON.stringify(messages.slice(-40))); }, [messages, loading]);
  const reset = () => { setMessages(initialChat); localStorage.setItem(scopedStorageKey(CHAT_KEY), JSON.stringify(initialChat)); setInput(""); };

  const sendMessage = async (preset?: string) => {
    const value = (preset ?? input).trim();
    if (!value || loading) return;
    setMessages((current) => [...current, { id: makeId(), role: "user", content: value }]);
    setInput("");
    setLoading(true);
    let reply = "";
    try {
      const foundUrl = value.match(/https?:\/\/[^\s<>"]+/i)?.[0];
      if (foundUrl) {
        const response = await fetch("/api/analyze-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: foundUrl }) });
        const body = (await response.json()) as { result?: AnalysisResult; source?: SourceInfo; error?: string };
        if (!response.ok || !body.result) throw new Error(body.error || "A página não respondeu.");
        const result = body.result;
        const verdict = verdictForRisk(result.level);
        const signs = result.evidence.length ? result.evidence.slice(0, 4).map((item) => `• ${item.label}`).join("\n") : "• Nenhum sinal forte foi reconhecido automaticamente.";
        reply = `Consegui abrir ${body.source?.hostname || "o link"}.\n\nConclusão da IA: ${verdict.label} (${result.score}/100).${result.fraudType ? `\nTipo provável: ${result.fraudType}.` : ""}\n${verdict.detail}\n\nSinais observados:\n${signs}\n\n${result.recommendations.slice(0, 2).join(" ")}`;
        saveHistory({ id: makeId(), kind: "link", label: body.source?.hostname || foundUrl, result, source: body.source });
      } else {
        const response = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: value }) });
        const body = (await response.json()) as { reply?: string; error?: string };
        if (!response.ok || !body.reply) throw new Error(body.error || "Resposta indisponível.");
        reply = body.reply;
      }
    } catch (caught) {
      const specific = caught instanceof Error ? caught.message : "";
      reply = specific && /link|página|site|domínio|endereço|tempo/i.test(specific) ? `Não consegui abrir esse endereço agora: ${specific} Você pode tentar novamente ou colar aqui o texto exibido na página para eu analisar.` : fallbackChatReply(value);
    } finally {
      setLoading(false);
    }
    setMessages((current) => [...current, { id: makeId(), role: "assistant", content: reply }]);
  };

  return <div className="chat-view"><div className="chat-heading"><button type="button" className="round-action" onClick={onBack} aria-label="Voltar"><ArrowLeft className="h-5 w-5" /></button><div className="min-w-0 flex-1"><h1 className="text-[22px] font-black leading-7">Assistente de IA</h1><p className="text-sm text-muted-foreground">Tire dúvidas sobre golpes e proteção</p></div><button type="button" className="round-action" onClick={reset} aria-label="Limpar conversa"><RotateCcw className="h-4 w-4" /></button><button type="button" className="round-action" onClick={reset} aria-label="Nova conversa"><Plus className="h-5 w-5" /></button></div><section className="chat-panel"><div className="chat-messages" aria-live="polite">{messages.map((message) => <div key={message.id} className={`chat-line ${message.role === "user" ? "chat-line-user" : ""}`}>{message.role === "assistant" && <GradientIcon size="md"><Bot className="h-5 w-5" /></GradientIcon>}<div className={`chat-bubble ${message.role === "user" ? "chat-bubble-user" : "chat-bubble-assistant"}`}>{message.content}</div></div>)}{loading && <div className="chat-line"><GradientIcon size="md"><Bot className="h-5 w-5" /></GradientIcon><div className="chat-bubble chat-bubble-assistant typing"><span /><span /><span /></div></div>}<div ref={endRef} /></div>{messages.length === 1 && <div className="chat-suggestions">{["Recebi um pedido de Pix", "Como verificar um link?", "O que é voz clonada?"].map((suggestion) => <button key={suggestion} type="button" onClick={() => void sendMessage(suggestion)}>{suggestion}</button>)}</div>}<form className="chat-composer" onSubmit={(event) => { event.preventDefault(); void sendMessage(); }}><Input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Digite sua pergunta..." className="h-11 flex-1 rounded-2xl border-0 bg-transparent px-3 shadow-none focus-visible:ring-0" maxLength={6000} /><Button type="submit" size="icon" className="gradient-button h-11 w-11 shrink-0 rounded-xl text-white" disabled={!input.trim() || loading} aria-label="Enviar mensagem"><Send className="h-4 w-4" /></Button></form></section></div>;
}

export default function EscudoIAApp({ user }: { user: EscudoIAUser }) {
  const router = useRouter();
  setActiveStorageScope(user.id);
  const [view, setView] = useState<View>("inicio");
  const [lastMainView, setLastMainView] = useState<MainView>("inicio");
  const [analysisKind, setAnalysisKind] = useState<AnalysisKind>("imagem");
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [dark, setDark] = useState(false);
  const [historyItems, setHistoryItems] = useState<HistoryEntry[]>([]);
  const [securityScore, setSecurityScore] = useState(DEFAULT_SCORE);
  const [notice, setNotice] = useState("");
  const [account, setAccount] = useState(user);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const refresh = () => setHistoryItems(readHistory());
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const resolveTheme = (mode: ThemeMode) => mode === "auto" ? media.matches : mode === "dark";
    const timer = window.setTimeout(() => {
      migrateLegacyStorage();
      const stored = localStorage.getItem(THEME_KEY);
      const mode: ThemeMode = stored === "dark" || stored === "auto" ? stored : "light";
      const useDark = resolveTheme(mode);
      setThemeMode(mode);
      setDark(useDark);
      document.documentElement.classList.toggle("dark", useDark);
      setSecurityScore(readSecurityScore());
      refresh();
    }, 0);
    const followSystemTheme = () => {
      if (localStorage.getItem(THEME_KEY) !== "auto") return;
      setDark(media.matches);
      document.documentElement.classList.toggle("dark", media.matches);
    };
    media.addEventListener("change", followSystemTheme);
    window.addEventListener("escudoia-history", refresh);
    return () => {
      window.clearTimeout(timer);
      media.removeEventListener("change", followSystemTheme);
      window.removeEventListener("escudoia-history", refresh);
    };
  }, []);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 3200); return () => window.clearTimeout(timer); }, [notice]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const registerServiceWorker = () => { void navigator.serviceWorker.register("/sw.js").catch(() => undefined); };
    if (document.readyState === "complete") {
      registerServiceWorker();
      return;
    }
    window.addEventListener("load", registerServiceWorker, { once: true });
    return () => window.removeEventListener("load", registerServiceWorker);
  }, []);

  const setTheme = (next: ThemeMode) => {
    const resolved = next === "auto" ? window.matchMedia("(prefers-color-scheme: dark)").matches : next === "dark";
    setThemeMode(next);
    setDark(resolved);
    document.documentElement.classList.toggle("dark", resolved);
    localStorage.setItem(THEME_KEY, next);
  };
  const navigate = (next: MainView) => { setView(next); setLastMainView(next); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const openAnalyze = (kind: AnalysisKind) => { setAnalysisKind(kind); navigate("analisar"); };
  const clearHistory = () => { if (!window.confirm("Deseja apagar somente o histórico desta conta neste navegador?")) return; localStorage.removeItem(scopedStorageKey(HISTORY_KEY)); setHistoryItems([]); };
  const deleteHistory = (id: string) => {
    if (!window.confirm("Deseja excluir esta análise da tabela?")) return;
    const next = readHistory().filter((item) => item.id !== id);
    localStorage.setItem(scopedStorageKey(HISTORY_KEY), JSON.stringify(next));
    setHistoryItems(next);
  };
  const updateSecurityScore = (next: number) => {
    const normalized = Math.max(0, Math.min(100, Math.round(next)));
    localStorage.setItem(scopedStorageKey(SCORE_KEY), String(normalized));
    setSecurityScore(normalized);
    setNotice(`Sua pontuação foi atualizada para ${normalized}%.`);
  };
  const updateDisplayName = async (nextName: string) => {
    const trimmed = nextName.trim();
    const supabase = createClient();
    const { data, error } = await supabase.auth.updateUser({ data: { display_name: trimmed } });
    if (error) throw new Error("Não foi possível atualizar o nome. Tente novamente.");
    const savedName = String(data.user.user_metadata?.display_name ?? trimmed);
    setAccount((current) => ({ ...current, displayName: savedName }));
    setNotice("Nome atualizado com segurança.");
  };
  const signOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      router.replace("/login");
      router.refresh();
    } catch {
      setNotice("Não foi possível sair agora. Tente novamente.");
      setSigningOut(false);
    }
  };

  const renderContent = () => {
    if (view === "inicio") return <HomeView onAnalyze={openAnalyze} onReviewSecurity={() => navigate("perfil")} score={securityScore} historyItems={historyItems} userName={account.displayName} />;
    // Não remonte o analisador quando o usuário troca o tipo de conteúdo.
    // O modo (Golpes/IA) pertence à própria aba e precisa permanecer selecionado.
    if (view === "analisar") return <Analyzer initialKind={analysisKind} onKindChange={setAnalysisKind} />;
    if (view === "prevencao") return <PreventionView />;
    if (view === "perfil") return <ProfileView themeMode={themeMode} onTheme={setTheme} historyItems={historyItems} onClearHistory={clearHistory} onDeleteHistory={deleteHistory} score={securityScore} onScoreChange={updateSecurityScore} user={account} onUpdateName={updateDisplayName} onSignOut={signOut} signingOut={signingOut} />;
    return <ChatView onBack={() => navigate(lastMainView)} />;
  };

  return <div className="site-canvas"><div className="app-shell"><Header dark={dark} initials={accountInitials(account.displayName, account.email)} onTheme={() => setTheme(dark ? "light" : "dark")} onNotify={() => setNotice("Seus alertas de segurança estão ativados.")} onProfile={() => navigate("perfil")} />{notice && <div className="notice-toast"><CheckCircle2 className="h-4 w-4" />{notice}<button type="button" onClick={() => setNotice("")} aria-label="Fechar"><X className="h-3.5 w-3.5" /></button></div>}<main className={`app-main ${view === "chat" ? "app-main-chat" : ""}`}>{renderContent()}</main><button type="button" className="chat-fab" onClick={() => { if (view !== "chat") { setLastMainView(view as MainView); setView("chat"); window.scrollTo({ top: 0, behavior: "smooth" }); } }} aria-label="Abrir assistente de segurança"><MessageCircle className="h-6 w-6" /></button><BottomNavigation view={view} onNavigate={navigate} /></div></div>;
}
