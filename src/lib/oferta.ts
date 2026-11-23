/// ══════════════════════════════════════════════════════════════
///  OFERTA DE FIM DE ANO (23/11/2026)
/// ══════════════════════════════════════════════════════════════
///
///  Fonte única da condição especial que entra em todas as mensagens do app
///  (primeira mensagem, mensagens gravadas no banco, retornos, respostas, aba
///  Interessados) e no roteiro da aba Ligação.
///
///  Regra do Pietro (23/11): só entra o que a VOULT entrega de verdade. Cada
///  item abaixo está descrito em docs/ENTREGA-E-CUSTOS.md, com o que é feito
///  pela VOULT e o que depende do cliente (acesso, fotos, verificação). Nada
///  de chatbot com IA, lembrete que o cliente confirma sozinho, resultado de
///  vendas ou posição no Google. Para mudar preço, item ou data, mude só aqui.

export const OFERTA = {
  /// último dia da condição especial, AAAA-MM-DD (horário de Brasília)
  validaAte: "2026-12-31",
};

export type Item = { nome: string; valor: number };

/// Preço de tabela de cada serviço, cobrado avulso.
export const TABELA = {
  site: 1200,
  crm: 1500,
  automacao: 1200,
  manutencaoMensal: 120,
  mesesDeManutencaoNoCombo: 6,
};

/// O que entra no site, nas duas ofertas.
const INCLUI_SITE =
  "até 5 páginas com os textos escritos, domínio, formulário de contato, botão de WhatsApp e a ficha do Google Meu Negócio revisada";

/// A pilha do combo: cada item com o valor de tabela.
export const ITENS_COMBO: Item[] = [
  { nome: `Site com ${INCLUI_SITE}`, valor: TABELA.site },
  {
    nome: "CRM em planilha, pronto para usar, com o funil de contatos e orçamentos e a data de retorno de cada um",
    valor: TABELA.crm,
  },
  {
    nome: "WhatsApp Business organizado: mensagem automática de saudação e de ausência, etiquetas e catálogo",
    valor: TABELA.automacao,
  },
  {
    nome: `${TABELA.mesesDeManutencaoNoCombo} meses de manutenção`,
    valor: TABELA.manutencaoMensal * TABELA.mesesDeManutencaoNoCombo,
  },
];

/// Bônus do combo: coisas que a VOULT faz sozinha e com custo quase zero,
/// cada uma com o valor que custaria avulsa.
export const BONUS_COMBO: Item[] = [
  { nome: "QR code que abre o WhatsApp do negócio, pronto para imprimir", valor: 50 },
  { nome: "15 respostas rápidas escritas para o WhatsApp Business", valor: 150 },
  { nome: "relatório da ficha do Google com o que falta e como corrigir", valor: 150 },
  { nome: "5 posts prontos para o Instagram, com imagem e legenda", valor: 250 },
  { nome: "assinatura de e-mail e cartão de visita digital", valor: 100 },
];

/// Bônus do site sozinho.
export const BONUS_SITE: Item[] = [BONUS_COMBO[0]];

const soma = (itens: Item[]) => itens.reduce((t, i) => t + i.valor, 0);

export const PACOTE_COMBO = {
  preco: 2097,
  /// Só os quatro serviços (R$ 4.620): é a comparação com a tabela.
  precoTabela: soma(ITENS_COMBO),
  /// Serviços mais bônus: o valor total do que vem no combo.
  valorTotal: soma(ITENS_COMBO) + soma(BONUS_COMBO),
  inclui:
    "o site completo, um CRM em planilha para contatos e orçamentos, o WhatsApp Business organizado com saudação, ausência, etiquetas e catálogo, 6 meses de manutenção e 5 bônus",
};

export const PACOTE_SITE = {
  preco: 697,
  precoTabela: TABELA.site,
  inclui: INCLUI_SITE,
};

export const GARANTIA =
  "Garantia: faço os ajustes até você aprovar o que combinamos, e se eu não entregar, devolvo a entrada.";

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
export const ECONOMIA_COMBO = () => PACOTE_COMBO.valorTotal - PACOTE_COMBO.preco;

/// O combo como pilha: cada item com o valor, os bônus, o total e o preço.
export function fraseCombo(): string {
  const itens = ITENS_COMBO.map((i) => `- ${i.nome}: ${reais(i.valor)}`).join("\n");
  const bonus = BONUS_COMBO.map((i) => `- ${i.nome}: ${reais(i.valor)}`).join("\n");
  return [
    `Até ${ATE()} estou com uma condição especial. No combo completo vem:`,
    itens,
    `Só esses quatro somariam ${reais(PACOTE_COMBO.precoTabela)}. E de bônus:`,
    bonus,
    `Tudo isso daria ${reais(PACOTE_COMBO.valorTotal)} pela tabela. No combo sai por ${reais(PACOTE_COMBO.preco)}, ${reais(ECONOMIA_COMBO())} a menos.`,
  ].join("\n");
}

/// O site sozinho, como a opção mais simples.
export function fraseSite(): string {
  return `Se quiser algo mais simples, o site completo sozinho, com ${PACOTE_SITE.inclui}, mais o QR code do WhatsApp de bônus, sai por ${reais(PACOTE_SITE.preco)}, quando o normal é ${reais(PACOTE_SITE.precoTabela)}.`;
}

export const FRASE_PAGAMENTO =
  "O pagamento é metade no início e metade na entrega, por Pix, no meu nome, e o prazo a gente combina depois que eu receber o material.";

export const PERGUNTA_FINAL = "Qual dos dois faz mais sentido para vocês?";

/// O fecho que entra em toda mensagem: combo em pilha, a pergunta do meio
/// (quando a mensagem não tiver a sua), o site como opção mais simples,
/// pagamento, garantia e a pergunta de qual ele prefere.
export function blocoDaOferta(perguntaDoMeio?: string): string {
  return [
    fraseCombo(),
    ...(perguntaDoMeio ? [perguntaDoMeio] : []),
    `${fraseSite()} ${FRASE_PAGAMENTO}`,
    `${GARANTIA} ${PERGUNTA_FINAL}`,
  ].join("\n\n");
}

/// Mensagem que já existe (gravada no banco ou escrita antes da oferta):
/// com a condição vigente, ganha o fecho da oferta no fim, uma vez só.
export function comOferta(texto: string, agora: Date = new Date()): string {
  if (!ofertaVigente(agora) || texto.includes(reais(PACOTE_COMBO.preco))) return texto;
  return `${texto.trim()}\n\n${blocoDaOferta()}`;
}
