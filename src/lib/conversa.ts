import { segmentoDoLead } from "./nichos";
import { nomeCurto } from "./nome-curto";
import { ofertaVigente } from "./retorno";
import type { Camada, StatusCanal } from "./tipos";

/// Quem já respondeu e ainda não fechou nem desistiu: é para esses que o
/// painel abre a conversa no lugar da mensagem de primeiro contato.
export function emConversa(status: StatusCanal | null | undefined): boolean {
  return status === "respondeu" || status === "em_negociacao";
}

/// ══════════════════════════════════════════════════════════════
///  A CONVERSA DEPOIS QUE A PESSOA RESPONDE
/// ══════════════════════════════════════════════════════════════
///
///  Até 25/09/2026 o app ia até a resposta e parava. Quem clicava em
///  "WhatsApp · Respondeu" caía no modal de primeiro contato, e a IA
///  escrevia uma apresentação de novo para quem já estava conversando. O
///  que vinha depois (perguntar, oferecer a prévia, cobrar a prévia,
///  falar de preço) era escrito à mão, como o retorno da Banana Verde de
///  25/09, que ele pediu para mandar naquele dia.
///
///  Os passos seguem o sistema de vendas das operações (Obsidian, doc 06,
///  seção 4): três perguntas antes de oferecer, a prévia antes do preço,
///  o preço com a conta do retorno e as quatro objeções que mais
///  aparecem. Nenhum texto passa pela IA: são curtos, e o que muda de um
///  lead para outro é o nome, a cidade e o ramo.
///
///  Nada aqui promete resultado. A conta do retorno usa os números que o
///  próprio dono deu e diz quantos clientes pagam o site, não quantos o
///  site vai trazer.

export type IdPasso =
  | "perguntas"
  | "oferecer_previa"
  | "mandar_previa"
  | "depois_da_previa"
  | "preco"
  | "caro"
  | "instagram"
  | "pensar"
  | "conhecido";

export type PassoConversa = {
  id: IdPasso;
  grupo: "conversa" | "objecao";
  titulo: string;
  /// Quando usar, dito para ele, não para o cliente.
  quando: string;
  texto: string;
};

export type DadosDaConversa = {
  nomeNegocio: string;
  cidade?: string | null;
  categoria?: string | null;
  /// Preço cheio do site proposto, em reais. Sem ele, o passo do preço
  /// deixa o valor para preencher.
  preco?: number | null;
  /// Quanto o cliente final gasta por vez e quantas vezes volta num ano,
  /// nas palavras do dono. Só com os dois a conta do retorno entra.
  ticket?: number | null;
  vezesPorAno?: number | null;
  /// Uma ideia nova para o retorno depois da prévia. Retorno que só
  /// cobra resposta é o mais fraco; com algo novo, ele tem motivo.
  ideia?: string | null;
  agora?: Date;
  /// "premium" já tem site: o roteiro fala de agenda, atendimento e retorno
  /// de clientes, e a prévia é um vídeo de exemplo, não um site. Ausente é
  /// "padrao", que continua falando do site.
  camada?: Camada;
};

const reais = (valor: number) =>
  `R$ ${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(Math.round(valor))}`;

/// "2026-10-31" vira "31/10".
const diaMes = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

const valido = (n: number | null | undefined): n is number =>
  typeof n === "number" && Number.isFinite(n) && n > 0;

/// Quantos clientes novos pagam o site, pela conta do próprio dono:
/// o que cada cliente gasta por vez, vezes quantas vezes volta no ano.
export function contaDoRetorno(
  precoFinal: number,
  ticket: number,
  vezesPorAno: number,
): { valorPorCliente: number; clientes: number } | null {
  if (!valido(precoFinal) || !valido(ticket) || !valido(vezesPorAno)) return null;
  const valorPorCliente = ticket * vezesPorAno;
  return { valorPorCliente, clientes: Math.ceil(precoFinal / valorPorCliente) };
}

/// A frase de busca que um cliente digitaria, pelo ramo do lead.
function buscaDoRamo(categoria: string | null | undefined, cidade: string | null | undefined) {
  const segmento = segmentoDoLead(categoria);
  const frase = segmento?.buscas?.[0] ?? segmento?.rotulo.toLowerCase();
  if (!frase || !cidade?.trim()) return null;
  return `${frase} em ${cidade.trim()}`;
}

function textoDoPreco(d: DadosDaConversa): string {
  const premium = d.camada === "premium";
  const pagamento = "Metade para começar e metade antes de publicar.";
  const oQue = premium ? "A implantação" : "O site";
  if (!valido(d.preco)) return `${oQue} sai por R$ [valor]. ${pagamento}`;

  const oferta = ofertaVigente(d.agora ?? new Date());
  const final = oferta ? Math.round(d.preco * (1 - oferta.percentual / 100)) : d.preco;
  const linhas = [
    oferta
      ? `O valor normal ${premium ? "da implantação" : "do site"} é ${reais(d.preco)}. Até ${diaMes(oferta.ate)}, com os ${oferta.percentual}% de desconto, fica ${reais(final)}. ${pagamento}`
      : `${oQue} sai por ${reais(final)}. ${pagamento}`,
  ];
  const conta = contaDoRetorno(final, d.ticket ?? 0, d.vezesPorAno ?? 0);
  if (conta) {
    linhas.push(
      `Pelo que tu me contou, um cliente novo vale uns ${reais(conta.valorPorCliente)} por ano para vocês. ` +
        (conta.clientes === 1
          ? `Um cliente novo já paga ${premium ? "a implantação" : "o site"}.`
          : `São ${conta.clientes} clientes novos para ${premium ? "a implantação" : "o site"} se pagar.`),
    );
  }
  return linhas.join("\n\n");
}

function textoDepoisDaPrevia(
  nome: string,
  ideia: string | null | undefined,
  camada: Camada = "padrao",
): string {
  const limpa = ideia?.trim().replace(/[.!?\s]+$/, "");
  if (camada === "premium") {
    return limpa
      ? `Tive uma ideia para o vídeo de exemplo da ${nome}: ${limpa}. Quer que eu te mostre como ficaria?`
      : `Conseguiu ver o vídeo de exemplo da ${nome}? Queria saber o que tu achou e o que mudaria.`;
  }
  return limpa
    ? `Oi, tudo bem? Tive uma ideia para a prévia do site da ${nome}: ${limpa}. Quer que eu te mostre como ficaria?`
    : `Oi, tudo bem? Conseguiu ver o vídeo da prévia do site da ${nome}? Queria saber o que tu achou e o que mudaria.`;
}

export function roteiroDaConversa(d: DadosDaConversa): PassoConversa[] {
  const nome = nomeCurto(d.nomeNegocio);
  if (d.camada === "premium") return roteiroPremium(d, nome);
  const busca = buscaDoRamo(d.categoria, d.cidade);

  return [
    {
      id: "perguntas",
      grupo: "conversa",
      titulo: "Primeira resposta: entender antes de oferecer",
      quando: "Logo que a pessoa responder. Responda em minutos, não em horas.",
      texto: `Obrigado pelo retorno! Para te mostrar algo que faça sentido para a ${nome}, queria entender três coisas rápidas: hoje, como chegam os clientes novos? O que vocês mais gostariam que o site fizesse? E quem decide isso aí?`,
    },
    {
      id: "oferecer_previa",
      grupo: "conversa",
      titulo: "Oferecer a prévia",
      quando: "Depois das respostas e antes de qualquer preço.",
      texto: `Entendi. Posso te mostrar em 2 dias como ficaria o site da ${nome}, sem compromisso. Aí vocês olham com calma e me dizem o que acham.`,
    },
    {
      id: "mandar_previa",
      grupo: "conversa",
      titulo: "Mandar a prévia",
      quando: "Com o vídeo curto da prévia pronto. Mostrar vem antes de falar de preço.",
      texto: `Pronto, montei uma prévia de como ficaria o site da ${nome}. Te mando o vídeo aqui embaixo. Me diz o que tu achou e o que mudaria.`,
    },
    {
      id: "depois_da_previa",
      grupo: "conversa",
      titulo: "Retorno depois da prévia",
      quando: "2 dias depois da prévia, se não houver resposta. Um retorno só, de preferência com uma ideia nova.",
      texto: textoDepoisDaPrevia(nome, d.ideia, d.camada),
    },
    {
      id: "preco",
      grupo: "conversa",
      titulo: "Preço, com a conta do retorno",
      quando: "Quando perguntarem o valor. Nunca desconto puro: se o preço baixa, sai algo do escopo junto.",
      texto: textoDoPreco(d),
    },
    {
      id: "caro",
      grupo: "objecao",
      titulo: "Está caro",
      quando: "Quando disserem que está caro. Reduzir o escopo, nunca o preço do mesmo escopo.",
      texto:
        "Entendo. Uma conta que ajuda: quantos clientes novos pagam o site? Se ainda assim não couber agora, dá para começar com uma versão menor, com menos páginas, e crescer depois.",
    },
    {
      id: "instagram",
      grupo: "objecao",
      titulo: "Já temos Instagram",
      quando: "Quando disserem que o Instagram basta. Se der, mostre a busca na hora.",
      texto: busca
        ? `O Instagram é ótimo para quem já segue vocês. Quem procura "${busca}" no Google não chega no perfil. O site é o que aparece nessa busca.`
        : "O Instagram é ótimo para quem já segue vocês. Quem procura o serviço de vocês no Google não chega no perfil. O site é o que aparece nessa busca.",
    },
    {
      id: "pensar",
      grupo: "objecao",
      titulo: "Vou pensar",
      quando: "Quando pedirem um tempo. O retorno vem em 2 dias, com um fato novo.",
      texto: "Claro, sem pressa. Se ajudar, te mando a prévia por aqui para vocês olharem com calma.",
    },
    {
      id: "conhecido",
      grupo: "objecao",
      titulo: "Um conhecido faz",
      quando: "Quando disserem que um sobrinho ou amigo faz. Não brigar: a porta fica aberta.",
      texto: "Sem problema! Se quiser, eu mando a prévia para ele usar de referência.",
    },
  ];
}

/// ══════════════════════════════════════════════════════════════
///  O ROTEIRO DO LEAD PREMIUM (26/10/2026)
/// ══════════════════════════════════════════════════════════════
///
///  Os mesmos nove passos e os mesmos ids, para a tela não mudar. O que
///  muda é a oferta: o lead premium já tem site, então a "prévia" é um vídeo
///  de exemplo de agenda online com lembrete, atendimento no WhatsApp e
///  retorno de clientes, e nenhum passo oferece site.
function roteiroPremium(d: DadosDaConversa, nome: string): PassoConversa[] {
  return [
    {
      id: "perguntas",
      grupo: "conversa",
      titulo: "Primeira resposta: entender antes de oferecer",
      quando: "Logo que a pessoa responder. Responda em minutos, não em horas.",
      texto: `Obrigado pelo retorno! Para te mostrar algo que faça sentido para a ${nome}, queria entender três coisas rápidas: como está a agenda hoje e quantas pessoas faltam sem avisar? Quem responde o WhatsApp, e em quanto tempo? E quem decide isso aí?`,
    },
    {
      id: "oferecer_previa",
      grupo: "conversa",
      titulo: "Oferecer o vídeo de exemplo",
      quando: "Depois das respostas e antes de qualquer preço.",
      texto: `Entendi. Posso te mostrar em 2 minutos como ficariam a agenda online, o atendimento no WhatsApp e o retorno de clientes da ${nome}, sem compromisso. Aí vocês olham com calma e me dizem o que acham.`,
    },
    {
      id: "mandar_previa",
      grupo: "conversa",
      titulo: "Mandar o vídeo de exemplo",
      quando: "Com o vídeo curto pronto. Mostrar vem antes de falar de preço.",
      texto: `Pronto, montei um vídeo de exemplo de como ficaria o atendimento da ${nome}. Te mando aqui embaixo. Me diz o que tu achou e o que mudaria.`,
    },
    {
      id: "depois_da_previa",
      grupo: "conversa",
      titulo: "Retorno depois do vídeo",
      quando: "2 dias depois do vídeo, se não houver resposta. Um retorno só, de preferência com uma ideia nova.",
      texto: textoDepoisDaPrevia(nome, d.ideia, "premium"),
    },
    {
      id: "preco",
      grupo: "conversa",
      titulo: "Preço, com a conta do retorno",
      quando: "Quando perguntarem o valor. Nunca desconto puro: se o preço baixa, sai algo do escopo junto.",
      texto: textoDoPreco(d),
    },
    {
      id: "caro",
      grupo: "objecao",
      titulo: "Está caro",
      quando: "Quando disserem que está caro. Reduzir o escopo, nunca o preço do mesmo escopo.",
      texto:
        "Entendo. Uma conta que ajuda: quantos clientes novos ou faltas evitadas pagam a implantação? Se ainda assim não couber agora, dá para começar por uma parte, como a agenda com lembrete, e crescer depois.",
    },
    {
      id: "instagram",
      grupo: "objecao",
      titulo: "Já temos um jeito de fazer isso",
      quando: "Quando disserem que a agenda ou o WhatsApp de hoje já resolvem. Não brigar: encaixar no que já usam.",
      texto:
        "Faz sentido, e dá para seguir do jeito que vocês trabalham. A diferença é o lembrete que sai sozinho, a resposta na hora e o aviso de quem precisa voltar. Posso mostrar em 2 minutos como isso entra no que vocês já usam?",
    },
    {
      id: "pensar",
      grupo: "objecao",
      titulo: "Vou pensar",
      quando: "Quando pedirem um tempo. O retorno vem em 2 dias, com um fato novo.",
      texto: "Claro, sem pressa. Se ajudar, te mando o vídeo de exemplo por aqui para vocês olharem com calma.",
    },
    {
      id: "conhecido",
      grupo: "objecao",
      titulo: "Um conhecido faz",
      quando: "Quando disserem que um sobrinho ou amigo faz. Não brigar: a porta fica aberta.",
      texto: "Sem problema! Se quiser, eu mando o vídeo de exemplo para ele usar de referência.",
    },
  ];
}
