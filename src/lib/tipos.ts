/// ══════════════════════════════════════════════════════════════
///  MODELO DE CANAIS
/// ══════════════════════════════════════════════════════════════
///
/// Um lead tem N canais de prospecção, cada um com identificador próprio,
/// status próprio e histórico próprio. Contatar pelo WhatsApp não marca o
/// Instagram como contatado — são trilhas separadas.
///
/// Para acrescentar um canal novo (e-mail, LinkedIn): acrescente o id em
/// `CANAIS`, o campo em `CanaisDoLead` e o modelo de mensagem em
/// `modelos-padrao.ts`. Nada mais precisa mudar.

export const CANAIS = ["whatsapp", "instagram"] as const;
export type CanalId = (typeof CANAIS)[number];

export const CANAL_LABEL: Record<CanalId, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
};

export type StatusCanal =
  | "nao_contatado"
  | "contato_iniciado"
  | "respondeu"
  | "em_negociacao"
  | "fechou"
  | "perdeu";

export const STATUS_LABEL: Record<StatusCanal, string> = {
  nao_contatado: "Não contatado",
  contato_iniciado: "Contato iniciado",
  respondeu: "Respondeu",
  em_negociacao: "Em negociação",
  fechou: "Fechou",
  perdeu: "Perdeu",
};

export const STATUS_ORDEM: StatusCanal[] = [
  "nao_contatado",
  "contato_iniciado",
  "respondeu",
  "em_negociacao",
  "fechou",
  "perdeu",
];

export type EstadoCanal = {
  status: StatusCanal;
  contatadoEm: string | null;
};

/// Presente só quando o canal existe para aquele lead. Um lead sem
/// Instagram não tem a chave — nunca um objeto vazio, para a UI não
/// conseguir mostrar botão de canal inexistente por engano.
export type CanaisDoLead = {
  whatsapp?: EstadoCanal & { numero: string };
  instagram?: EstadoCanal & { username: string };
};

export type Negocio = {
  placeId: string;
  nome: string;
  endereco: string;
  cidade: string;
  uf: string;
  telefone: string | null;
  site: string | null;
  /// Extraído do site do próprio negócio. Nenhuma API do Instagram
  /// permite procurar perfil de terceiro — ver src/lib/instagram.ts.
  instagram: string | null;
  nota: number | null;
  totalAvaliacoes: number | null;
  categoria: string;
};

export type Diagnostico = {
  placeId: string;
  alcancavel: boolean;
  tempoCarregamentoMs: number | null;
  temViewport: boolean | null;
  temWhatsapp: boolean | null;
  temTitle: boolean | null;
  temMetaDescription: boolean | null;
  temHttps: boolean | null;
  rodadoEm: string;
  erro?: string;
};

/// O gancho de venda: o problema mais forte que dá pra provar sobre este lead.
export type Motivo =
  | "sem_site"
  | "site_fora_do_ar"
  | "site_lento"
  | "site_sem_mobile"
  | "site_sem_whatsapp"
  | "site_sem_https"
  | "site_sem_seo"
  | "sem_problema_claro";

export type Lead = {
  negocio: Negocio;
  diagnostico: Diagnostico | null;
  canais: CanaisDoLead;
  anotacao: string;
};

export type RegistroHistorico = {
  id: string;
  placeId: string;
  leadNome: string;
  canal: CanalId;
  status: StatusCanal;
  em: string;
};

export type ModeloMensagem = {
  id: string;
  titulo: string;
  corpo: string;
  canal: CanalId;
  /// Quando definido, este modelo é sugerido para leads com este motivo.
  motivo?: Motivo;
};

/// Objetivo da busca: prioriza quem tem o canal que o usuário pretende usar.
export type AlvoBusca = "whatsapp" | "instagram" | "ambos" | "qualquer";
