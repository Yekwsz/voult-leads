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

export const CANAIS = ["whatsapp", "instagram", "email"] as const;
export type CanalId = (typeof CANAIS)[number];

export const CANAL_LABEL: Record<CanalId, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  email: "E-mail",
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
  email?: EstadoCanal & { endereco: string };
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
  /// Publicado pelo próprio negócio, nas etiquetas do OSM ou no site dele.
  /// Nunca deduzido a partir do domínio — ver src/lib/email.ts.
  email: string | null;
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
  /// Id da linha em `leads`, no banco. Nulo apenas em dado de demonstração,
  /// que de propósito não é gravado.
  id: string | null;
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
  /// Só o e-mail usa. Aceita as mesmas variáveis do corpo, e afirma um fato
  /// que o diagnóstico mediu: assunto que diz algo concreto sobre o negócio
  /// abre mais que "Proposta comercial", e é verdade.
  assunto?: string;
};

/// Objetivo da busca: prioriza quem tem o canal que o usuário pretende usar.
export type AlvoBusca = "whatsapp" | "instagram" | "ambos" | "qualquer";

/// ══════════════════════════════════════════════════════════════
///  PREFERÊNCIAS DA CONTA
/// ══════════════════════════════════════════════════════════════
///
/// Isto vive na tabela `perfis`, uma linha por usuário, e não no
/// navegador. Trocar de computador mantém tudo; duas pessoas no mesmo
/// computador não herdam a configuração uma da outra.

export type Config = {
  /// Nome que assina as mensagens.
  remetente: string;

  // ── Quem usa a ferramenta ───────────────────────────────────
  //
  // Decisão de 2026-09-02: o motor de busca serve a qualquer um que
  // prospecte empresa local, e não só a quem vende site. Gestor de
  // tráfego, designer, social media e agência usam a mesma lista e
  // precisam de outra mensagem.
  //
  // Estes três campos são o que muda o texto sem trocar o motor. Ficam
  // vazios por padrão, e o texto genérico cobre quem não preencheu:
  // exigir cadastro completo antes do primeiro uso é o jeito mais rápido
  // de alguém desistir na tela de entrada.

  /// Nome que assina no lugar do pessoal. Vazio usa `remetente`.
  empresa: string;
  /// O que a pessoa faz, em uma linha: "criação de sites", "gestão de
  /// tráfego". Entra na mensagem e decide quais modelos são sugeridos.
  profissao: string;
  /// A descrição do serviço, na voz dela. Entra no corpo da mensagem.
  servico: string;
  /// Número do próprio usuário. Ver a nota em Canais: não existe OAuth de
  /// WhatsApp pessoal, o "conectar" aqui é cadastrar e validar.
  whatsappProprio: string;
  /// Preenchido pelo retorno do OAuth do Instagram, nunca digitado à mão.
  instagramUsername: string | null;
  canalPreferido: CanalId | "perguntar";
  /// Modelos editados pelo usuário, por id. Vazio usa o texto padrão.
  modelosCustomizados: Record<string, string>;

  // ── Acessibilidade ──────────────────────────────────────────
  //
  // Escolha explícita, não detecção automática. Uma ferramenta usada por
  // horas seguidas precisa de interruptor que a pessoa controle, e não de
  // um palpite do sistema sobre o que ela precisa.
  //
  // A cor da marca não é ajustável de propósito: contraste e tamanho
  // resolvem leitura, e deixar trocar o laranja desmancharia a identidade.
  tamanhoTexto: TamanhoTexto;
  contrasteAlto: boolean;
  /// Desliga as entradas animadas e a pastilha deslizante das abas.
  reduzirMovimento: boolean;
  /// A sobreposição com a marca durante a busca. Ligada, ela cobre a tela
  /// com o fundo desfocado; desligada, a busca roda com um aviso discreto
  /// e a lista fica visível o tempo todo.
  ///
  /// Separado de `reduzirMovimento` de propósito: uma coisa é não suportar
  /// movimento, outra é não gostar de tela cheia na frente. Assim as
  /// quatro combinações existem.
  mostrarCarregamento: boolean;
};

export const TAMANHOS_TEXTO = ["normal", "grande", "maior"] as const;
export type TamanhoTexto = (typeof TAMANHOS_TEXTO)[number];

export const CONFIG_VAZIA: Config = {
  remetente: "",
  empresa: "",
  profissao: "",
  servico: "",
  whatsappProprio: "",
  instagramUsername: null,
  canalPreferido: "perguntar",
  modelosCustomizados: {},
  tamanhoTexto: "normal",
  contrasteAlto: false,
  reduzirMovimento: false,
  // Nasce ligada: é o comportamento que ele pediu. Quem não gostar
  // desliga uma vez, nas Configurações, e fica desligado.
  mostrarCarregamento: true,
};

/// A última busca também é da conta, e não do aparelho: quem trabalha
/// sempre na mesma cidade não redigita cidade e estado a cada sessão.
export type Busca = {
  cidade: string;
  uf: string;
  nichos: string[];
  quantidade: number;
  alvo: AlvoBusca;
};

export const BUSCA_VAZIA: Busca = {
  cidade: "",
  uf: "",
  nichos: [],
  quantidade: 20,
  alvo: "qualquer",
};
