import { segmentoDoLead } from "./nichos";
import { nomeCurto } from "./nome-curto";
import type { Negocio } from "./tipos";
import { formatarTelefone } from "./whatsapp";

/// ══════════════════════════════════════════════════════════════
///  A PRÉVIA DO SITE, COM O QUE O APP JÁ SABE DO LEAD
/// ══════════════════════════════════════════════════════════════
///
///  O que fez a Banana Verde responder foi ver algo pronto: a repaginada
///  do site, mandada em vídeo em 23/09/2026 (Obsidian, doc 06). Aquela foi
///  feita à mão, em horas. Esta é a versão rápida, para quem acabou de
///  responder: uma página no formato de celular, com o nome, o ramo, a
///  cidade, o telefone e o endereço do negócio, pronta para gravar a tela
///  e mandar.
///
///  Só entra o que é verdade sobre o lead. As seções descrevem o que o
///  site TERIA (cardápio, agendamento, como chegar), nunca um serviço que
///  o negócio talvez não faça. A nota do Google só aparece quando existe:
///  a busca por mapa aberto não traz nota, então ele pode digitar a que
///  viu no Google.

export type Familia = "consultorio" | "beleza" | "comida" | "loja" | "servico";

const FAMILIA_DO_RAMO: Record<string, Familia> = {
  Odontologia: "consultorio",
  "Medicina e clínicas": "consultorio",
  "Cirurgia plástica": "consultorio",
  "Psicologia e terapia": "consultorio",
  Fisioterapia: "consultorio",
  Nutrição: "consultorio",
  "Veterinária e pet": "consultorio",
  "Estética e beleza": "beleza",
  "Salão e cabeleireiro": "beleza",
  Barbearia: "beleza",
  Tatuagem: "beleza",
  Restaurante: "comida",
  "Cafeteria e confeitaria": "comida",
  Padaria: "comida",
  Lanchonete: "comida",
  "Eventos e buffet": "comida",
  "Joalheria e relojoaria": "loja",
  "Moda e vestuário": "loja",
  Calçados: "loja",
  "Móveis e decoração": "loja",
  "Material de construção": "loja",
  "Pisos e revestimentos": "loja",
  "Floricultura e paisagismo": "loja",
  Ótica: "loja",
  "Farmácia e manipulação": "loja",
};

export type Paleta = { fundo: string; tinta: string; suave: string; acento: string; sobreAcento: string };

export const PALETA: Record<Familia, Paleta> = {
  consultorio: { fundo: "#F4FAF9", tinta: "#0E2A2B", suave: "#DDEFEC", acento: "#1B9C8F", sobreAcento: "#FFFFFF" },
  beleza: { fundo: "#FBF6F3", tinta: "#2A1C1F", suave: "#F3E1E6", acento: "#C2527A", sobreAcento: "#FFFFFF" },
  comida: { fundo: "#FFF8F0", tinta: "#2B1A0E", suave: "#FBE3CC", acento: "#D9621F", sobreAcento: "#FFFFFF" },
  loja: { fundo: "#F7F7F5", tinta: "#1B1B1F", suave: "#E4E7F7", acento: "#3D5AFE", sobreAcento: "#FFFFFF" },
  servico: { fundo: "#F5F7FA", tinta: "#0F1B2D", suave: "#E6EBF2", acento: "#E39A12", sobreAcento: "#0F1B2D" },
};

export type Secao = { titulo: string; texto: string };

const SECOES: Record<Familia, Secao[]> = {
  consultorio: [
    { titulo: "Primeira consulta", texto: "Como funciona o primeiro atendimento, explicado antes de a pessoa chegar." },
    { titulo: "Tratamentos", texto: "Cada tratamento com uma página própria, para ser encontrado no Google." },
    { titulo: "Agendamento", texto: "Um toque abre o WhatsApp com a mensagem pronta para marcar." },
  ],
  beleza: [
    { titulo: "Serviços", texto: "Os serviços com fotos do trabalho de vocês." },
    { titulo: "Agende seu horário", texto: "Um toque abre o WhatsApp com a mensagem pronta." },
    { titulo: "Antes e depois", texto: "Os resultados que vocês já mostram no Instagram, organizados num lugar só." },
  ],
  comida: [
    { titulo: "Cardápio", texto: "O cardápio completo, com fotos e sempre atualizado." },
    { titulo: "Pedidos pelo WhatsApp", texto: "Um toque abre o WhatsApp com o pedido começado." },
    { titulo: "Horário e endereço", texto: "O horário de hoje e o caminho até vocês, sem procurar." },
  ],
  loja: [
    { titulo: "Produtos", texto: "Os produtos em destaque, com foto e descrição." },
    { titulo: "Fale com a loja", texto: "Um toque abre o WhatsApp com a pergunta sobre o produto." },
    { titulo: "Horário e endereço", texto: "O horário de hoje e o caminho até a loja." },
  ],
  servico: [
    { titulo: "Serviços", texto: "Cada serviço explicado em poucas linhas, com o que está incluído." },
    { titulo: "Orçamento pelo WhatsApp", texto: "Um toque abre o WhatsApp com o pedido de orçamento começado." },
    { titulo: "Quem atende", texto: "A história de vocês, para o cliente saber com quem está falando." },
  ],
};

const CTA: Record<Familia, string> = {
  consultorio: "Agendar pelo WhatsApp",
  beleza: "Agendar horário",
  comida: "Pedir pelo WhatsApp",
  loja: "Chamar a loja",
  servico: "Pedir orçamento",
};

export type Previa = {
  familia: Familia;
  paleta: Paleta;
  nome: string;
  inicial: string;
  /// "Odontologia em Canoas". Nula quando não se sabe nem o ramo nem a cidade.
  linha: string | null;
  cta: string;
  telefone: string | null;
  endereco: string | null;
  cidadeUf: string | null;
  nota: { valor: string; avaliacoes: string } | null;
  secoes: Secao[];
  rodape: string;
};

type DadosDoNegocio = Pick<Negocio, "nome" | "categoria" | "cidade" | "uf" | "telefone" | "endereco" | "nota" | "totalAvaliacoes">;

const decimal1 = (n: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);
const inteiro = (n: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(Math.round(n));

export function familiaDoLead(categoria: string | null | undefined): Familia {
  const rotulo = segmentoDoLead(categoria)?.rotulo;
  return (rotulo && FAMILIA_DO_RAMO[rotulo]) || "servico";
}

export function montarPrevia(
  n: DadosDoNegocio,
  extras: { nota?: number | null; avaliacoes?: number | null; empresa?: string } = {},
): Previa {
  const nome = nomeCurto(n.nome);
  const familia = familiaDoLead(n.categoria);
  const ramo = segmentoDoLead(n.categoria)?.rotulo ?? null;
  const cidade = n.cidade?.trim() || null;
  const uf = n.uf?.trim() || null;

  const nota = extras.nota ?? n.nota;
  const avaliacoes = extras.avaliacoes ?? n.totalAvaliacoes;
  const temNota = typeof nota === "number" && nota > 0 && nota <= 5 && typeof avaliacoes === "number" && avaliacoes > 0;

  const ehVoult = (extras.empresa ?? "").trim().toUpperCase() === "VOULT";

  return {
    familia,
    paleta: PALETA[familia],
    nome,
    inicial: (nome.match(/\p{L}/u)?.[0] ?? "•").toUpperCase(),
    linha: ramo && cidade ? `${ramo} em ${cidade}` : ramo ?? (cidade ? `Em ${cidade}` : null),
    cta: CTA[familia],
    telefone: n.telefone ? formatarTelefone(n.telefone) : null,
    endereco: n.endereco?.trim() || null,
    cidadeUf: cidade ? (uf ? `${cidade}, ${uf}` : cidade) : null,
    nota: temNota ? { valor: decimal1(nota), avaliacoes: inteiro(avaliacoes) } : null,
    secoes: SECOES[familia],
    rodape: ehVoult ? `Prévia feita pela VOULT para a ${nome}. Sem compromisso.` : `Prévia de site para a ${nome}.`,
  };
}
