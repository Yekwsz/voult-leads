import { MOTIVO_FRASE, detectarMotivo } from "./motivo";
import { MODELOS_PADRAO, modelosDaCamada } from "./modelos-padrao";
import { ramoDoNegocio } from "./segmentos";
import type { Camada, CanalId, Lead, ModeloMensagem } from "./tipos";

function formatarSegundos(ms: number | null): string {
  if (ms === null) return "alguns segundos";
  return `${(ms / 1000).toFixed(1).replace(".", ",")} segundos`;
}

export function modelosDoCanal(
  canal: CanalId,
  modelos: ModeloMensagem[] = MODELOS_PADRAO,
) {
  return modelos.filter((m) => m.canal === canal);
}

export function escolherModelo(
  lead: Lead,
  canal: CanalId,
  modelos: ModeloMensagem[] = MODELOS_PADRAO,
): ModeloMensagem {
  const doCanal = modelosDoCanal(canal, modelos);
  const motivo = detectarMotivo(lead.negocio, lead.diagnostico);
  return (
    doCanal.find((m) => m.motivo === motivo) ?? doCanal[doCanal.length - 1]
  );
}

/// O modelo de abertura de uma camada. Na padrão (site) vale o motivo medido;
/// na premium não há motivo de site, então os cinco impactos do teste A/B
/// alternam de forma estável pelo lugar do negócio: abrir a tela de novo
/// não troca o texto.
export function escolherModeloDaCamada(
  lead: Lead,
  canal: CanalId,
  camada: Camada,
): ModeloMensagem {
  if (camada !== "premium") return escolherModelo(lead, canal);
  const doCanal = modelosDoCanal(canal, modelosDaCamada(camada));
  let h = 0;
  for (const c of lead.negocio.placeId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return doCanal[h % doCanal.length];
}

export type ContextoMensagem = {
  remetente: string;
  /// Quem assina, quando ha empresa. Vazio usa so o nome da pessoa.
  empresa?: string;
  /// O que ela faz, na voz dela. Sem isto a mensagem usa um texto
  /// generico que serve a qualquer profissao, e nao um que presume que
  /// ela vende site.
  profissao?: string;
  servico?: string;
  /// Só existe quando o usuário anotou à mão. Nunca é adivinhado.
  nomeResponsavel?: string;
};

export function renderizarMensagem(
  lead: Lead,
  modelo: ModeloMensagem,
  contexto: ContextoMensagem,
): string {
  return preencher(modelo.corpo, lead, contexto);
}

/// Assunto do e-mail, com as mesmas variáveis do corpo. Vazio quando o
/// modelo não é de e-mail.
export function renderizarAssunto(
  lead: Lead,
  modelo: ModeloMensagem,
  contexto: ContextoMensagem,
): string {
  return modelo.assunto ? preencher(modelo.assunto, lead, contexto) : "";
}

function preencher(
  gabarito: string,
  lead: Lead,
  contexto: ContextoMensagem,
): string {
  const motivo = detectarMotivo(lead.negocio, lead.diagnostico);

  const valores: Record<string, string> = {
    nome_empresa: lead.negocio.nome,
    // ═══════════════════════════════════════════════════════════
    //  O SEGMENTO SAÍA CRU, EM INGLÊS, DENTRO DA MENSAGEM
    // ═══════════════════════════════════════════════════════════
    //
    //  Visto no WhatsApp dele em 2026-09-02, já enviado para pessoas de
    //  verdade: «quem procura "prep_school em Florianópolis"» e «quem
    //  procura "desenvolvimento_de_sistemas_e_soluções em Porto Alegre"».
    //
    //  A tradução já existia e estava sendo usada no card e no filtro,
    //  mas não aqui, que é o único lugar onde o texto sai do sistema e
    //  chega num estranho. Etiqueta técnica numa mensagem fria não é só
    //  feia: entrega que aquilo foi disparado por robô.
    // ═══════════════════════════════════════════════════════════
    //  E QUANDO NÃO HÁ SEGMENTO NENHUM
    // ═══════════════════════════════════════════════════════════
    //
    //  Acontece no modo aberto e nos leads da Geoapify: a fonte não traz
    //  a etiqueta de tipo, e a categoria chega vazia. Sem isto a frase
    //  saía "Procurei  em Porto Alegre", com o buraco onde devia estar o
    //  ramo, e ninguém escreve assim.
    //
    //  "comércio local" é verdade em qualquer um desses casos e cabe em
    //  todos os modelos, que dizem "procurei {segmento} em {cidade}".
    segmento:
      ramoDoNegocio(lead.negocio).toLowerCase() ||
      "comércio local",
    cidade: lead.negocio.cidade,
    motivo: MOTIVO_FRASE[motivo],
    tempo_carregamento: formatarSegundos(
      lead.diagnostico?.tempoCarregamentoMs ?? null,
    ),
    remetente: contexto.remetente,
    nome_responsavel: contexto.nomeResponsavel ?? "",
    // ═══════════════════════════════════════════════════════
    //  QUEM ESTA MANDANDO, E O QUE ELE FAZ
    // ═══════════════════════════════════════════════════════
    //
    //  Os modelos diziam "da VOULT" e "trabalho com sites" escritos no
    //  codigo. Isso servia a uma pessoa so. Gestor de trafego, designer
    //  e social media prospectam a mesma empresa local e precisam da
    //  mesma lista, com outra frase.
    //
    //  Sem preenchimento, os dois caem em texto que funciona para
    //  qualquer um: melhor generico do que errado.
    // ═══════════════════════════════════════════════════════════
    //  "SOU PIETRO, DA PIETRO"
    // ═══════════════════════════════════════════════════════════
    //
    //  Foi o que saiu no WhatsApp dele. O modelo diz "Sou {remetente}, da
    //  {minha_empresa}", e sem empresa preenchida eu caía no nome da
    //  pessoa: a frase repetia o nome e denunciava o preenchimento
    //  automático logo na primeira linha.
    //
    //  Sem empresa, o certo é não ter a segunda metade da frase. Como o
    //  modelo é um texto fixo, quem resolve isso é a limpeza no fim desta
    //  função, que apaga o ", da " órfão.
    minha_empresa: contexto.empresa?.trim() ?? "",
    // ═══════════════════════════════════════════════════════
    //  "BOA TARDE" ÀS NOVE DA MANHÃ
    // ═══════════════════════════════════════════════════════
    //
    //  Os cinco modelos de WhatsApp abriam com "Boa tarde!" escrito no
    //  próprio texto. Mandar isso de manhã ou às dez da noite entrega o
    //  automático antes da primeira vírgula, que é justamente o que ele
    //  não quer.
    //
    //  O fuso é fixo em São Paulo porque o servidor roda em UTC: sem
    //  isso, uma mensagem escrita às 20h daqui sairia com "Bom dia".
    saudacao: saudacaoDaHora(),
    // O modelo já diz "pra negócios de {cidade}", e o meu texto padrão
    // dizia "presença digital para negócios locais". Somados viravam
    // "para negócios locais pra negócios de Florianópolis", que foi o que
    // saiu no WhatsApp. O padrão agora é só a área, sem complemento, e
    // sem os acentos comidos que também apareceram lá.
    minha_profissao: contexto.profissao?.trim() || "presença digital",
    meu_servico:
      contexto.servico?.trim() ||
      "ajudo negócios locais a aparecer melhor para quem procura por eles",
  };

  let texto = gabarito.replace(/\{(\w+)\}/g, (original, chave: string) =>
    chave in valores ? valores[chave] : original,
  );

  // Sem nome do responsável a saudação viraria "Olá, !" — limpa a
  // pontuação órfã em vez de deixar a mensagem com cara de mala direta.
  texto = texto.replace(/,\s*!/g, "!").replace(/[ \t]{2,}/g, " ");

  // Sem empresa preenchida, "Sou Pietro, da ." fica pior que "Sou
  // Pietro.". Some com a preposição que ficou sem complemento.
  texto = texto.replace(/,\s*d[ao]\s*([.!?,])/gi, "$1");

  // ═══════════════════════════════════════════════════════════
  //  "RESPONSÁVEL PELA , UMA EMPRESA DE TECNOLOGIA"
  // ═══════════════════════════════════════════════════════════
  //
  //  Foi o que saiu no print dele em 21/09/2026: a vírgula solta no
  //  lugar do nome da empresa, logo na primeira linha. A limpeza acima
  //  só cobria a preposição seguida de pontuação final, e aqui o que
  //  vinha depois era uma vírgula com texto em seguida.
  //
  //  Os modelos já não usam mais essa construção, mas quem escreveu
  //  modelo próprio na tela de configurações continua podendo usar, e a
  //  limpeza é o que impede o buraco de aparecer para o cliente.
  texto = texto.replace(/\bresponsável\s+pel[ao]\s*,\s*/gi, "responsável pela ");
  // Sem empresa, "Sou o Pietro, responsável pela e a gente trabalha" perde a
  // apresentação inteira, e fica só "Sou o Pietro e a gente trabalha".
  texto = texto.replace(/,?\s+responsável\s+pel[ao]\s+(?=e\s+a\s+gente\b)/gi, " ");
  texto = texto.replace(/\bd[ao]\s*,\s*/gi, "");
  // Sobrou preposição no fim da frase, sem nada depois.
  texto = texto.replace(/,?\s+d[ao]\s*$/gi, "");
  // Vírgula dobrada e espaço antes de pontuação, que sobram das trocas.
  texto = texto.replace(/,\s*,/g, ",").replace(/\s+([.,!?])/g, "$1");

  return texto.trim();
}

/// ══════════════════════════════════════════════════════════════
///  A SAUDAÇÃO SAI DO RELÓGIO, NÃO DO TEXTO DO MODELO
/// ══════════════════════════════════════════════════════════════
///
///  Fuso fixo em São Paulo de propósito: o servidor da Vercel roda em
///  UTC, e sem isso a mensagem escrita às 20h daqui abriria com "Bom
///  dia".
function saudacaoDaHora(): string {
  const hora = Number(
    new Intl.DateTimeFormat("pt-BR", {
      hour: "numeric",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    }).format(new Date()),
  );
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}
