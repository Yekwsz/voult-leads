import type {
  AlvoBusca,
  CanaisDoLead,
  CanalId,
  EstadoCanal,
  Lead,
  Negocio,
  StatusCanal,
} from "./tipos";
import { classificarEnderecoSite } from "./endereco-site";
import { certificadoInvalido, siteNaoAbre } from "./motivo";
import { classificarTelefone, normalizarTelefone } from "./whatsapp";

/// Monta os canais existentes para um negócio. A chave só aparece quando o
/// canal REALMENTE existe: telefone que não vira número de WhatsApp válido
/// não gera canal, e @ ausente não gera canal. É isso que garante que o
/// card nunca ofereça um botão que não leva a lugar nenhum.
///
/// Telefone fixo era o caso que faltava aqui. Ele passa por
/// `normalizarTelefone` sem problema nenhum, porque é telefone de verdade,
/// e até 2026-08-31 virava canal de WhatsApp: o botão aparecia, o wa.me
/// abria e não havia conta do outro lado. Fixo continua no lead, para
/// ligar, mas não vira canal.
export function montarCanais(
  negocio: Negocio,
  anteriores?: CanaisDoLead,
): CanaisDoLead {
  const canais: CanaisDoLead = {};

  const numero = normalizarTelefone(negocio.telefone);
  if (numero && classificarTelefone(numero) === "celular") {
    canais.whatsapp = anteriores?.whatsapp
      ? { ...anteriores.whatsapp, numero }
      : { numero, status: "nao_contatado", contatadoEm: null };
  }

  if (negocio.instagram) {
    canais.instagram = anteriores?.instagram
      ? { ...anteriores.instagram, username: negocio.instagram }
      : {
          username: negocio.instagram,
          status: "nao_contatado",
          contatadoEm: null,
        };
  }

  if (negocio.email) {
    canais.email = anteriores?.email
      ? { ...anteriores.email, endereco: negocio.email }
      : {
          endereco: negocio.email,
          status: "nao_contatado",
          contatadoEm: null,
        };
  }

  return canais;
}

export function canaisDisponiveis(lead: Lead): CanalId[] {
  const lista: CanalId[] = [];
  if (lead.canais.whatsapp) lista.push("whatsapp");
  if (lead.canais.instagram) lista.push("instagram");
  if (lead.canais.email) lista.push("email");
  return lista;
}

/// Filtro do objetivo da busca (seção "Gerar lista"): quem procura leads
/// para abordar por Instagram não quer ver quem só tem telefone.
export function atendeAlvo(lead: Lead, alvo: AlvoBusca): boolean {
  const temWhats = Boolean(lead.canais.whatsapp);
  const temInsta = Boolean(lead.canais.instagram);
  const temEmail = Boolean(lead.canais.email);

  switch (alvo) {
    case "whatsapp":
      return temWhats;
    case "instagram":
      return temInsta;
    case "ambos":
      return temWhats && temInsta;
    case "qualquer":
      // O e-mail entra aqui: sem isso, um lead que só tem e-mail seria
      // encontrado pela busca e sumiria da lista, que é o pior dos mundos.
      //
      // O telefone fixo entra pelo mesmo motivo, e passou a precisar de
      // linha própria: desde que fixo deixou de virar canal de WhatsApp,
      // um lead que só tem o fixo não tem canal nenhum e sumiria da
      // lista. Ele é um lead legítimo, dá para ligar, e o card mostra o
      // número dizendo que ali não há WhatsApp.
      return (
        temWhats ||
        temInsta ||
        temEmail ||
        normalizarTelefone(lead.negocio.telefone) !== null
      );
  }
}

/// Um lead já tratado num canal continua intocado no outro — é o que
/// permite abordar por Instagram quem não respondeu no WhatsApp.
export function jaContatado(lead: Lead, canal: CanalId): boolean {
  return (lead.canais[canal]?.status ?? "nao_contatado") !== "nao_contatado";
}

/// ══════════════════════════════════════════════════════════════
///  O MELHOR LEAD PRIMEIRO
/// ══════════════════════════════════════════════════════════════
///
///  Sem ordem, a lista sai como as fontes devolveram, e o melhor contato do
///  dia pode estar na posição 60. "Melhor" aqui não é opinião, é a soma de
///  coisas verificadas:
///
///    não tem site      é exatamente o que se vende, e o argumento já vem
///                      pronto e provado
///    dá para falar     ter WhatsApp é o que separa lead de anotação
///
///  Nota do Google entraria aqui se existisse, mas as fontes gratuitas não
///  devolvem avaliação. Quando o Places voltar, entra como desempate.
export function pontuar(lead: Lead): number {
  let pontos = 0;

  if (!lead.negocio.site) pontos += 4;
  if (lead.canais.whatsapp) pontos += 3;

  // ═══════════════════════════════════════════════════════════
  //  NÚMERO QUE A EMPRESA PUBLICOU VEM ANTES DO QUE ALGUÉM CADASTROU
  // ═══════════════════════════════════════════════════════════
  //
  //  Queixa dele em 14/09/2026: a maioria dos WhatsApps abertos não tinha
  //  nome, foto nem descrição. Medido no banco no mesmo dia, 158 dos 182
  //  abordados eram de empresas sem site, com o número vindo só do mapa.
  //  O número que a própria empresa publicou como WhatsApp sobe; o que
  //  ele já abriu e achou vazio vai para o fim.
  if (lead.canais.whatsapp) {
    const origem = lead.negocio.telefoneOrigem;
    if (origem === "whatsapp_site" || origem === "whatsapp_mapa") pontos += 5;
    else if (origem === "site") pontos += 2;
    if (lead.canais.whatsapp.status === "numero_vazio") pontos -= 20;
  }
  if (lead.canais.instagram) pontos += 1;
  if (lead.canais.email) pontos += 1;

  // ═══════════════════════════════════════════════════════════
  //  O ARGUMENTO MEDIDO VALE MAIS QUE O ARGUMENTO SUPOSTO
  // ═══════════════════════════════════════════════════════════
  //
  //  Estava ao contrário. "Não tem site" valia 4 e "site fora do ar"
  //  valia 3, e quem tem site nem ganhava os 4. O argumento mais fraco
  //  subia na frente do mais forte.
  //
  //  E ele é mais fraco por um motivo concreto, não teórico: "não tem
  //  site" é dedução de uma fonte que quase nunca preenche esse campo, e
  //  já rendeu o "tá mal informado" de um lead que TINHA site. Já "o site
  //  não abre" foi o navegador daqui que tentou abrir. É verificado,
  //  urgente, e o dono normalmente não sabe.
  //
  //  A ordem agora é a da força da prova:
  //
  //    site fora do ar   medido, urgente, e ele perde cliente hoje
  //    site lento        medido, com o número na mão
  //    não adapta        medido, e dá para mandar print
  //    não tem site      deduzido da ausência do dado
  const d = lead.diagnostico;
  const siteMorto = Boolean(
    d && lead.negocio.site && (siteNaoAbre(d) || certificadoInvalido(d)),
  );
  if (d && lead.negocio.site) {
    if (siteMorto) pontos += 6;
    // Leitura barrada por proteção contra robô não prova nada: sem ponto.
    else if (!d.alcancavel) pontos += 0;
    else if ((d.tempoCarregamentoMs ?? 0) > 5000) pontos += 5;
    else if (d.temViewport === false) pontos += 4;
  }

  // ═══════════════════════════════════════════════════════════
  //  O ENDEREÇO DO SITE JÁ DIZ ALGUMA COISA, SEM ABRIR NADA
  // ═══════════════════════════════════════════════════════════
  //
  //  O site gratuito do Google foi desativado em 2024: é site morto com
  //  certeza, mesmo antes do diagnóstico rodar. Site gratuito (Wix, Google
  //  Sites) ou página dentro de plataforma (iFood, Doctoralia) é argumento
  //  concreto e que o dono confere na hora: "um endereço com o nome de
  //  vocês". Ver `endereco-site.ts`.
  const endereco = classificarEnderecoSite(lead.negocio.site);
  if (endereco?.tipo === "google_desativado" && !siteMorto) pontos += 6;
  else if (endereco?.tipo === "gratuito" || endereco?.tipo === "plataforma") {
    pontos += 3;
  }

  // ═══════════════════════════════════════════════════════════
  //  QUEM PAGA MAIS VEM ANTES
  // ═══════════════════════════════════════════════════════════
  //
  //  Pedido dele em 11/09/2026, com a frase que resume o produto: "eu
  //  quero lugares que vão botar dinheiro no meu bolso". A busca já
  //  passou a procurar só nichos de ticket alto, mas o cache e as listas
  //  antigas continuam cheios de comércio de giro rápido, e é por isso
  //  que a ordenação também precisa saber a diferença.
  //
  //  Três degraus, do que paga mais para o que paga menos. Não exclui
  //  ninguém: só decide quem ele vê primeiro quando abre a lista de
  //  manhã com tempo para vinte mensagens, não duzentas.
  const TICKET_ALTO = new Set([
    "lawyer", "accountant", "dentist", "doctors", "clinic", "doctor",
    "architect", "engineer", "estate_agent", "insurance", "financial",
    "consulting", "tax_advisor", "notary", "veterinary", "physiotherapist",
    "psychotherapist", "laboratory", "car", "jewelry", "kitchen",
  ]);
  const TICKET_MEDIO = new Set([
    "beauty", "cosmetics", "spa", "hairdresser", "tattoo", "optician",
    "furniture", "interior_decoration", "flooring", "motorcycle",
    "fitness_centre", "hotel", "guest_house", "driving_school",
    "language_school", "music_school", "advertising_agency", "it",
  ]);

  const ramo = lead.negocio.categoria?.toLowerCase() ?? "";
  if (TICKET_ALTO.has(ramo)) pontos += 8;
  else if (TICKET_MEDIO.has(ramo)) pontos += 4;

  // Quem já foi abordado sai da frente, sem sumir da lista.
  if (Object.values(lead.canais).some((c) => c.status !== "nao_contatado")) {
    pontos -= 10;
  }

  return pontos;
}

/// ══════════════════════════════════════════════════════════════
///  QUEM FOI ABORDADO, NÃO RESPONDEU, E JÁ FAZ TEMPO
/// ══════════════════════════════════════════════════════════════
///
///  Nasceu de uma conta dele: 20 mensagens, 2 respostas, 18 silêncios. Os
///  18 não disseram não. Na maioria das vezes nem viram.
///
///  Segunda mensagem para quem não respondeu costuma render bem mais que
///  mensagem nova para desconhecido, e essas pessoas já estão na lista:
///  não custam busca, não custam cota do Overpass, não custam risco novo
///  para o número dele.
///
///  O que faltava não era o dado, era a pergunta. `contatadoEm` e o
///  status já estavam gravados desde sempre; ninguém nunca tinha
///  perguntado "quem está esperando resposta há três dias".
///
///  Só `contato_iniciado` conta. Quem respondeu, fechou ou disse não já
///  teve desfecho, e insistir com quem disse não é o caminho mais rápido
///  para ser bloqueado.
export const DIAS_PARA_RETORNAR = 3;

/// ══════════════════════════════════════════════════════════════
///  DOIS RETORNOS, E PARA
/// ══════════════════════════════════════════════════════════════
///
///  Combinado com ele em 23/09/2026: o primeiro retorno três dias depois
///  da mensagem, o segundo (e último) três dias depois do primeiro, e aí
///  o lead sai da fila. Insistir além disso queima o número dele e a
///  imagem da VOULT, e é o caminho mais rápido para ser bloqueado.
export const MAX_RETORNOS = 2;

const UM_DIA_MS = 86_400_000;

export function precisaRetorno(lead: Lead, agora = Date.now()): boolean {
  return diasDesdeContato(lead, agora) >= DIAS_PARA_RETORNAR;
}

/// Resposta em qualquer canal encerra a fila de todos. Quem respondeu no
/// e-mail e recebe retorno no WhatsApp lê insistência, não atenção.
const TEVE_RESPOSTA: ReadonlySet<StatusCanal> = new Set([
  "respondeu",
  "em_negociacao",
  "fechou",
  "perdeu",
]);

/// Há quantos dias foi o último toque (primeira mensagem ou retorno) no
/// canal que está esperando resposta há mais tempo. Devolve -1 quando não
/// há nenhum esperando, ou quando os retornos já acabaram: assim uma
/// comparação só resolve as duas perguntas, e `-1` nunca passa do limite.
export function diasDesdeContato(lead: Lead, agora = Date.now()): number {
  const canais = Object.values(lead.canais);
  if (canais.some((c) => TEVE_RESPOSTA.has(c.status))) return -1;

  let maisAntigo = -1;
  let maisRecente = -Infinity;

  for (const canal of canais) {
    if (canal.status !== "contato_iniciado") continue;
    if (!canal.contatadoEm) continue;

    const ultimoToque = canal.ultimoRetornoEm ?? canal.contatadoEm;
    const quando = Date.parse(ultimoToque);
    // Data corrompida no banco não pode virar um lead com "NaN dias" no
    // topo da fila. Sem data confiável, ele simplesmente não entra.
    if (Number.isNaN(quando)) continue;

    // O toque mais recente vale mesmo no canal que já esgotou os retornos.
    if (quando > maisRecente) maisRecente = quando;
    if ((canal.retornos ?? 0) >= MAX_RETORNOS) continue;

    const dias = Math.floor((agora - quando) / UM_DIA_MS);
    if (dias > maisAntigo) maisAntigo = dias;
  }

  if (maisAntigo < 0) return -1;

  // ═══════════════════════════════════════════════════════════
  //  UM TOQUE RECENTE EM OUTRO CANAL JÁ É O RETORNO
  // ═══════════════════════════════════════════════════════════
  //
  //  O e-mail mandado ontem para quem ignorou o WhatsApp é a segunda
  //  tentativa. Sem isto, o mesmo lead continuava na fila do WhatsApp e
  //  recebia duas mensagens em dois canais na mesma semana. A conta volta
  //  a correr do toque mais recente, em qualquer canal.
  return Math.min(maisAntigo, Math.floor((agora - maisRecente) / UM_DIA_MS));
}

/// Qual retorno seria o próximo neste canal: 1 ou 2. Null quando já
/// acabaram ou quando o canal não está esperando resposta.
export function proximoRetorno(estado: EstadoCanal | undefined): 1 | 2 | null {
  if (!estado || estado.status !== "contato_iniciado") return null;
  const feitos = estado.retornos ?? 0;
  if (feitos >= MAX_RETORNOS) return null;
  return feitos === 0 ? 1 : 2;
}

/// ══════════════════════════════════════════════════════════════
///  O RETORNO PODE IR POR OUTRO CANAL
/// ══════════════════════════════════════════════════════════════
///
///  Medido no banco em 24/09/2026: dos leads esperando retorno no
///  WhatsApp, 70 tinham um e-mail publicado que nunca recebeu nada. O
///  estudo de follow-up da Belkins de 2026 (7,5 milhões de e-mails de
///  2025) recomenda trocar de canal quando a sequência não teve resposta,
///  em vez de insistir no mesmo. E cada retorno que sai por e-mail é uma
///  mensagem a menos na conta do WhatsApp (ver `semRespostaNoWhatsapp`).
///
///  Mandado o e-mail, o WhatsApp sai da fila por 3 dias sozinho: o toque
///  novo conta em `diasDesdeContato`.
export function retornoPeloEmail(lead: Lead, agora = Date.now()): boolean {
  const { whatsapp, email } = lead.canais;
  if (!whatsapp || !email) return false;
  if (email.status !== "nao_contatado") return false;
  if (proximoRetorno(whatsapp) === null) return false;
  return precisaRetorno(lead, agora);
}

/// ══════════════════════════════════════════════════════════════
///  O LIMITE DO WHATSAPP PARA QUEM NÃO RESPONDE
/// ══════════════════════════════════════════════════════════════
///
///  Em 17/10/2025 o WhatsApp anunciou um limite mensal para mensagens
///  mandadas a quem não responde, valendo para pessoas e empresas
///  (TechCrunch). O número não é público e muda por país e por grupo de
///  teste; perto dele, o próprio WhatsApp mostra um contador. Um guia de
///  set/2026 (Invent) cita "102 de 150 iniciadas" como exemplo e diz que
///  prospecção fria pelo aplicativo esbarra nele.
///
///  Medido em 24/09/2026: 232 mensagens sem resposta em 25 dias, com 187
///  retornos por mandar, e cada retorno sem resposta entra na mesma conta.
///  O app não sabe o limite da conta dele, mas sabe quanto já foi gasto.
///
///  Conta só quem continua em "contato iniciado". Quem respondeu, até com
///  um não, sai da conta, e é por isso que marcar a resposta importa. Os
///  retornos contam pela data do último: com dois, o primeiro pode ter
///  saído antes da janela e a conta sobra em um. Melhor sobrar que faltar.
export const JANELA_LIMITE_WHATSAPP_DIAS = 30;

/// A partir daqui o painel pede para ele olhar o contador no próprio
/// WhatsApp. Não é o limite, que não é público: é o ponto em que vale
/// conferir, abaixo do exemplo de 150 que foi publicado.
export const AVISO_WHATSAPP_SEM_RESPOSTA = 100;

export function semRespostaNoWhatsapp(
  leads: Lead[],
  agora = Date.now(),
): { conversas: number; mensagens: number } {
  const inicio = agora - JANELA_LIMITE_WHATSAPP_DIAS * UM_DIA_MS;
  let conversas = 0;
  let mensagens = 0;

  for (const lead of leads) {
    const w = lead.canais.whatsapp;
    if (!w || w.status !== "contato_iniciado") continue;

    let destaConversa = 0;
    const primeira = Date.parse(w.contatadoEm ?? "");
    if (!Number.isNaN(primeira) && primeira >= inicio) destaConversa += 1;
    const ultimoRetorno = Date.parse(w.ultimoRetornoEm ?? "");
    if (!Number.isNaN(ultimoRetorno) && ultimoRetorno >= inicio) {
      destaConversa += w.retornos ?? 0;
    }

    if (destaConversa > 0) {
      conversas += 1;
      mensagens += destaConversa;
    }
  }

  return { conversas, mensagens };
}

export function ordenarPorPotencial(leads: Lead[]): Lead[] {
  return [...leads].sort((a, b) => {
    const diferenca = pontuar(b) - pontuar(a);
    if (diferenca !== 0) return diferenca;
    // Empate resolvido pelo nome: a mesma busca devolve sempre a mesma
    // ordem, senão a lista dança a cada renderização.
    return a.negocio.nome.localeCompare(b.negocio.nome, "pt-BR");
  });
}
