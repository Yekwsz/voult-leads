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
  | "perdeu"
  /// Abriu o WhatsApp e o número não tinha nome, foto nem descrição. É um
  /// resultado com nome próprio para poder ser contado por origem.
  | "numero_vazio";

export const STATUS_LABEL: Record<StatusCanal, string> = {
  nao_contatado: "Não contatado",
  contato_iniciado: "Contato iniciado",
  respondeu: "Respondeu",
  em_negociacao: "Em negociação",
  fechou: "Fechou",
  perdeu: "Perdeu",
  numero_vazio: "Número sem perfil",
};

export const STATUS_ORDEM: StatusCanal[] = [
  "nao_contatado",
  "contato_iniciado",
  "respondeu",
  "em_negociacao",
  "fechou",
  "perdeu",
  "numero_vazio",
];

/// ══════════════════════════════════════════════════════════════
///  DE ONDE VEIO O TELEFONE
/// ══════════════════════════════════════════════════════════════
///
///  Medido em 14/09/2026: dos 182 WhatsApps abordados, 158 eram de
///  empresas sem site, com o número vindo só do cadastro no mapa. Eram
///  esses que chegavam sem nome, sem foto e sem descrição.
///
///  A origem diz quanto a própria empresa se comprometeu com o número. O
///  peso de cada uma está em `pesoOrigem`, em src/lib/whatsapp.ts.
export type OrigemTelefone =
  | "whatsapp_site"
  | "whatsapp_mapa"
  | "site"
  | "celular_mapa"
  | "mapa";

/// Número que a própria empresa publicou como WhatsApp. Os outros são
/// telefones que alguém cadastrou, e podem ser de uma pessoa, antigos ou
/// de outra coisa.
export function telefoneConfirmado(origem: OrigemTelefone | null | undefined): boolean {
  return origem === "whatsapp_site" || origem === "whatsapp_mapa";
}

export const ORIGEM_TELEFONE_LABEL: Record<OrigemTelefone, string> = {
  whatsapp_site: "WhatsApp publicado no site da empresa",
  whatsapp_mapa: "WhatsApp informado no cadastro da empresa",
  site: "Telefone publicado no site da empresa",
  celular_mapa: "Celular do cadastro no mapa, sem confirmação",
  mapa: "Telefone do cadastro no mapa, sem confirmação",
};

export type EstadoCanal = {
  status: StatusCanal;
  contatadoEm: string | null;
  /// Quantas mensagens de retorno já foram enviadas depois da primeira.
  retornos?: number;
  /// Quando foi o último retorno. A fila conta os dias a partir daqui.
  ultimoRetornoEm?: string | null;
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
  /// De onde o telefone saiu. Ausente nos negócios gravados antes de
  /// 14/09/2026, quando a origem ainda não era registrada.
  telefoneOrigem?: OrigemTelefone | null;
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
  /// Motivo pelo qual o ICP de hoje descartaria este lead (rede,
  /// instituição). Calculado na leitura, no servidor: os leads gravados
  /// antes dos filtros continuam no banco, e a tela os esconde por padrão.
  foraDoPerfil?: string | null;
};

/// Quantas mensagens saíram de cada tipo de abordagem, e quantas pessoas
/// responderam. "sem_analise" são as mensagens de antes do analista, que
/// servem de comparação.
export type DesempenhoAbordagem = {
  tipo: string;
  enviadas: number;
  /// Qualquer resposta marcada: respondeu, em negociação, fechou, disse não.
  respostas: number;
  /// Em negociação ou fechou.
  interessados: number;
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

/// A camada do lead em `leads_premium`. "padrao" ainda precisa de SITE;
/// "premium" já tem site, e a VOULT vende agenda, atendimento, retorno de
/// clientes, painel de dados e automações.
export type Camada = "padrao" | "premium";

/// Qualquer valor que não seja "premium" cai em "padrao", que é o comportamento
/// de antes da camada existir.
export function camadaDe(valor: string | null | undefined): Camada {
  return valor === "premium" ? "premium" : "padrao";
}
