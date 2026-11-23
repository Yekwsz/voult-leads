/// Regras puras da aba Leads Premium, separadas do componente para terem teste.

import { camadaDe } from "./tipos";
import {
  ATE,
  FRASE_PAGAMENTO,
  GARANTIA,
  PACOTE_COMBO,
  PACOTE_SITE,
  PERGUNTA_FINAL,
  TABELA,
  blocoDaOferta,
  ofertaVigente,
  reais,
} from "./oferta";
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
  elogios?: string[] | null;
  /// "premium" já tem site e compra serviço (agenda, atendimento, retorno,
  /// painel, automações); "padrao" ainda precisa de site. Ausente é "padrao".
  camada?: string | null;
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

/// O elogio que entra na primeira mensagem: o primeiro da lista que não está
/// em primeira pessoa ("me deixou tranquila" não cabe em "os pacientes
/// destacam"), com a primeira letra minúscula, salvo nome próprio.
export function elogioDaMensagem(elogios: string[] | null | undefined) {
  const e = (elogios ?? []).find((x) => x?.trim() && !/\b(me|meu|minha)\b/i.test(x));
  if (!e) return "";
  const t = e.trim().replace(/^é\s+/i, "").replace(/[.;,\s]+$/, "");
  const proprio = /^(Dra?\.?\s|A Dra|O Dr|[A-ZÀ-Ú][a-zà-ú]+ e [A-ZÀ-Ú])/.test(t);
  return proprio ? t : t[0].toLowerCase() + t.slice(1);
}

/// Primeira mensagem, versão 9 (26/10/2026): a fórmula nova, em quatro blocos.
///
///   1. impacto        a primeira frase, uma pergunta do negócio dele. Sem
///                     "Oi, tudo bem?", sem nome, sem apresentação
///   2. dor            uma cena curta do dia dele
///   3. apresentação   "Sou o Pietro, responsável pela VOULT, e a gente
///      e solução      trabalha justamente com isso: ..."
///   4. CTA            uma pergunta curta pedindo 2 minutos ou um vídeo de
///                     exemplo, sem preço
///
/// Camada "padrao" (ainda precisa de site) segue com site. Camada "premium"
/// já tem site: vende o WhatsApp Business organizado, a planilha de agenda e
/// retorno e mensagens prontas, e a palavra site não entra. Só o que a VOULT
/// entrega de verdade (docs/ENTREGA-E-CUSTOS.md): nada de chatbot com IA nem
/// lembrete que o cliente confirma sozinho.
///
/// Os cinco impactos de cada camada são a variável do teste A/B, fixos pelo
/// id do lead. Nada é inventado: nota e avaliações só entram se existirem, e
/// o que o botão "Site" do Google mostra vem de `link_atual`.
/// 23/11/2026: com a condição especial vigente (src/lib/oferta.ts), o CTA do
/// quarto bloco dá lugar à oferta: o combo com a comparação com a tabela e,
/// depois, o site sozinho, o pagamento e a pergunta de qual ele prefere.
export function mensagemInicial(
  lead: DadosDaMensagem,
  variante: VarianteInicial = "i1",
  agora: Date = new Date(),
) {
  const texto = mensagemInicialSemOferta(lead, variante);
  if (!ofertaVigente(agora)) return texto;
  const blocos = texto.split("\n\n");
  blocos.splice(-1, 1, blocoDaOferta());
  return blocos.join("\n\n");
}

function mensagemInicialSemOferta(
  lead: DadosDaMensagem,
  variante: VarianteInicial,
) {
  const b = base(lead);
  const n = Number(variante.slice(1));
  const solo = !!lead.solo;
  const publico = b.nicho.publico;
  const um = publico === "pacientes" ? "paciente" : "cliente";
  const equipe = solo ? "você" : "a equipe";
  // Fechamento (estilo Belfort): micro-compromisso baixo + escolha alternativa, sem prometer vídeo nem prévia.
  const cta = n % 2 === 1
    ? `Faz sentido eu te mostrar em 10 minutos como ficaria${solo ? " pra você" : " aí"}? Amanhã fica melhor de manhã ou de tarde?`
    : `Posso te explicar em 10 minutos como funcionaria${solo ? " pra você" : " aí"}? Prefere hoje ou amanhã?`;

  // Premium sem site de verdade (só Instagram, links, mapa) recebe a oferta de site + CRM.
  const premium = camadaDe(lead.camada) === "premium" && b.situacao === "site";
  const nome = solo ? "" : ` ${b.deCurto}`;
  const noZap = solo ? "no seu WhatsApp" : `no WhatsApp${nome}`;

  if (premium) {
    const blocos: Record<number, [string, string, string]> = {
      1: [
        `Quantos ${publico} pedem orçamento ${noZap} e somem por demora na resposta?`,
        `A mensagem chega no fim do expediente ou com ${solo ? "você" : "a recepção"} em atendimento, e a resposta sai só no outro dia. Nessa hora a pessoa já falou com outro lugar.`,
        `o WhatsApp Business organizado, com mensagem automática de saudação e de ausência, respostas rápidas prontas para as dúvidas mais comuns e etiquetas para ${equipe} ver quem ainda está esperando.`,
      ],
      2: [
        `Quantos horários ${solo ? "da sua agenda" : `da agenda${nome}`} ficam vazios porque o ${um} marcou e não apareceu?`,
        `Ele marca com dias de antecedência, o dia chega e ninguém lembrou de confirmar. Ligar um por um toma tempo, e o horário vazio não volta.`,
        `uma planilha de agenda que mostra quem precisa ser confirmado no dia, com a mensagem de confirmação pronta para mandar no WhatsApp em dois toques.`,
      ],
      3: [
        `Quantos ${publico} vieram uma vez e nunca mais foram chamados para voltar?`,
        `O ${um} some da rotina, ninguém lembra de chamar na hora certa e os contatos ficam parados no celular.`,
        `um CRM de retorno que avisa quem já está na hora de voltar e deixa a mensagem pronta para ${equipe} enviar.`,
      ],
      4: [
        `${solo ? "Você sabe" : "Vocês sabem"} quantos agendamentos, faltas e retornos ${solo ? "teve" : "tiveram"} este mês, e de onde veio cada contato?`,
        `Esses números ficam espalhados entre agenda, WhatsApp e caderno. Sem eles, decidir onde investir vira palpite.`,
        `uma planilha com um resumo que soma agendamentos, faltas, retornos e a origem dos contatos conforme ${equipe} anota, tudo num lugar só.`,
      ],
      5: [
        solo
          ? "Quanto do seu dia vai embora confirmando horário e respondendo as mesmas perguntas?"
          : `Quanto tempo da equipe${nome} vai embora confirmando horário e respondendo as mesmas perguntas todo dia?`,
        `São tarefas pequenas que se repetem o dia inteiro e tiram a atenção de quem está sendo atendido na frente.`,
        `mensagens prontas no WhatsApp Business, da saudação automática à resposta das perguntas comuns, e uma planilha que mostra quem confirmar no dia.`,
      ],
    };
    const [impacto, dor, solucao] = blocos[n] ?? blocos[1];
    return [
      impacto,
      `${dor} Isso acontece ${solo ? "com você" : "aí"} também?`,
      `Sou o Pietro, responsável pela VOULT, e a gente resolve exatamente isso: ${solucao}`,
      cta,
    ].join("\n\n");
  }

  // ── camada padrão: ainda precisa de site ──────────────────────
  const { busca, mostrar } = b.nicho;
  const sit = b.situacao;
  const nota = b.temNumeros
    ? solo
      ? `a sua nota ${b.nota} com ${lead.avaliacoes} avaliações`
      : `a nota ${b.nota} com ${lead.avaliacoes} avaliações ${b.deCurto}`
    : "";
  const impactos: Record<number, string> = {
    1: `Quantos ${publico} procuram ${busca}${b.emCidade} no Google e escolhem quem mostra o que faz antes de ${solo ? "te encontrar" : `conhecer ${b.oCurto}`}?`,
    2: `Quando alguém compara ${busca}${b.emCidade} pelo celular, o que mostra que ${solo ? "você é" : `${b.oCurto} é`} a melhor escolha?`,
    3: nota
      ? `Quantos ${publico} veem ${nota} no Google e não encontram onde conhecer o trabalho e agendar?`
      : `Quantos ${publico} chegam ${solo ? "ao seu perfil" : `ao perfil ${b.deCurto}`} no Google e não encontram onde conhecer o trabalho e agendar?`,
    4:
      sit === "instagram" || sit === "facebook" || sit === "links" || sit === "whatsapp" || sit === "agendamento"
        ? `Quantos ${publico} clicam no botão de site no Google e caem numa página de links ou numa rede social, em vez de ver os tratamentos e agendar?`
        : `Quantos ${publico} abrem ${solo ? "o seu" : "o"} perfil no Google, procuram um endereço para conhecer o trabalho e não encontram?`,
    5: `Quantos ${publico} decidem entre três opções só pelo que conseguem ver no celular, sem ligar para ninguém?`,
  };
  const lacuna =
    sit === "site"
      ? "Quando o site não deixa isso claro em poucos segundos, a chamada vai para o outro."
      : sit === "sem_site"
        ? "Quem só aparece no mapa fica fora dessa comparação."
        : "Quem manda o cliente para um perfil ou uma página de links dá mais trabalho a quem só quer entender e agendar.";
  const dor = `A pessoa compara duas ou três opções em poucos minutos e chama a que mostra o que faz, quem atende e como agendar. ${lacuna}`;
  const solucao = `um site ${solo ? "para você" : `para ${b.oCurto}`} com ${mostrar}${b.temNumeros ? ", as avaliações do Google" : ""} e o agendamento direto no WhatsApp, junto com um CRM simples que organiza os contatos e o retorno dos ${publico}.`;
  return [
    impactos[n] ?? impactos[1],
    `${dor} Hoje, quando alguém ${solo ? "te" : "os"} acha no Google, pra onde essa pessoa vai?`,
    `Sou o Pietro, responsável pela VOULT, e a gente resolve exatamente isso: ${solucao}`,
    cta,
  ].join("\n\n");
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
///                       uma linha e a oferta do vídeo de como ficaria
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
  if (ofertaVigente(agora)) return retomadaComOferta(lead, numero, agora);
  const b = base(lead);
  const { busca, publico } = b.nicho;
  const quando = quandoFoi(lead.retomado_em ?? lead.enviado_em, agora);

  // Lead premium já tem site: o retorno fala do vídeo de exemplo de agenda,
  // atendimento e retorno de clientes, nunca de site (26/10/2026).
  if (camadaDe(lead.camada) === "premium") {
    const paraQuem = lead.solo ? "para você" : `para ${b.oCurto}`;
    if (numero === 2) {
      return `Última mensagem, para não incomodar: a proposta ${paraQuem} continua de pé. Se em algum momento fizer sentido organizar o WhatsApp, a agenda e o retorno de ${publico}, é só responder esta conversa. Obrigado pela atenção, e sucesso para ${lead.solo ? "você" : b.oCurto}!`;
    }
    if (lead.status === "encaminhou") {
      const para = b.quem || "quem decide";
      return `${lead.solo ? "Você ficou" : "Vocês ficaram"} de passar a proposta para ${para}. Deu para mostrar? Se for mais fácil, eu falo direto com ele. Qual o melhor contato?`;
    }
    if (lead.status === "visto") {
      return `Uma pergunta rápida para ajustar o exemplo: o que mais pesa hoje, as faltas na agenda, a demora para responder no WhatsApp ou os ${publico} que não voltam? Com essa resposta eu preparo o vídeo para ${lead.solo ? "você" : b.oCurto}.`;
    }
    return `A mensagem que mandei ${quando} deve ter se perdido por aqui. Em uma linha: a VOULT organiza o WhatsApp Business, a agenda e o retorno de ${publico}${b.emCidade ? ` para negócios${b.emCidade}` : ""}. ${lead.solo ? "Posso te mandar" : "Posso mandar"} um vídeo curto de exemplo?`;
  }

  const doSite = lead.solo ? "do seu site" : `do site ${b.deCurto}`;

  if (numero === 2) {
    return `Oi! Última mensagem, para não incomodar: a demonstração ${doSite} continua guardada aqui. Se em algum momento fizer sentido aparecer melhor para quem procura ${busca}${b.emCidade}, é só responder esta conversa que eu deixo o site no ar em até 7 dias. Obrigado pela atenção, e sucesso para ${lead.solo ? "você" : b.oCurto}!`;
  }

  if (lead.status === "encaminhou") {
    const para = b.quem || "quem decide";
    return `Oi, tudo bem? Vocês ficaram de passar a ideia ${doSite} para ${para}. Deu para mostrar? Se for mais fácil, eu mando direto, com um vídeo curto de como ficaria. Qual o melhor contato?`;
  }

  if (lead.status === "visto") {
    const voces = lead.solo ? "você" : "vocês";
    return `Oi, tudo bem? Sei que a rotina aí é corrida, então vou direto: se ${voces} ${lead.solo ? "tivesse" : "tivessem"} um site hoje, o mais importante seria atrair ${publico} novos pelo Google ou facilitar o agendamento de quem já conhece ${voces}? Com essa resposta eu ajusto a demonstração ${doSite}.`;
  }

  // não viu: o mais provável é a mensagem ter se perdido
  return `Oi, tudo bem? Acho que a mensagem que mandei ${quando} se perdeu por aqui. Em uma linha: montei uma ideia ${doSite} para quem procura ${busca}${b.emCidade}. ${lead.solo ? "Posso te mandar" : "Posso mandar"} um vídeo curto mostrando como ficaria?`;
}

/// Retornos com a condição especial (23/11/2026): a mesma abertura de cada
/// situação, a oferta (combo primeiro, depois o site) e uma pergunta no meio
/// que combina com o que aconteceu.
function retomadaComOferta(lead: DadosDaRetomada, numero: 1 | 2, agora: Date) {
  const b = base(lead);
  const quando = quandoFoi(lead.retomado_em ?? lead.enviado_em, agora);
  const voces = lead.solo ? "você" : "vocês";
  const { publico } = b.nicho;
  if (numero === 2) {
    return `Oi! Última mensagem, para não incomodar. Antes do fim do ano, queria deixar ${lead.solo ? "com você" : "com vocês"} a condição especial que estou fazendo.\n\n${blocoDaOferta(`Se não for o momento, tudo bem: é só ignorar esta mensagem. Se for, ${voces} ${lead.solo ? "prefere" : "preferem"} começar pelo mais completo ou pelo mais simples?`)}`;
  }
  if (lead.status === "encaminhou") {
    const para = b.quem || "quem decide";
    return `Oi, tudo bem? ${lead.solo ? "Você ficou" : "Vocês ficaram"} de passar a ideia para ${para}. Para facilitar essa conversa, seguem os valores.\n\n${blocoDaOferta(`Deu para mostrar para ${para}?`)}`;
  }
  if (lead.status === "visto") {
    return `Oi, tudo bem? Sei que a rotina aí é corrida, então vou direto.\n\n${blocoDaOferta(`O que mais pesa hoje: atrair ${publico} novos pelo Google ou responder e acompanhar quem já chama no WhatsApp?`)}`;
  }
  return `Oi, tudo bem? Acho que a mensagem que mandei ${quando} se perdeu por aqui, então vou resumir.\n\n${blocoDaOferta(`Hoje, quando alguém procura ${voces} no Google, encontra um site próprio?`)}`;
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

/// Qual dos cinco impactos o lead recebe (i1 a i5).
export type VarianteInicial = "i1" | "i2" | "i3" | "i4" | "i5";

/// Qual dos cinco impactos cada lead recebe: fixo pelo id (abrir a tela de
/// novo não troca o texto) e espalhado por igual, para o teste A/B comparar.
export function varianteDoLead(lead: { id: string }): VarianteInicial {
  let h = 0;
  for (const c of lead.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `i${(h % 5) + 1}` as VarianteInicial;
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
/// a achar o lead pelo nome.

/// Versões cuja mensagem já vem pronta no banco: "hook1".."hook5" (teste A/B de
/// 22/10) e as da fórmula nova de 26/10 (impacto, dor, solução e CTA), "impacto-*"
/// para a aba Leads e "premium-*" para a Leads Premium. As outras são geradas no código.
export function mensagemDoBanco(versao: string | null | undefined) {
  return /^(hook|impacto|premium)/.test(versao ?? "");
}

/// "hook1".."hook5" do teste A/B; o resto vem depois.
function pesoHook(versao: string | null | undefined) {
  const m = /^hook(\d)/.exec(versao ?? "");
  return m ? Number(m[1]) : 9;
}

/// A observação de alguns leads começa com "[Prioridade A]", "B" ou "C".
function pesoPrioridade(observacao: string | null | undefined) {
  const m = /^\s*\[Prioridade ([ABC])\]/i.exec(observacao ?? "");
  return m ? m[1].toUpperCase().charCodeAt(0) - 65 : 3;
}

export function filtrarPremium<
  T extends ComHistorico & {
    nome: string;
    observacao?: string | null;
    versao?: string | null;
  },
>(
  lista: T[],
  opcoes: {
    aba: AbaPremium;
    ordem: OrdemPremium;
    busca?: string;
    agora?: Date;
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
  const ordenada =
    opcoes.ordem === "alfabetica"
      ? [...naAba].sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
        )
      : naAba;
  // 21/10: o vídeo deixou de ir na primeira mensagem, então "Não contatados"
  // mostra todos, com Prioridade A primeiro, depois B, C e os sem marca
  // (sort estável: dentro de cada grupo vale a ordem escolhida).
  // 22/10: o teste A/B vem antes de tudo, hook1 no topo até hook5, para
  // mandar os 20 de cima a cada dia.
  return opcoes.aba === "contatar"
    ? [...ordenada].sort(
        (a, b) =>
          pesoHook(a.versao) - pesoHook(b.versao) ||
          pesoPrioridade(a.observacao) - pesoPrioridade(b.observacao),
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
/// Modelo de 21/10/2026: a primeira mensagem só OFERECE o vídeo; ele é feito
/// para quem pede. Preço (decisão do Pietro, 21/10): R$ 1.500, no ar em até
/// 7 dias, e para os primeiros clientes do mês o site vai ao ar antes de
/// qualquer pagamento (só paga se aprovar); 3 primeiros meses de manutenção
/// por conta da VOULT e depois R$ 120 por mês.
export function roteiroDeResposta(
  lead: {
    nome: string;
    nicho: string | null;
    decisor?: string | null;
    camada?: string | null;
  },
  agora: Date = new Date(),
): Resposta[] {
  const nome = lead.nome;
  const quem = lead.decisor?.trim() || "a pessoa responsável";
  const lista =
    camadaDe(lead.camada) === "premium" ? respostasPremium(nome, quem) : respostasPadrao(nome, quem);
  // As situações de dinheiro saem de src/lib/oferta.ts, iguais nas duas camadas.
  const dinheiro = respostasDeValor(ofertaVigente(agora));
  return lista.map((r) => ({ situacao: r.situacao, texto: dinheiro[r.situacao] ?? r.texto }));
}

/// Preço, manutenção, "achou caro" e "fechou". Com a condição vigente, a
/// oferta dos dois pacotes; vencida, os preços de tabela.
function respostasDeValor(vigente: boolean): Record<string, string> {
  const metadeSite = reais(PACOTE_SITE.preco / 2);
  const metadeCombo = reais(PACOTE_COMBO.preco / 2);
  const manutencao = `${reais(TABELA.manutencaoMensal)} por mês`;
  return {
    "Perguntou o preço": vigente
      ? blocoDaOferta("Hoje vocês já têm um jeito de organizar os contatos e os orçamentos, ou fica tudo no WhatsApp?")
      : `O site completo, com ${PACOTE_SITE.inclui}, sai por ${reais(PACOTE_SITE.precoTabela)}. O pacote completo, com ${PACOTE_COMBO.inclui}, fica ${reais(PACOTE_COMBO.precoTabela)}. ${FRASE_PAGAMENTO} ${GARANTIA} ${PERGUNTA_FINAL}`,
    "Perguntou da manutenção": `No combo, os ${TABELA.mesesDeManutencaoNoCombo} primeiros meses de manutenção já estão incluídos. Depois deles, ou no site sozinho, a manutenção é ${manutencao} e cobre ajustes como trocar uma foto, incluir um serviço ou mudar um horário. Vocês não precisam mexer em nada.`,
    "Achou caro": vigente
      ? `Entendo. Por isso existe a opção mais simples: só o site, com ${PACOTE_SITE.inclui}, por ${reais(PACOTE_SITE.preco)} até ${ATE()}, metade agora e metade na entrega. O CRM e a automação podem vir depois. Prefere começar por ele?`
      : `Entendo. Dá para começar só pelo site e deixar o CRM e a automação para depois. Quer que eu te passe como ficaria?`,
    Fechou: `Perfeito! Os próximos passos: te mando a chave do Pix da primeira metade (${metadeSite} no site ou ${metadeCombo} no combo), no meu nome, e vocês me mandam o logo, as fotos e as informações do negócio. O prazo a gente combina depois que eu receber o material, e a segunda metade é na entrega. Pode ser?`,
  };
}

function respostasPadrao(nome: string, quem: string): Resposta[] {
  return [
    {
      situacao: "Quer ver o vídeo (peça o vídeo ao Claude e mande junto)",
      texto: `Claro! Aqui está como ficaria o site da ${nome}, com as avaliações e o agendamento direto no WhatsApp.\n\nO que achou? Se gostar, te passo as duas opções de valor.`,
    },
    {
      situacao: "A recepção vai passar para o responsável",
      texto: `Perfeito, muito obrigado! Qual o nome de quem decide? Se puder me passar o contato, eu mando direto um vídeo curto de como ficaria o site, assim ninguém precisa repassar nada.`,
    },
    {
      situacao: "Passaram o contato do responsável",
      texto: `Oi, tudo bem? Sou o Pietro, responsável pela VOULT. A recepção da ${nome} me passou o seu contato. Estava analisando as clínicas no Google e a ${nome} me chamou atenção: a reputação é ótima, mas ainda não tem um site próprio. Já montei uma ideia de site para vocês.\n\nPosso te mandar um vídeo curto mostrando como ficaria?`,
    },
    {
      situacao: "Perguntou o preço",
      texto: `O site completo fica R$ 1.500, com domínio no nome de vocês, hospedagem e botão de WhatsApp, pronto para aparecer no Google e no ar em até 7 dias. Para os primeiros clientes deste mês, ele vai ao ar antes de qualquer pagamento: vocês só pagam se aprovarem. Os 3 primeiros meses de manutenção são por minha conta; depois, R$ 120 por mês cobrem hospedagem, domínio e qualquer ajuste.\n\nQuer que eu coloque o de vocês no ar para verem no celular?`,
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
      texto: `Combinado! Posso te chamar na quinta para saber o que acharam? Se ajudar na decisão, mando um vídeo curto de como ficaria para ${quem} ver no celular.`,
    },
    {
      situacao: "Gostou e quer saber mais",
      texto: `Que bom! Para ajustar ao que vocês precisam: quais tratamentos vocês mais querem atrair? Com isso eu te mostro a proposta numa ligação de 10 minutos. Qual o melhor horário amanhã?`,
    },
    {
      situacao: "Disse que nunca pensou em ter site",
      texto: `É bem comum! Hoje quem pesquisa no Google encontra a nota da ${nome}, mas o link leva para o Instagram ou para lugar nenhum. O site é onde a pessoa vê o espaço, os tratamentos e as avaliações, e já chama no WhatsApp. Posso te mandar um vídeo curto de como ficaria o de vocês?`,
    },
    {
      situacao: "Disse que já tem Instagram",
      texto: `O Instagram de vocês mostra bem o dia a dia. O site entra num momento diferente: quando a pessoa pesquisa no Google e ainda não conhece a ${nome}. Os dois juntos funcionam melhor: o Instagram cria relação e o site transforma quem está procurando em agendamento.`,
    },
    {
      situacao: "Achou caro",
      texto: `Entendo. Por isso o site vai ao ar antes de qualquer pagamento: vocês só pagam se aprovarem. Se preferir começar com algo mais simples, consigo fazer uma página única por um valor menor. Quer que eu te passe as duas opções?`,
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

/// As mesmas 15 situações, para o lead premium (26/10/2026). Ele já tem site,
/// então nada aqui oferece site: o assunto é agenda online com lembrete,
/// atendimento no WhatsApp, retorno de clientes, painel de dados e
/// automações. O preço dos serviços não está definido, então a resposta não
/// inventa número: conduz para entender o cenário e mostrar o exemplo.
function respostasPremium(nome: string, quem: string): Resposta[] {
  return [
    {
      situacao: "Quer ver o vídeo (peça o vídeo ao Claude e mande junto)",
      texto: `Claro! Aqui está o exemplo de como ficariam o WhatsApp organizado, a agenda e o retorno de clientes da ${nome}.\n\nMe diz o que achou e o que mudaria. Qual parte faria mais diferença no dia a dia de vocês?`,
    },
    {
      situacao: "A recepção vai passar para o responsável",
      texto: `Perfeito, muito obrigado! Qual o nome de quem decide? Se puder me passar o contato, eu mando direto um vídeo curto de exemplo, assim ninguém precisa repassar nada.`,
    },
    {
      situacao: "Passaram o contato do responsável",
      texto: `Quantos clientes pedem orçamento na ${nome} e somem por demora na resposta?\n\nA recepção me passou o seu contato. Quando a mensagem chega com a equipe ocupada, a resposta sai no dia seguinte e a pessoa já falou com outro lugar.\n\nSou o Pietro, responsável pela VOULT, e a gente trabalha justamente com isso: WhatsApp Business organizado, com saudação automática e respostas prontas, e uma planilha de agenda e retorno de clientes.\n\nFaz sentido a gente conversar 10 minutos amanhã?`,
    },
    {
      situacao: "Perguntou o preço",
      texto: `O valor depende do que faz sentido para a ${nome}: agenda com lembrete, atendimento automático, retorno de clientes ou painel de dados. Prefiro entender o cenário e mostrar o exemplo antes de falar de número, para não passar algo fora de contexto.\n\nComo funciona a agenda de vocês hoje?`,
    },
    {
      situacao: "Perguntou da manutenção",
      texto: `Depois de funcionando, eu acompanho e ajusto o que vocês pedirem: horários, mensagens prontas, a planilha. Vocês não precisam mexer em nada.`,
    },
    {
      situacao: "Pediu para mandar por e-mail",
      texto: `Claro! Mando ainda hoje um resumo da proposta. Qual o melhor e-mail? E para quem eu endereço?`,
    },
    {
      situacao: "Mandou por e-mail (avisar no WhatsApp)",
      texto: `Enviei agora para o e-mail, com o vídeo e o resumo. Posso te chamar na quinta para saber o que ${quem} achou?`,
    },
    {
      situacao: "Vão avaliar ou disse que vai pensar",
      texto: `Combinado! Posso te chamar na quinta para saber o que acharam? Se ajudar na decisão, deixo um exemplo funcionando para ${quem} ver no celular antes, sem compromisso.`,
    },
    {
      situacao: "Gostou e quer saber mais",
      texto: `Que bom! Para ajustar ao que vocês precisam: o que mais pesa hoje, as faltas na agenda, a demora na resposta ou os clientes que não voltam? Com isso eu te mostro a proposta numa conversa de 10 minutos. Qual o melhor horário amanhã?`,
    },
    {
      situacao: "Disse que nunca pensou nisso",
      texto: `É bem comum! Muita coisa se resolve no WhatsApp e na agenda, e o que se perde fica no meio: a resposta que demora, o horário que vaga, o cliente que não volta. Posso te mostrar em 2 minutos como isso fica organizado?`,
    },
    {
      situacao: "Disse que já tem agenda ou WhatsApp",
      texto: `Faz sentido, e dá para seguir do jeito que vocês trabalham. A diferença é a saudação automática, as respostas prontas e a planilha que mostra quem confirmar e quem precisa voltar. Posso mostrar como isso entra no que vocês já usam?`,
    },
    {
      situacao: "Achou caro",
      texto: `Entendo. Dá para começar por uma parte só, como o WhatsApp organizado, e crescer depois. Quer que eu te passe as opções?`,
    },
    {
      situacao: "Disse que não tem interesse",
      texto: `Sem problema, obrigado por ver! Se quiser, te mando 3 ajustes simples no atendimento e na agenda de vocês, sem custo. Posso mandar?`,
    },
    {
      situacao: "Perguntou quem é você ou desconfiou",
      texto: `Sou o Pietro, da VOULT, aqui de Canoas. Faço sistemas de atendimento e gestão para clínicas e negócios da região, e os trabalhos estão em www.voult.net.br. Vi a ${nome} no Google e montei um exemplo por conta própria, sem compromisso. Se preferir, passo aí para conversar pessoalmente.`,
    },
    {
      situacao: "Fechou",
      texto: `Perfeito! Os próximos passos: te mando a proposta com o que combinamos, vocês me passam os horários, as mensagens que usam hoje e a lista de procedimentos, e eu configuro tudo. Pode ser?`,
    },
  ];
}

/// ══════════════════════════════════════════════════════════════
///  LIGAÇÃO
/// ══════════════════════════════════════════════════════════════
///
///  Regras puras da aba Ligação (prospecção por telefone). A lista é a mesma
///  dos Leads (camada "padrao"); muda a ordem e o que o card destaca.

/// Mudança que o seletor de status grava. Um só lugar para a regra: o
/// seletor dos Leads e o da Ligação usam esta função. Devolve null quando
/// nada muda. `confirmar` é o aviso que a tela deve mostrar antes de gravar
/// (voltar para "novo" apaga o que o envio registrou).
export function mudancaDeStatus(
  lead: {
    status: string;
    enviado_em: string | null;
    nome: string;
  },
  status: string,
  agora: Date = new Date(),
): { mudanca: Record<string, unknown>; confirmar?: string } | null {
  if (status === lead.status) return null;
  if (status === "novo")
    return {
      mudanca: {
        status,
        enviado_em: null,
        retomado_em: null,
        retomadas: 0,
        versao: null,
        mensagem_enviada: null,
        aberto_em: null,
        aberto_etapa: null,
      },
      confirmar: lead.enviado_em
        ? `Voltar ${lead.nome} para "Não contatado"? Isso apaga a data de envio e os retornos registrados. Use só se a mensagem não foi enviada.`
        : undefined,
    };
  return {
    mudanca: {
      status,
      enviado_em: lead.enviado_em ?? agora.toISOString(),
      ...(lead.status === "novo" ? { aberto_em: null, aberto_etapa: null } : {}),
    },
  };
}

/// Ordem de quem ligar primeiro: quem já falou com a gente, depois quem
/// recebeu e não respondeu, por último quem nunca foi contatado. Os outros
/// status (reunião, fechou, não quis) ficam fora da fila de ligação.
export const PRIORIDADE_LIGACAO = [
  "respondeu",
  "encaminhou",
  "visto",
  "enviado",
  "novo",
] as const;
export type StatusLigacao = (typeof PRIORIDADE_LIGACAO)[number];

export function statusDeLigacao(status: string): status is StatusLigacao {
  return (PRIORIDADE_LIGACAO as readonly string[]).includes(status);
}

/// Só os leads da fila de ligação, na ordem: prioridade de status e, dentro
/// dela, mais avaliações primeiro (sort estável: empate mantém a ordem de chegada).
export function ordenarParaLigacao<
  T extends { status: string; avaliacoes: number | null },
>(lista: T[]): T[] {
  const peso = (s: string) =>
    (PRIORIDADE_LIGACAO as readonly string[]).indexOf(s);
  return lista
    .filter((l) => statusDeLigacao(l.status))
    .sort(
      (a, b) =>
        peso(a.status) - peso(b.status) ||
        (b.avaliacoes ?? 0) - (a.avaliacoes ?? 0),
    );
}

/// "Rua X, 123 - Centro, Canoas - RS, 92010-000" → "Canoas - RS". Procura o
/// trecho "Cidade - UF"; sem ele, cai na regra dos Leads Premium (último
/// trecho sem número) e, se também falhar, devolve "".
export function cidadeDaLigacao(endereco: string | null | undefined) {
  const partes = String(endereco ?? "")
    .split(",")
    .map((p) => p.trim());
  for (const p of partes) {
    const m = /^([^\d]+?)\s+-\s+([A-Z]{2})$/.exec(p);
    if (m) return `${m[1].trim()} - ${m[2]}`;
  }
  return cidadeDoEndereco(endereco);
}

/// Número limpo para `tel:`: só dígitos, com + e 55 na frente. Aceita
/// "(51) 3333-4444", "51 99592-3078" e "+55 51 ...". Sem número plausível
/// (menos de 10 dígitos), devolve "" e a tela não mostra botão de ligar.
export function numeroParaLigar(telefone: string | null | undefined) {
  let d = String(telefone ?? "").replace(/\D/g, "");
  if (d.startsWith("0055")) d = d.slice(2);
  if (d.startsWith("0") && d.length > 10) d = d.replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d.length >= 12 && d.length <= 13 && d.startsWith("55") ? `+${d}` : "";
}

/// Telefone para ler em voz alta: "(51) 3333-4444". Se não bater com o
/// formato brasileiro, mostra como veio.
export function telefoneLegivel(telefone: string | null | undefined) {
  const n = numeroParaLigar(telefone);
  if (!n) return String(telefone ?? "").trim();
  const d = n.slice(3);
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  const corte = resto.length - 4;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

/// Busca por nome ou telefone, sem acento. Para o telefone vale qualquer
/// pedaço dos dígitos (4 ou mais), então "3078" acha "(51) 99592-3078".
export function buscarNaLigacao<
  T extends { nome: string; telefone: string | null; whatsapp?: string | null },
>(lista: T[], busca: string): T[] {
  const termo = semAcento(busca.trim());
  if (!termo) return lista;
  const digitos = busca.replace(/\D/g, "");
  return lista.filter(
    (l) =>
      semAcento(l.nome).includes(termo) ||
      (digitos.length >= 4 &&
        [l.telefone, l.whatsapp].some((t) =>
          String(t ?? "")
            .replace(/\D/g, "")
            .includes(digitos),
        )),
  );
}
