import { nomeCurto } from "./nome-curto";
import { familiaDoLead } from "./previa";
import { ofertaVigente } from "./retorno";

/// ══════════════════════════════════════════════════════════════
///  A PROPOSTA POR ESCRITO, NO DIA DO SIM
/// ══════════════════════════════════════════════════════════════
///
///  O passo depois do preço no sistema de vendas (Obsidian, doc 06): escopo,
///  prazo e valor fechados, por escrito, antes de começar. Todo texto daqui
///  vem de regra que ele já aprovou: a tabela de preços de 22/08/2026, as
///  garantias do doc 06 e o que o atendimento da VOULT já diz aos clientes
///  (prazo, domínio no nome do cliente, 60 dias de suporte). Nada novo é
///  prometido, e nenhum resultado de venda é garantido.

export type TipoSite = "landing" | "institucional" | "sistema" | "loja";

export const TIPOS: Record<TipoSite, { nome: string; preco: number; prazo: string; itens: string[] }> = {
  landing: {
    nome: "Landing page",
    preco: 2200,
    prazo: "cerca de 1 semana",
    itens: [
      "Uma página feita do zero, sem template, pensada para a pessoa chamar vocês",
      "Textos escritos por nós e revisados por vocês",
      "Botão de WhatsApp com a mensagem já começada",
      "Versão para celular",
    ],
  },
  institucional: {
    nome: "Site institucional",
    preco: 4500,
    prazo: "de 3 a 5 semanas",
    itens: [
      "Site com várias páginas, feito do zero, sem template",
      "Textos escritos por nós e revisados por vocês",
      "Páginas de serviços, sobre, contato e como chegar",
      "Botão de WhatsApp com a mensagem já começada",
      "Versão para celular",
      "Estrutura pronta para o Google ler o site: título, descrição e mapa do site",
    ],
  },
  sistema: {
    nome: "Site institucional com sistema",
    preco: 7500,
    prazo: "até 8 semanas",
    itens: [
      "Tudo o que o site institucional tem",
      "Um sistema definido no escopo, como agendamento ou área do cliente",
    ],
  },
  loja: {
    nome: "Loja virtual enxuta, até 50 produtos",
    preco: 12000,
    prazo: "de 4 a 6 semanas",
    itens: [
      "Loja com carrinho e pagamento, com até 50 produtos cadastrados",
      "Textos e fotos dos produtos organizados por nós",
      "Versão para celular",
    ],
  },
};

/// Saúde e educação entram em R$ 6.000 no institucional (tabela de preços,
/// "setor regulado"): o texto pede mais cuidado. Aqui, a família de
/// consultório da prévia.
export const PRECO_REGULADO = 6000;

export function precoDaTabela(tipo: TipoSite, categoria?: string | null): number {
  if (tipo === "institucional" && familiaDoLead(categoria) === "consultorio") return PRECO_REGULADO;
  return TIPOS[tipo].preco;
}

export type DadosDaProposta = {
  nomeNegocio: string;
  categoria?: string | null;
  tipo: TipoSite;
  /// Preço cheio. Sem ele, vale o da tabela.
  preco?: number | null;
  /// Inclui o valor da manutenção mensal (R$ 250 na tabela).
  manutencao?: boolean;
  remetente: string;
  empresa: string;
  agora?: Date;
};

export type Proposta = {
  titulo: string;
  data: string;
  validade: string;
  tipoNome: string;
  itens: string[];
  precoCheio: number;
  precoFinal: number;
  desconto: { percentual: number; ate: string } | null;
  pagamento: string;
  prazo: string;
  etapas: string[];
  precisamos: string[];
  garantias: string[];
  depois: string[];
  assinatura: string;
  resumoWhatsapp: string;
};

export const reais = (valor: number) =>
  `R$ ${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(Math.round(valor))}`;

/// Data no fuso de Brasília, como "25/09/2026".
const dataBr = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

const valido = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

export function montarProposta(d: DadosDaProposta): Proposta {
  const nome = nomeCurto(d.nomeNegocio);
  const agora = d.agora ?? new Date();
  const tipo = TIPOS[d.tipo];
  const oferta = ofertaVigente(agora);
  const cheio = valido(d.preco) ? d.preco : precoDaTabela(d.tipo, d.categoria);
  const final = oferta ? Math.round(cheio * (1 - oferta.percentual / 100)) : cheio;
  // Com oferta, a proposta vale até o fim dela; sem oferta, 15 dias.
  const validade = oferta
    ? new Date(`${oferta.ate}T12:00:00-03:00`)
    : new Date(agora.getTime() + 15 * 86_400_000);
  const ateOferta = oferta ? `${oferta.ate.slice(8, 10)}/${oferta.ate.slice(5, 7)}` : "";

  return {
    titulo: `Proposta de ${tipo.nome.toLowerCase()} para a ${nome}`,
    data: dataBr(agora),
    validade: dataBr(validade),
    tipoNome: tipo.nome,
    itens: tipo.itens,
    precoCheio: cheio,
    precoFinal: final,
    desconto: oferta ? { percentual: oferta.percentual, ate: ateOferta } : null,
    pagamento: "Metade para começar e metade antes de publicar.",
    prazo: `${tipo.prazo[0].toUpperCase()}${tipo.prazo.slice(1)}, contado a partir do recebimento do material.`,
    etapas: [
      "Começo: recebemos o material e o primeiro pagamento.",
      "Desenvolvimento: vocês acompanham por um link de prévia, sempre atualizado.",
      "Revisão: até três rodadas de ajuste do que foi combinado.",
      "Publicação: com o segundo pagamento, o site vai ao ar e vocês recebem os acessos.",
    ],
    precisamos: ["O logo, se já existir", "Fotos do negócio e do trabalho de vocês", "O acesso ao domínio, se já existir"],
    garantias: [
      "O site abre em menos de 2,5 segundos no celular, medido no PageSpeed do Google, ou a gente corrige sem custo.",
      "Três rodadas de revisão do que foi combinado.",
    ],
    depois: [
      "O domínio e a hospedagem ficam no nome de vocês, e o código é de vocês desde o primeiro dia.",
      "60 dias de suporte incluídos.",
      d.manutencao
        ? "Depois disso, manutenção mensal opcional de R$ 250 por mês, com hospedagem e um relatório de quantas pessoas chamaram vocês pelo site."
        : "Depois disso, manutenção mensal opcional.",
    ],
    assinatura: `${d.remetente || "[seu nome]"}, responsável pela ${d.empresa || "[empresa]"}`,
    resumoWhatsapp:
      `Segue a proposta do site da ${nome}: ${tipo.nome.toLowerCase()} por ${reais(final)}` +
      (oferta ? `, já com os ${oferta.percentual}% de desconto que valem até ${ateOferta}` : "") +
      `. Metade para começar e metade antes de publicar, e o prazo é ${tipo.prazo} a partir do material. Qualquer dúvida é só me chamar.`,
  };
}
