/// ══════════════════════════════════════════════════════════════
///  OFERTA DE FIM DE ANO (23/11/2026)
/// ══════════════════════════════════════════════════════════════
///
///  Fonte única da condição especial que entra em todas as mensagens do app
///  (primeira mensagem, retornos, respostas, aba Interessados) e no roteiro
///  da aba Ligação. Dois pacotes, o combo primeiro como referência:
///
///    combo  site + CRM + automação + 6 meses de manutenção, R$ 2.097
///           (tabela: R$ 4.620)
///    site   só o site, R$ 697 (tabela: R$ 1.200)
///
///  Para mudar preço, item ou data, mude só aqui. Os textos dizem apenas o
///  que entra em cada pacote: nada de prazo fixo, hospedagem grátis,
///  resultado ou escassez. A tabela completa, com custos e manutenção depois
///  dos 6 meses, está em docs/tabela-de-precos.md.

export const OFERTA = {
  /// último dia da condição especial, AAAA-MM-DD (horário de Brasília)
  validaAte: "2026-12-31",
};

/// Preços de tabela, um item por serviço. O combo é a soma disto.
export const TABELA = {
  site: 1200,
  crm: 1500,
  automacao: 1200,
  manutencaoMensal: 120,
  mesesDeManutencaoNoCombo: 6,
};

export const PACOTE_SITE = {
  preco: 697,
  precoTabela: TABELA.site,
  inclui: "até 5 páginas, domínio, otimização do Google Meu Negócio e botão de WhatsApp",
};

export const PACOTE_COMBO = {
  preco: 2097,
  precoTabela:
    TABELA.site +
    TABELA.crm +
    TABELA.automacao +
    TABELA.manutencaoMensal * TABELA.mesesDeManutencaoNoCombo,
  inclui:
    "o site completo, um CRM para organizar contatos e orçamentos, automação de atendimento no WhatsApp com respostas e acompanhamento de quem não fechou, e 6 meses de manutenção incluídos",
};

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/// "2026-12-31" vira "31 de dezembro de 2026".
export function dataPorExtenso(iso: string): string {
  const [ano, mes, dia] = iso.split("-").map(Number);
  return `${dia} de ${MESES[mes - 1]} de ${ano}`;
}

/// 1200 vira "R$ 1.200"; 348.5 vira "R$ 348,50".
export function reais(valor: number): string {
  const inteiro = Number.isInteger(valor);
  return `R$ ${valor.toLocaleString("pt-BR", {
    minimumFractionDigits: inteiro ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/// A condição vale até o fim do dia `validaAte` em Brasília.
export function ofertaVigente(agora: Date = new Date(), validaAte = OFERTA.validaAte): boolean {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
  return dia <= validaAte;
}

export const ATE = () => dataPorExtenso(OFERTA.validaAte);
export const ECONOMIA_COMBO = () => PACOTE_COMBO.precoTabela - PACOTE_COMBO.preco;

/// O combo, com a comparação com a tabela.
export function fraseCombo(): string {
  return `Até ${ATE()} estou com uma condição especial. O combo completo tem ${PACOTE_COMBO.inclui}. Pela tabela, isso daria ${reais(PACOTE_COMBO.precoTabela)}; no combo sai por ${reais(PACOTE_COMBO.preco)}, ${reais(ECONOMIA_COMBO())} a menos.`;
}

/// O site sozinho, como a opção mais simples.
export function fraseSite(): string {
  return `Se quiser algo mais simples, o site completo sozinho, com ${PACOTE_SITE.inclui}, sai por ${reais(PACOTE_SITE.preco)}, quando o normal é ${reais(PACOTE_SITE.precoTabela)}.`;
}

export const FRASE_PAGAMENTO =
  "O pagamento é metade no início e metade na entrega, por Pix, no meu nome, e o prazo a gente combina depois que eu receber o material.";

export const PERGUNTA_FINAL = "Qual dos dois faz mais sentido para vocês?";

/// O bloco que entra no fim de cada mensagem: combo com a comparação, a
/// pergunta do meio, o site como opção mais simples, pagamento e a pergunta
/// de qual ele prefere. `perguntaDoMeio` varia conforme a mensagem.
export function blocoDaOferta(perguntaDoMeio: string): string {
  return [fraseCombo(), perguntaDoMeio, `${fraseSite()} ${FRASE_PAGAMENTO} ${PERGUNTA_FINAL}`].join("\n\n");
}
