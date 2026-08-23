export type StatusLead =
  | "novo"
  | "contatado"
  | "respondeu"
  | "em_negociacao"
  | "fechou"
  | "perdeu";

export const STATUS_LABEL: Record<StatusLead, string> = {
  novo: "Novo",
  contatado: "Contatado",
  respondeu: "Respondeu",
  em_negociacao: "Em negociação",
  fechou: "Fechou",
  perdeu: "Perdeu",
};

export type Negocio = {
  placeId: string;
  nome: string;
  endereco: string;
  cidade: string;
  uf: string;
  telefone: string | null;
  site: string | null;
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
  status: StatusLead;
  anotacao: string;
  contatadoEm: string | null;
};

export type ModeloMensagem = {
  id: string;
  titulo: string;
  corpo: string;
  /// Quando definido, este modelo é sugerido automaticamente para leads com este motivo.
  motivo?: Motivo;
};
