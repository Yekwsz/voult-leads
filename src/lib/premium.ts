/// Regras puras da aba Leads Premium, separadas do componente para terem teste.

import { normalizarTelefone } from "./whatsapp";

/// A mensagem tem o lugar do vídeo marcado com [vídeo]: o texto de antes vai
/// primeiro, o vídeo no meio e o fechamento depois, na ordem em que ele manda.
/// Sem a marca, tudo é "antes" e não há fechamento. Desde a versão 2 das
/// mensagens (29/09) elas vão inteiras, e o vídeo segue logo depois.
export function partesDaMensagem(mensagem: string | null) {
  const [antes, depois = ""] = String(mensagem ?? "").split(/\s*\[vídeo\]\s*/);
  return { antes: antes.trim(), depois: depois.trim() };
}

/// Número no formato do wa.me (55 + DDD + número). Usa a mesma regra do resto
/// do app, então "(51) 99592-3078", "51995923078" e "+55 51 ..." viram o
/// mesmo link. Se o número não passar na regra, ficam os dígitos como vieram,
/// para o botão continuar abrindo o que o agente cadastrou.
export function numeroWhatsPremium(
  whatsapp: string | null,
  telefone?: string | null,
) {
  return (
    normalizarTelefone(whatsapp) ??
    normalizarTelefone(telefone ?? null) ??
    String(whatsapp ?? telefone ?? "").replace(/\D/g, "")
  );
}

/// Link que abre o WhatsApp do Pietro já na conversa, com o texto escrito.
///
/// 13/10/2026: o botão "Abrir conversa" dos leads com vídeo montava
/// `wa.me/<número>` sem o `?text=`. O WhatsApp abria o contato com a caixa
/// vazia, e era isso que ele via. Todo botão que abre conversa passa por
/// aqui, e o texto vai sempre junto.
export function linkWhatsPremium(numero: string | null, texto: string) {
  return `https://wa.me/${numeroWhatsPremium(numero)}?text=${encodeURIComponent(texto)}`;
}

function semAcento(t: string) {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/// "Av. Getúlio Vargas, 4831, sala 607, Centro, Canoas" → "Canoas". A cidade
/// é sempre o último trecho do endereço que o agente grava; se o último
/// trecho tiver número (CEP, sala), não é cidade e a mensagem não cita lugar.
export function cidadeDoEndereco(endereco: string | null | undefined) {
  const ultimo = String(endereco ?? "")
    .split(",")
    .pop()
    ?.trim();
  if (!ultimo || /\d/.test(ultimo) || ultimo.length > 40) return "";
  return ultimo;
}

export type PerfilNicho = {
  /// O que a pessoa digita no Google: "implante dentário", "dentista".
  busca: string;
  /// O que ela quer ver antes de chamar, em lista sem o "e" final, para
  /// caber antes de "e um botão para agendar".
  mostrar: string;
  /// "pacientes" ou "clientes".
  publico: string;
};

/// O nicho que o agente grava ("Odontologia estética e implantes") vira o
/// que um cliente desse lugar pesquisa. Só sai serviço que o próprio nicho
/// diz: "implante" só aparece quando o nicho fala de implante.
export function perfilDoNicho(nicho: string | null | undefined): PerfilNicho {
  const n = semAcento(nicho ?? "");
  const dental =
    /odont|dent|implant|ortodont|endodont|periodont|protese|bucomaxilo|reabilitacao oral/.test(
      n,
    );
  const harmonizacao = /harmoniz|full face|endolift|biomed/.test(n);
  const busca = /implant/.test(n)
    ? "implante dentário"
    : dental && /lente/.test(n)
      ? "lentes de contato dental"
      : /alinhador/.test(n)
        ? "alinhador invisível"
        : /odontopediatr/.test(n)
          ? "dentista infantil"
          : /ortodont/.test(n)
            ? "aparelho ortodôntico"
            : /endodont/.test(n)
              ? "tratamento de canal"
              : /protese|reabilitacao oral/.test(n)
                ? "prótese dentária"
                : dental
                  ? "dentista"
                  : /harmoniz|full face|endolift/.test(n)
                    ? "harmonização facial"
                    : /depila/.test(n)
                      ? "depilação a laser"
                      : /emagrec/.test(n)
                        ? "tratamento para emagrecimento"
                        : /massag|massoterap/.test(n)
                          ? "massagem"
                          : /estetica facial/.test(n)
                            ? "estética facial"
                            : /estetica|biomed/.test(n)
                              ? "clínica de estética"
                              : "clínica";
  return {
    busca,
    mostrar: dental
      ? "os tratamentos explicados, o consultório, quem atende"
      : /estetica|harmoniz|biomed|depila|massag|emagrec|full face/.test(n)
        ? "os procedimentos explicados, o espaço, quem atende"
        : "o que é feito ali, o espaço, quem atende",
    publico: dental || harmonizacao ? "pacientes" : "clientes",
  };
}

export type SituacaoLink =
  | "sem_site"
  | "instagram"
  | "facebook"
  | "links"
  | "whatsapp"
  | "agendamento"
  | "site"
  | "desconhecido";

/// O que o botão "Site" do perfil no Google mostra hoje, a partir do texto
/// que o agente grava em `link_atual`. É a observação real da mensagem: nada
/// é afirmado sobre o negócio além disso.
export function situacaoDoLink(link: string | null | undefined): SituacaoLink {
  const l = semAcento(link ?? "");
  if (!l.trim()) return "desconhecido";
  if (/whatsapp/.test(l)) return "whatsapp";
  if (/instagram/.test(l)) return "instagram";
  if (/facebook/.test(l)) return "facebook";
  if (/agendamento|agenda online/.test(l)) return "agendamento";
  if (/pagina de links|linktree|encurtad|bit\.ly|abre\.ai/.test(l))
    return "links";
  if (/nenhum site|sem site|adicionar website/.test(l)) return "sem_site";
  if (/\b[a-z0-9-]+\.(com|net|org|br|site|online|med|odo)\b/.test(l))
    return "site";
  return "desconhecido";
}

/// Depois de "mas": o que hoje falta no perfil, dito como fato visto.
const FALTA: Partial<Record<SituacaoLink, string>> = {
  sem_site: "está sem site",
  instagram: "o botão de site leva para o Instagram",
  facebook: "o botão de site leva para o Facebook",
  links: "o botão de site leva para uma página de links",
  whatsapp: "o botão de site abre direto o WhatsApp",
  agendamento: "o botão de site leva só para uma página de agendamento",
};

/// Na pequena história: o que a pessoa encontra quando abre o perfil deles.
const CONTRASTE: Partial<Record<SituacaoLink, string>> = {
  sem_site: "só o endereço, o telefone e as fotos do mapa",
  instagram:
    "o Instagram, e precisa rolar o feed para descobrir o que é feito ali e como agendar",
  facebook: "uma página do Facebook, e precisa procurar o que é feito ali",
  links: "uma lista de botões antes de entender o que é feito ali",
  whatsapp:
    "só a opção de puxar conversa, antes mesmo de entender o que é feito ali",
  agendamento:
    "uma agenda para marcar horário, sem ver antes o que é feito ali e quem atende",
};

type DadosDaMensagem = {
  nome: string;
  curto?: string | null;
  artigo?: string | null;
  solo?: boolean | null;
  decisor?: string | null;
  nota?: number | string | null;
  avaliacoes?: number | null;
  link_atual?: string | null;
  nicho?: string | null;
  endereco?: string | null;
  video_url?: string | null;
};

function base(lead: DadosDaMensagem) {
  const curto = lead.curto?.trim() || lead.nome;
  const o = lead.artigo === "o";
  const quem = lead.decisor?.trim() || "";
  const nota =
    lead.nota != null && lead.nota !== ""
      ? Number(lead.nota).toFixed(1).replace(".", ",")
      : "";
  const cidade = cidadeDoEndereco(lead.endereco);
  return {
    curto,
    // "a B&B", "o CEO"
    oCurto: `${o ? "o" : "a"} ${curto}`,
    // "da B&B", "do CEO"
    deCurto: `${o ? "do" : "da"} ${curto}`,
    quem,
    nota,
    temNumeros: !!lead.avaliacoes && !!nota,
    cidade,
    emCidade: cidade ? ` em ${cidade}` : "",
    nicho: perfilDoNicho(lead.nicho),
    situacao: situacaoDoLink(lead.link_atual),
    // Pietro é de Canoas; para quem também é, "aqui de Canoas".
    origem: cidade === "Canoas" ? "aqui de Canoas" : "de Canoas",
  };
}

/// Primeira mensagem, versão 6 (13/10/2026), pedido do Pietro: as anteriores
/// abriam elogiando a nota do Google e diziam que um site seria bom, e isso
/// soava genérico. Agora são quatro movimentos curtos:
///
///   1. a oportunidade, com o que se vê hoje no perfil (sem elogio);
///   2. uma pequena história: alguém comparando opções pelo celular;
///   3. a solução: a demonstração do site que já está no vídeo;
///   4. uma pergunta estratégica, fácil de responder, que abre a conversa
///      (indicação ou internet: é o que define o que o site destaca).
///
/// Nada é inventado: o serviço vem do nicho, a cidade do endereço, o que
/// falta do `link_atual`, e os números do Google só entram se existirem.
/// A primeira linha é a que aparece na notificação, então ela já traz o
/// nome do lugar e o fato.
export function mensagemInicial(
  lead: DadosDaMensagem,
  variante: VarianteInicial = "elogio",
) {
  const b = base(lead);
  const { busca, mostrar, publico } = b.nicho;
  // sem o campo, vale o padrão do Leads Premium: todo lead tem vídeo
  const temVideo = lead.video_url === undefined || !!lead.video_url;
  const falta = FALTA[b.situacao] ?? "";
  const numeros = b.temNumeros
    ? ` com ${lead.avaliacoes} avaliações nota ${b.nota}`
    : "";

  // 1. Abertura com a oportunidade: o que se vê hoje no perfil do Google.
  // "Vi o perfil", e não "pesquisei implante": a busca exata não é sabida.
  const perfil = lead.solo ? "o seu perfil" : `o perfil ${b.deCurto}`;
  const fato =
    b.situacao === "site"
      ? `Vi ${lead.solo ? "o seu site" : `o site ${b.deCurto}`}, pelo perfil no Google${numeros ? `${numeros}` : ""}.`
      : numeros
        ? `Vi ${perfil} no Google: ${lead.avaliacoes} avaliações nota ${b.nota}${falta ? `, mas ${falta}` : ""}.`
        : `Vi ${perfil} no Google${falta ? `, e ${falta}` : ""}.`;
  const vocativo = b.quem.replace(/^(a|o)\s+/i, "");
  const oi = lead.solo
    ? vocativo
      ? `Oi, ${vocativo}, tudo bem?`
      : "Oi, tudo bem?"
    : variante === "nome" && b.quem
      ? `Oi, tudo bem? Esta mensagem é para ${b.quem}.`
      : "Oi, tudo bem?";
  const abertura = `${oi} ${fato}`;

  // 2. A pequena história
  const contraste = CONTRASTE[b.situacao];
  const quemChama =
    b.temNumeros && Number(lead.nota) >= 4.5
      ? "Mesmo com nota boa, é comum a pessoa chamar quem explicou melhor, porque já sabe o que vai encontrar."
      : "É comum a pessoa chamar quem explicou melhor, porque já sabe o que vai encontrar.";
  const historia =
    b.situacao === "site"
      ? `Pensa em alguém${b.emCidade} que procura ${busca} e abre o site de duas ou três opções pelo celular. Quem mostra logo na primeira tela ${mostrar} e um botão para agendar costuma receber a mensagem primeiro.`
      : contraste
        ? `Pensa em alguém${b.emCidade} que procura ${busca} e compara duas ou três opções pelo celular. Numa, encontra ${mostrar} e um botão para agendar. Na outra, encontra ${contraste}. ${quemChama}`
        : `Pensa em alguém${b.emCidade} que procura ${busca} e compara duas ou três opções pelo celular. Quem mostra ${mostrar} e um botão para agendar sai na frente. ${quemChama}`;

  // 3. A solução
  const doSite =
    b.situacao === "site"
      ? lead.solo
        ? "de uma versão nova do seu site"
        : `de uma versão nova do site ${b.deCurto}`
      : lead.solo
        ? "do seu site"
        : `do site ${b.deCurto}`;
  const conteudo = `${mostrar}${b.temNumeros ? ", as avaliações do Google" : ""} e o WhatsApp para agendar, pensado para o celular`;
  const solucao = temVideo
    ? `Sou o Pietro, da VOULT, ${b.origem}. Montei uma demonstração ${doSite}, com ${conteudo}. Está no vídeo.`
    : `Sou o Pietro, da VOULT, ${b.origem}. ${lead.solo ? "Posso te mostrar" : "Posso mostrar"} uma demonstração ${doSite}, com ${conteudo}.`;

  // 4. A pergunta estratégica
  const indicacao = `hoje os ${publico} novos chegam mais por indicação ou pela internet?`;
  const pergunta = lead.solo
    ? "Uma pergunta: hoje quem te procura pela primeira vez chega mais por indicação ou pela internet?"
    : b.quem
      ? `Consegue ${temVideo ? "mostrar o vídeo" : "passar esta mensagem"} para ${b.quem}? E uma pergunta rápida: ${indicacao}`
      : `Quem cuida dessa parte aí? E uma pergunta rápida: ${indicacao}`;

  return [abertura, historia, solucao, pergunta].join("\n\n");
}

/// "ontem", "na segunda", "semana passada": quando foi o último toque, em
/// dias corridos no horário de Brasília.
const DIA_MS = 86_400_000;
function dataEmBrasilia(d: Date) {
  const [a, m, dd] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  })
    .format(d)
    .split("-")
    .map(Number);
  return Date.UTC(a, m - 1, dd);
}
export function diasCorridos(desde: string | Date, agora: Date = new Date()) {
  return Math.round(
    (dataEmBrasilia(agora) - dataEmBrasilia(new Date(desde))) / DIA_MS,
  );
}
const DIAS_SEMANA = [
  "no domingo",
  "na segunda",
  "na terça",
  "na quarta",
  "na quinta",
  "na sexta",
  "no sábado",
];
export function quandoFoi(iso: string | null | undefined, agora = new Date()) {
  if (!iso) return "esses dias";
  const dias = diasCorridos(iso, agora);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 7) {
    const semana = new Date(dataEmBrasilia(new Date(iso))).getUTCDay();
    return DIAS_SEMANA[semana];
  }
  if (dias < 14) return "semana passada";
  return "há algumas semanas";
}

type DadosDaRetomada = DadosDaMensagem & {
  status?: string;
  enviado_em?: string | null;
  retomado_em?: string | null;
};

/// Retomada, versão de 13/10/2026: ela depende do que aconteceu, em vez de
/// repetir a abordagem inicial.
///
///   não viu (enviado)   a mensagem provavelmente se perdeu: um resumo de
///                       uma linha e a oferta de reenviar o vídeo
///   viu e não respondeu um ângulo novo e UMA pergunta fácil, sobre o que
///                       mais importa para eles; sem repetir o pitch
///   encaminhou          pergunta se chegou a quem decide e oferece mandar
///                       direto
///   2º retorno          o último, educado, deixa a porta aberta
///
/// No máximo 2 retornos: cada mensagem sem resposta conta no limite mensal
/// do WhatsApp e aumenta o risco de denúncia.
export function mensagemDeRetomada(
  lead: DadosDaRetomada,
  numero: 1 | 2 = 1,
  agora: Date = new Date(),
) {
  const b = base(lead);
  const { busca, publico } = b.nicho;
  const doSite = lead.solo ? "do seu site" : `do site ${b.deCurto}`;
  const quando = quandoFoi(lead.retomado_em ?? lead.enviado_em, agora);

  if (numero === 2) {
    return `Oi! Última mensagem, para não incomodar: a demonstração ${doSite} continua guardada aqui. Se em algum momento fizer sentido aparecer melhor para quem procura ${busca}${b.emCidade}, é só responder esta conversa que eu deixo o site no ar em até 7 dias. Obrigado pela atenção, e sucesso para ${lead.solo ? "você" : b.oCurto}!`;
  }

  if (lead.status === "encaminhou") {
    const para = b.quem || "quem decide";
    return `Oi, tudo bem? Vocês ficaram de passar o vídeo ${doSite} para ${para}. Deu para mostrar? Se for mais fácil, eu mando direto, com uma mensagem curta. Qual o melhor contato?`;
  }

  if (lead.status === "visto") {
    const voces = lead.solo ? "você" : "vocês";
    return `Oi, tudo bem? Sei que a rotina aí é corrida, então vou direto: se ${voces} ${lead.solo ? "tivesse" : "tivessem"} um site hoje, o mais importante seria atrair ${publico} novos pelo Google ou facilitar o agendamento de quem já conhece ${voces}? Com essa resposta eu ajusto a demonstração ${doSite}.`;
  }

  // não viu: o mais provável é a mensagem ter se perdido
  return `Oi, tudo bem? Acho que a mensagem que mandei ${quando} se perdeu por aqui. Em uma linha: montei uma demonstração ${doSite} para quem procura ${busca}${b.emCidade}. Quer que eu mande o vídeo de novo?`;
}

/// Status que ainda pedem retorno de quem prospecta.
export const PEDEM_RETORNO = ["enviado", "visto", "encaminhou"];

/// Status de quem respondeu alguma coisa (até o "não" conta como resposta).
export const RESPONDERAM = [
  "respondeu",
  "encaminhou",
  "reuniao",
  "fechou",
  "perdeu",
];

export type VarianteInicial = "elogio" | "nome";

/// Qual versão cada lead recebe: metade "nome", metade "elogio", fixo pelo id
/// (abrir a tela de novo não troca a versão). Sem decisor conhecido, "elogio".
export function varianteDoLead(lead: {
  id: string;
  decisor?: string | null;
  solo?: boolean | null;
}): VarianteInicial {
  if (lead.solo || !lead.decisor?.trim()) return "elogio";
  let h = 0;
  for (const c of lead.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 2 === 0 ? "nome" : "elogio";
}

/// Dentista ou estética: no funil de 09/10, dentistas abriram 44% e
/// responderam 22%; estética abriu 22% e respondeu 5%.
export function segmentoDoNicho(nicho: string | null) {
  return /odont|dent|implant|periodont|pr[oó]tese|ortodont|bucomaxilo/i.test(
    nicho ?? "",
  )
    ? "Dentistas"
    : "Estética e outros";
}

/// Quando a primeira mensagem saiu, no horário de Brasília.
export function periodoDoEnvio(iso: string | null) {
  if (!iso) return "sem data";
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const dia = partes.find((p) => p.type === "weekday")?.value ?? "";
  const hora = Number(partes.find((p) => p.type === "hour")?.value ?? 0);
  if (dia === "Sat" || dia === "Sun") return "fim de semana";
  if (hora < 12) return "dia útil, manhã";
  if (hora < 17) return "dia útil, tarde";
  return "dia útil, depois das 17h";
}

export type LinhaFunil = {
  grupo: string;
  enviados: number;
  abriram: number;
  responderam: number;
};

/// O funil cortado por um critério (nicho, horário, versão da mensagem), para
/// ver onde a prospecção funciona. Só conta quem já recebeu a primeira mensagem.
export function funilPorGrupo<T extends { status: string }>(
  lista: T[],
  grupoDe: (l: T) => string,
): LinhaFunil[] {
  const mapa = new Map<string, LinhaFunil>();
  for (const l of lista) {
    if (l.status === "novo") continue;
    const g = grupoDe(l);
    const linha = mapa.get(g) ?? {
      grupo: g,
      enviados: 0,
      abriram: 0,
      responderam: 0,
    };
    linha.enviados++;
    if (l.status !== "enviado") linha.abriram++;
    if (RESPONDERAM.includes(l.status)) linha.responderam++;
    mapa.set(g, linha);
  }
  return [...mapa.values()].sort((a, b) => b.enviados - a.enviados);
}

export type AbaPremium = "contatar" | "enviados" | "retomar" | "responderam";
export type OrdemPremium = "chegada" | "alfabetica";

type ComHistorico = {
  status: string;
  enviado_em?: string | null;
  retomado_em?: string | null;
  retomadas?: number | null;
};

/// Dias entre um toque e o próximo: o 1º retorno 2 dias depois do envio, o
/// 2º (o último) 3 dias depois do 1º, ou seja, 5 a 6 dias depois do envio.
export const DIAS_ATE_RETOMAR: Record<1 | 2, number> = { 1: 2, 2: 3 };

/// Qual retorno vem agora (1 ou 2), ou null quando não cabe mais nenhum:
/// quem respondeu, quem nem recebeu e quem já recebeu os 2.
export function proximoRetorno(lead: ComHistorico): 1 | 2 | null {
  if (!PEDEM_RETORNO.includes(lead.status)) return null;
  const feitos = lead.retomadas ?? 0;
  if (feitos >= 2) return null;
  return feitos >= 1 ? 2 : 1;
}

/// A partir de quando o próximo retorno faz sentido. Sem data de envio (lead
/// marcado à mão), já pode.
export function retomarAPartirDe(lead: ComHistorico): Date | null {
  const n = proximoRetorno(lead);
  if (!n) return null;
  const desde = n === 2 ? (lead.retomado_em ?? lead.enviado_em) : lead.enviado_em;
  if (!desde) return new Date(0);
  return new Date(new Date(desde).getTime() + DIAS_ATE_RETOMAR[n] * DIA_MS);
}

export type CategoriaPremium =
  | "nao_contatado"
  | "enviado"
  | "retomar"
  | "respondeu";

/// Onde cada lead aparece. Pedido de 13/10/2026: separar de verdade quem
/// nunca recebeu nada de quem já recebeu, e quem já está na hora de retomar
/// de quem ainda está esperando. A categoria sai só do status gravado e das
/// datas, então é a mesma depois de recarregar a página.
///
///   nao_contatado  status "novo". Abrir a conversa NÃO tira daqui: só a
///                  confirmação de envio tira
///   enviado        recebeu e ainda não está na hora do retorno, ou já
///                  recebeu os 2 retornos e não há mais o que mandar
///   retomar        recebeu, não respondeu, e o prazo do próximo retorno
///                  chegou (contado em dias corridos)
///   respondeu      respondeu, reunião, fechou ou não quis. "Encaminhou" é
///                  resposta da recepção, mas ainda falta falar com quem
///                  decide, então segue a fila de retorno
export function categoriaPremium(
  lead: ComHistorico,
  agora: Date = new Date(),
): CategoriaPremium {
  if (lead.status === "novo") return "nao_contatado";
  if (!PEDEM_RETORNO.includes(lead.status)) return "respondeu";
  const n = proximoRetorno(lead);
  if (!n) return "enviado";
  const desde =
    n === 2 ? (lead.retomado_em ?? lead.enviado_em) : lead.enviado_em;
  if (!desde) return "retomar";
  return diasCorridos(desde, agora) >= DIAS_ATE_RETOMAR[n]
    ? "retomar"
    : "enviado";
}

const CATEGORIA_DA_ABA: Record<AbaPremium, CategoriaPremium> = {
  contatar: "nao_contatado",
  enviados: "enviado",
  retomar: "retomar",
  responderam: "respondeu",
};

/// Quantos leads em cada aba.
export function contarAbas<T extends ComHistorico>(
  lista: T[],
  agora: Date = new Date(),
): Record<AbaPremium, number> {
  const conta = { contatar: 0, enviados: 0, retomar: 0, responderam: 0 };
  for (const l of lista) {
    const c = categoriaPremium(l, agora);
    for (const aba of Object.keys(CATEGORIA_DA_ABA) as AbaPremium[])
      if (CATEGORIA_DA_ABA[aba] === c) conta[aba]++;
  }
  return conta;
}

/// Abas da tela: cada lead aparece em uma, e só uma. A ordem alfabética ajuda
/// a achar o vídeo certo na pasta, que também fica em ordem de nome.
export type VideoPremium = "com" | "sem" | "todos";

/// A observação de alguns leads começa com "[Prioridade A]", "B" ou "C".
function pesoPrioridade(observacao: string | null | undefined) {
  const m = /^\s*\[Prioridade ([ABC])\]/i.exec(observacao ?? "");
  return m ? m[1].toUpperCase().charCodeAt(0) - 65 : 3;
}

export function filtrarPremium<
  T extends ComHistorico & {
    nome: string;
    video_url?: string | null;
    observacao?: string | null;
  },
>(
  lista: T[],
  opcoes: {
    aba: AbaPremium;
    ordem: OrdemPremium;
    busca?: string;
    agora?: Date;
    video?: VideoPremium;
  },
) {
  // Busca pelo nome sem diferenciar acento nem maiúscula: "clinica" acha "Clínica".
  const termo = semAcento((opcoes.busca ?? "").trim());
  const naBusca = termo
    ? lista.filter((l) => semAcento(l.nome).includes(termo))
    : lista;
  const alvo = CATEGORIA_DA_ABA[opcoes.aba];
  const naAba = naBusca.filter(
    (l) => categoriaPremium(l, opcoes.agora ?? new Date()) === alvo,
  );
  // O filtro de vídeo vale só em "Não contatados"; nas outras abas todos
  // aparecem, com ou sem vídeo.
  const v = opcoes.aba === "contatar" ? (opcoes.video ?? "todos") : "todos";
  const noVideo =
    v === "com"
      ? naAba.filter((l) => l.video_url)
      : v === "sem"
        ? naAba.filter((l) => !l.video_url)
        : naAba;
  const ordenada =
    opcoes.ordem === "alfabetica"
      ? [...noVideo].sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
        )
      : noVideo;
  // Sem vídeo: Prioridade A, depois B, depois C, depois os sem marca
  // (sort estável: dentro de cada grupo vale a ordem escolhida).
  return v === "sem"
    ? [...ordenada].sort(
        (a, b) => pesoPrioridade(a.observacao) - pesoPrioridade(b.observacao),
      )
    : ordenada;
}

/// Saúde (dentista, implante, biomedicina, harmonização) é setor regulado:
/// na tabela da VOULT o site institucional entra em R$ 6.000, e não R$ 4.500.
export function ehSaude(nicho: string | null) {
  return /odont|dent|implant|biomed|harmoniz/i.test(nicho ?? "");
}

export type Resposta = { situacao: string; texto: string };

/// O que responder depois da primeira mensagem, já com o nome do lugar.
/// Versão de 09/10, tirada das conversas reais: 5 das 9 respostas foram da
/// recepção, uma pediu o preço e sumiu, uma pediu por e-mail. Toda resposta
/// termina com UM próximo passo (um nome, um horário, um sim), porque as
/// conversas morreram quando a última mensagem foi "fico no aguardo".
/// Preço atual da VOULT para o site do Leads Premium (memória
/// voult-mensagem-premium-v3): R$ 1.200, metade na aprovação e metade na
/// entrega, no ar em até 7 dias; os 3 primeiros meses de manutenção por
/// conta da VOULT e depois R$ 120 por mês.
export function roteiroDeResposta(lead: {
  nome: string;
  nicho: string | null;
  decisor?: string | null;
}): Resposta[] {
  const nome = lead.nome;
  const quem = lead.decisor?.trim() || "a pessoa responsável";
  return [
    {
      situacao: "A recepção vai passar para o responsável",
      texto: `Perfeito, muito obrigado! Qual o nome de quem decide? Se puder me passar o contato, eu mando direto o vídeo com uma mensagem curta, assim ninguém precisa repassar nada.`,
    },
    {
      situacao: "Passaram o contato do responsável (mande junto com o vídeo)",
      texto: `Oi, tudo bem? Sou o Pietro, da VOULT, aqui de Canoas. A recepção da ${nome} me passou o seu contato. Montei uma ideia de site para a ${nome}, olha no vídeo.\n\nSe gostar, deixo ele funcionando para você ver no celular, sem compromisso. Posso?`,
    },
    {
      situacao: "Perguntou o preço",
      texto: `O site completo, como o do vídeo, fica R$ 1.200, com domínio no nome de vocês, hospedagem e botão de WhatsApp, pronto para aparecer no Google e no ar em até 7 dias. É metade na aprovação e metade só quando estiver no ar. Os 3 primeiros meses de manutenção são por minha conta; depois, R$ 120 por mês cobrem hospedagem, domínio e qualquer ajuste.\n\nQuer que eu deixe a versão funcionando para vocês verem no celular antes de decidir?`,
    },
    {
      situacao: "Perguntou da manutenção",
      texto: `Os 3 primeiros meses são por minha conta. Depois, são R$ 120 por mês, que cobrem a hospedagem, o domínio e qualquer ajuste que vocês pedirem: trocar foto, incluir um tratamento, mudar um horário. Vocês não precisam mexer em nada.`,
    },
    {
      situacao: "Pediu para mandar por e-mail",
      texto: `Claro! Mando ainda hoje o vídeo e um resumo da proposta. Qual o melhor e-mail? E para quem eu endereço?`,
    },
    {
      situacao: "Mandou por e-mail (avisar no WhatsApp)",
      texto: `Enviei agora para o e-mail, com o vídeo e o resumo. Posso te chamar na quinta para saber o que ${quem} achou?`,
    },
    {
      situacao: "Vão avaliar ou disse que vai pensar",
      texto: `Combinado! Posso te chamar na quinta para saber o que acharam? Se ajudar na decisão, deixo a versão funcionando para ${quem} navegar no celular antes, sem compromisso.`,
    },
    {
      situacao: "Gostou e quer saber mais",
      texto: `Que bom! Para ajustar ao que vocês precisam: quais tratamentos vocês mais querem atrair? Com isso eu te mostro a proposta numa ligação de 10 minutos. Qual o melhor horário amanhã?`,
    },
    {
      situacao: "Disse que nunca pensou em ter site",
      texto: `É bem comum! Hoje quem pesquisa no Google encontra a nota da ${nome}, mas o link leva para o Instagram ou para lugar nenhum. O site é onde a pessoa vê o espaço, os tratamentos e as avaliações, e já chama no WhatsApp. Posso deixar o de vocês funcionando para verem como fica no celular?`,
    },
    {
      situacao: "Disse que já tem Instagram",
      texto: `O Instagram de vocês mostra bem o dia a dia. O site entra num momento diferente: quando a pessoa pesquisa no Google e ainda não conhece a ${nome}. Os dois juntos funcionam melhor: o Instagram cria relação e o site transforma quem está procurando em agendamento.`,
    },
    {
      situacao: "Achou caro",
      texto: `Entendo. O pagamento é metade na aprovação e metade só quando o site estiver no ar e vocês tiverem gostado. Se preferir começar com algo mais simples, consigo fazer uma página única por um valor menor. Quer que eu te passe as duas opções?`,
    },
    {
      situacao: "Disse que não tem interesse",
      texto: `Sem problema, obrigado por ver! Se quiser, te mando 3 ajustes simples no perfil do Google de vocês, sem custo, que já ajudam a aparecer mais nas buscas. Posso mandar?`,
    },
    {
      situacao: "Perguntou quem é você ou desconfiou",
      texto: `Sou o Pietro, da VOULT, aqui de Canoas. Faço sites para clínicas e negócios da região, e os trabalhos estão em www.voult.net.br. Vi a ${nome} no Google e montei a demonstração por conta própria, sem compromisso. Se preferir, passo aí para conversar pessoalmente.`,
    },
    {
      situacao: "Fechou",
      texto: `Perfeito! Os próximos passos: te mando agora o Pix da primeira metade (R$ 600), vocês me mandam o logo, as fotos que quiserem e a lista de tratamentos, e o site fica no ar em até 7 dias. A segunda metade é só quando estiver no ar. Pode ser?`,
    },
  ];
}
