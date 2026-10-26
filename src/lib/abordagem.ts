import { montarDossie, type Dossie } from "./analista";
import {
  diagnosticarSite,
  perfilDoSite,
  sinaisDeRedeNoSite,
} from "./diagnostico";
import type { PerfilSite, ResultadoDiagnostico } from "./diagnostico";
import { siteNaoAbre } from "./motivo";
import {
  chaveDaGroq,
  escreverMensagem,
  type Remetente,
} from "./escrever-mensagem";
import { falhasDaFormula } from "./formula-mensagem";
import type { Camada, CanalId, Diagnostico, Negocio } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  DA PESQUISA À MENSAGEM REVISADA
/// ══════════════════════════════════════════════════════════════
///
///  A cadeia que ele pediu em 21/09/2026: ler o negócio, analisar, escrever,
///  e "antes de enviar, uma etapa de revisão: a mensagem contém uma
///  observação real? pode ser comprovada? existe afirmação inventada? existe
///  elogio genérico? parece mensagem de IA? Se falhar, regenerar."
///
///  ═══ O QUE É CÓDIGO E O QUE É MODELO ═══
///
///  A revisão tem duas camadas, e a divisão é de propósito.
///
///  As regras que são SEMPRE as mesmas, como prometer resultado, falar de
///  outro serviço ou elogiar sem ter lido nada, ficam em código. Uma regra
///  que não muda não deve depender de um modelo lembrar dela: o chatbot
///  mostrou o contrário, com a regra "não se apresente de novo" ignorada em
///  3 de 3 conversas. Código não esquece.
///
///  O julgamento que precisa de leitura, como "essa observação está mesmo
///  nas evidências?", fica com um segundo modelo, menor, que só confere.
///
///  Reescreve uma vez. Se a segunda versão também falhar, a mensagem volta
///  COM os avisos, para ele decidir, em vez de sumir: melhor uma mensagem
///  marcada do que um botão que não funciona.

export type Revisao = {
  aprovada: boolean;
  /// O que foi conferido, para a tela mostrar. Verdadeiro é bom.
  verificacoes: Record<string, boolean>;
  /// O que reprovou a mensagem.
  falhas: string[];
  /// O que merece atenção mas não reprova.
  avisos: string[];
  tentativas: number;
  /// Falso quando o segundo modelo não respondeu e só valeram as regras.
  revisadaPorIa: boolean;
};

export type Abordagem = {
  dossie: Dossie;
  texto: string | null;
  revisao: Revisao | null;
  /// O que foi realmente lido do site, para o dossiê e para a tela.
  perfil: PerfilSite | null;
  /// Quando o site foi reaberto antes de escrever, o resultado novo, para
  /// a rota gravar no lugar do diagnóstico velho.
  diagnosticoNovo: ResultadoDiagnostico | null;
};

/// Quanto o site tem para responder quando é reaberto antes da mensagem. A
/// rota tem 60 segundos, e a escrita e a revisão precisam da maior parte.
const RECONFERIR_MS = 8_000;

/// ══════════════════════════════════════════════════════════════
///  A LINHA DO PORTFÓLIO
/// ══════════════════════════════════════════════════════════════
///
///  Formato que ele aprovou em 25/08/2026: a mensagem de WhatsApp e de
///  e-mail fecha com o site da VOULT, que reúne todos os trabalhos. No
///  Instagram não: link em direct frio de conta nova é tratado como spam.
///  Só para a VOULT, porque o programa não conhece o site de outra empresa.
const PORTFOLIO_VOULT =
  "Caso queira ver outros trabalhos, meu portfólio está em www.voult.net.br";

export function comPortfolio(
  texto: string,
  canal: CanalId,
  empresa: string,
): string {
  if (canal === "instagram") return texto;
  if (empresa.trim().toUpperCase() !== "VOULT") return texto;
  if (/voult\.net\.br/i.test(texto)) return texto;
  return `${texto.trimEnd()}\n\n${PORTFOLIO_VOULT}`;
}

const PROIBIDAS =
  /\b(prezado|prezada|alavancar|impulsionar|presen[cç]a digital robusta|como posso ajudar|espero que esteja bem|gostaria de me apresentar|solu[cç][aã]o inovadora|potencializar)\b/i;

const PROMESSA =
  /(vai|v[aã]o|iria|iriam|ir[aá]) (trazer|render|gerar|aumentar|dobrar|multiplicar)|faturar|recuperar o investimento|retorno (financeiro|garantido)|garant(o|imos|ido)|estão perdendo|est[aã]o deixando de/i;

const OUTROS_SERVICOS =
  /\b(chatbot|crm|automa[cç][aã]o|identidade visual|manuten[cç][aã]o|tr[aá]fego pago|an[uú]ncios?|logo(tipo)?)\b/i;

const ELOGIO_SEM_BASE =
  /\b(adorei|amei|achei (muito )?(legal|bom|incr[ií]vel|lindo)|trabalho (incr[ií]vel|maravilhoso|excelente)|atendimento (incr[ií]vel|excelente)|dei uma olhada no (trabalho|perfil|site|instagram))\b/i;

/// ══════════════════════════════════════════════════════════════
///  AS FRASES QUE VIRARAM MODELO SEM NINGUÉM QUERER
/// ══════════════════════════════════════════════════════════════
///
///  Lidas nas 32 mensagens gravadas até 23/09/2026. Cada uma, sozinha, é
///  aceitável; repetidas em quase toda mensagem, viram exatamente o
///  "template que só muda o nome da empresa" que ele pediu para acabar.
const FRASES_GASTAS: readonly [RegExp, string][] = [
  [/refor[cç]ar (ainda mais )?a credibilidade/i, "reforçar a credibilidade"],
  [/facilitar a decis[aã]o/i, "facilitar a decisão"],
  [/alinhad[ao]s? (ainda mais )?(à|a|com a) identidade/i, "alinhado à identidade"],
  [/apresentar melhor essa identidade|pensado para (apresentar|refletir)/i, "pensado para apresentar a identidade"],
  [/presen[cç]a pr[oó]pria na busca/i, "presença própria na busca"],
  [/espa[cç]o pr[oó]prio na (web|internet)/i, "espaço próprio na internet"],
  [/o que demonstra/i, "o que demonstra"],
  [/visibilidade online|experi[eê]ncia do usu[aá]rio/i, "jargão de marketing"],
];

/// Sigla que o dono do negócio não usa.
const JARGAO = /\bSEO\b|\botimiza[cç][aã]o\b|\bconvers[aã]o\b/i;

/// "Confiar na autoridade que vocês oferecem": saiu na mensagem da
/// Iniciativa Bitcoin em 24/09/2026. É vocabulário de curso de marketing,
/// e o dono de uma consultoria lê como texto de robô.
const AUTORIDADE =
  /confiar na autoridade|autoridade que voc[eê]s|(passar|transmitir|gerar|construir) autoridade|autoridade (no|de) mercado/i;

/// "Se o site ficar fora do ar": a mesma mensagem tratava como hipótese o
/// que já estava acontecendo. Com o site fora do ar de verdade, soa como
/// modelo pronto que não olhou o caso.
const HIPOTESE_DO_QUE_JA_ACONTECE =
  /\bse o (site|link|endere[cç]o)\b[^.!?]{0,40}\b(ficar|estiver|continuar|sair do ar|cair)\b/i;

/// Frase do site copiada entre aspas. O limite começou em 50 caracteres e
/// deixou passar "Descubra outras possibilidades de imóveis" (41), título
/// de seção copiado igual. Uns 25 caracteres já é frase inteira; "Home" e
/// "em construção" ficam abaixo disso.
const CITACAO_LONGA = /["“«]([^"”»]{25,})["”»]/;

function palavras(t: string): number {
  return t.trim().split(/\s+/).filter(Boolean).length;
}

/// As regras que não dependem de modelo.
///
/// Desde 26/10/2026 a fórmula (impacto, dor, apresentação com solução e CTA,
/// sem saudação nem travessão) é conferida aqui, em código. Na camada premium
/// o lead já tem site, então oferecer site reprova e falar de agenda,
/// atendimento, retorno, painel ou automação deixa de ser "outro serviço".
export function checagemLocal(
  dossie: Dossie,
  texto: string,
  remetente?: Remetente,
  camada: Camada = "padrao",
): { falhas: string[]; avisos: string[] } {
  const falhas: string[] = [];
  const avisos: string[] = [];

  const gastas = FRASES_GASTAS.filter(([padrao]) => padrao.test(texto)).map(
    ([, rotulo]) => rotulo,
  );
  if (gastas.length >= 2) {
    falhas.push(
      `usa frases de consultoria que já se repetiram em outras mensagens (${gastas.join(", ")}); diga o efeito concreto para o cliente deles`,
    );
  } else if (gastas.length === 1) {
    avisos.push(`usa uma expressão gasta: ${gastas[0]}`);
  }
  if (AUTORIDADE.test(texto)) {
    falhas.push(
      "fala em 'autoridade', jargão de marketing; diga o que acontece de concreto com o cliente deles",
    );
  }
  if (dossie.presencaSite === "nao_abre" && HIPOTESE_DO_QUE_JA_ACONTECE.test(texto)) {
    falhas.push(
      "trata o site fora do ar como hipótese ('se o site ficar...'), mas ele já está fora do ar; diga o que acontece hoje com quem clica no link",
    );
  }
  if (JARGAO.test(texto)) {
    falhas.push(
      "usa jargão (SEO, otimização, conversão) que o dono do negócio não usa; diga 'aparecer no Google quando alguém procura'",
    );
  }
  if (CITACAO_LONGA.test(texto)) {
    falhas.push(
      "copia uma frase do site entre aspas; diga com as suas palavras o que eles fazem",
    );
  }
  if (remetente && !texto.includes(remetente.empresa)) {
    falhas.push(`não escreve o nome ${remetente.empresa} exatamente assim`);
  }

  if (PROIBIDAS.test(texto)) {
    falhas.push("usa uma expressão de texto corporativo ou de agência");
  }
  if (PROMESSA.test(texto)) {
    falhas.push(
      "promete resultado ou afirma que estão perdendo clientes, sem evidência",
    );
  }
  for (const f of falhasDaFormula(texto, camada)) falhas.push(f);
  if (/\([^)]*\)/.test(texto)) falhas.push("tem parênteses");
  if (/https?:\/\/|www\./i.test(texto)) falhas.push("tem link");

  // Uma mensagem, uma oportunidade: falar de outro serviço só é aceito
  // quando é justamente o serviço da oportunidade escolhida.
  if (
    camada !== "premium" &&
    dossie.oportunidade.id !== "atendimento" &&
    OUTROS_SERVICOS.test(texto)
  ) {
    falhas.push("menciona outro serviço além da oportunidade principal");
  }

  // Elogio e "dei uma olhada" só valem quando algo foi de fato lido.
  const leuAlgo = dossie.evidencias.some(
    (e) =>
      e.fonte === "site" || e.fonte === "observacao" || e.fonte === "google",
  );
  if (!leuAlgo && ELOGIO_SEM_BASE.test(texto)) {
    falhas.push("elogia ou diz que olhou algo que não foi lido");
  }

  const n = palavras(texto);
  if (n > 135) falhas.push(`está longa demais (${n} palavras)`);
  else if (n > 120) avisos.push(`está no limite do tamanho (${n} palavras)`);

  return { falhas, avisos };
}

const CRITERIOS: { chave: string; bom: boolean; falha: string }[] = [
  {
    chave: "observacaoReal",
    bom: true,
    falha: "não traz uma observação concreta que esteja nas evidências",
  },
  {
    chave: "comprovavel",
    bom: true,
    falha: "tem observação que as evidências não comprovam",
  },
  {
    chave: "solucaoLigada",
    bom: true,
    falha: "a solução não se liga à observação",
  },
  {
    chave: "afirmacaoInventada",
    bom: false,
    falha: "afirma algo que não está nas evidências",
  },
  {
    chave: "elogioGenerico",
    bom: false,
    falha: "tem elogio genérico, sem base específica",
  },
  { chave: "focada", bom: true, falha: "trata de mais de uma oportunidade" },
];

async function revisarComIa(
  dossie: Dossie,
  texto: string,
  camada: Camada = "padrao",
): Promise<{
  verificacoes: Record<string, boolean>;
  falhas: string[];
  avisos: string[];
} | null> {
  const chave = chaveDaGroq();
  if (!chave) return null;
  const modelo = process.env.GROQ_MODELO_REVISOR || "openai/gpt-oss-20b";
  const premium = camada === "premium";
  // Premium abre com uma pergunta sobre o ramo, não com um achado do site:
  // exigir "observação nas evidências" reprovaria quase toda mensagem boa.
  const criterios = premium
    ? CRITERIOS.filter((c) => c.chave !== "observacaoReal")
    : CRITERIOS;

  const evidencias = dossie.evidencias
    .map((e, i) => `${i + 1}. [${e.fonte}] ${e.fato}`)
    .join("\n");

  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), 15_000);
  try {
    const resposta = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${chave}`,
          "Content-Type": "application/json",
        },
        signal: controle.signal,
        body: JSON.stringify({
          model: modelo,
          temperature: 0,
          // A Groq desconta da cota o que é reservado; o JSON da revisão
          // cabe com folga em 500.
          max_completion_tokens: 500,
          response_format: { type: "json_object" },
          ...(modelo.startsWith("openai/gpt-oss")
            ? { reasoning_effort: "low" }
            : {}),
          messages: [
            {
              role: "system",
              content: `Você é um revisor rigoroso de mensagens comerciais de primeiro contato. Recebe as EVIDÊNCIAS, que são tudo o que se sabe do negócio, e a MENSAGEM. Confere a mensagem contra as evidências e responde SOMENTE um JSON com estes campos booleanos e uma lista:

observacaoReal: a mensagem traz pelo menos uma observação concreta sobre o negócio que aparece nas EVIDÊNCIAS. Dizer que não achou um site conta, se isso está nas evidências.
comprovavel: TODA observação da mensagem pode ser comprovada pelas EVIDÊNCIAS.
solucaoLigada: a solução proposta se liga diretamente à observação feita.
afirmacaoInventada: existe alguma afirmação sobre o negócio, avaliações, clientes, números ou resultados que NÃO está nas EVIDÊNCIAS.
elogioGenerico: existe elogio sem base específica nas EVIDÊNCIAS, como "adorei o trabalho" ou "atendimento incrível".
pareceIA: o texto tem cara de IA, de agência ou de modelo pronto.
focada: a mensagem trata de UMA única oportunidade, sem listar vários serviços.
problemas: lista curta, em português, do que está errado. Vazia se nada.

Seja literal e exigente. Na dúvida sobre uma afirmação, considere que NÃO está comprovada.${
                premium
                  ? "\n\nEsta mensagem é para um negócio que JÁ TEM site e vende serviços (agenda, atendimento, retorno, painel, automação). A pergunta de abertura sobre o dia a dia do ramo não é afirmação sobre o negócio. Em solucaoLigada, confira se a solução se liga à pergunta de abertura."
                  : ""
              }`,
            },
            {
              role: "user",
              content: `EVIDÊNCIAS\n${evidencias}\n\nMENSAGEM\n${texto}`,
            },
          ],
        }),
      },
    );
    if (!resposta.ok) return null;
    const dados = (await resposta.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const bruto = dados.choices?.[0]?.message?.content ?? "";
    const j = JSON.parse(
      bruto.slice(bruto.indexOf("{"), bruto.lastIndexOf("}") + 1),
    ) as Record<string, unknown>;

    const verificacoes: Record<string, boolean> = {};
    const falhas: string[] = [];
    for (const c of criterios) {
      const valor = j[c.chave];
      if (typeof valor !== "boolean") continue;
      verificacoes[c.chave] = c.bom ? valor : !valor;
      if (valor !== c.bom) falhas.push(c.falha);
    }
    const avisos: string[] = [];
    if (j.pareceIA === true) {
      avisos.push("pode soar como texto de IA ou de modelo pronto");
    }
    if (Array.isArray(j.problemas)) {
      for (const p of j.problemas.slice(0, 3)) {
        if (typeof p === "string" && p.trim()) avisos.push(p.trim());
      }
    }
    return { verificacoes, falhas, avisos };
  } catch {
    return null;
  } finally {
    clearTimeout(relogio);
  }
}

/// Passado este tempo desde o início, não começa uma segunda escrita.
const TEMPO_PARA_REFAZER_MS = 28_000;

export async function gerarAbordagem(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
  canal: CanalId,
  remetente: Remetente,
  observacao?: string | null,
  camada: Camada = "padrao",
): Promise<Abordagem> {
  const inicio = Date.now();

  // ═══════════════════════════════════════════════════════════
  //  "NÃO ABRIU" É CONFERIDO NA HORA DE ESCREVER
  // ═══════════════════════════════════════════════════════════
  //
  //  O diagnóstico guardado vale 30 dias. Um site que não abriu naquele
  //  dia pode ter voltado, e a mensagem diria ao dono uma coisa que ele
  //  desmente abrindo o próprio site: o "tá mal informado" de novo. Antes
  //  de afirmar, o site é aberto outra vez. O mesmo vale para o lead que
  //  ainda não tinha diagnóstico nenhum.
  let diagnosticoNovo: ResultadoDiagnostico | null = null;
  if (negocio.site && (!diagnostico || !diagnostico.alcancavel)) {
    diagnosticoNovo = await diagnosticarSite(
      negocio.placeId,
      negocio.site,
      RECONFERIR_MS,
    ).catch(() => null);
  }
  const diag = diagnosticoNovo?.diagnostico ?? diagnostico;

  // Site que não abriu agora não vale mais 5 segundos de espera. O que só
  // barrou o programa ainda pode deixar ler a página, então tenta.
  const perfil =
    negocio.site && !siteNaoAbre(diag)
      ? await perfilDoSite(negocio.site)
      : null;

  const dossie = montarDossie(negocio, diag, {
    perfil,
    observacao,
    redePeloSite: sinaisDeRedeNoSite(perfil),
  });

  let texto: string | null = null;
  let correcao: string | undefined;
  let revisao: Revisao | null = null;

  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    // ═══ O RELÓGIO DA FUNÇÃO ═══
    // A rota tem 60 segundos. Leitura do site, escrita e revisão já podem
    // somar 35; uma segunda rodada completa passaria do teto, e a Vercel
    // mataria a função no meio, entregando erro em vez da primeira versão.
    // Sem tempo para refazer, a primeira volta com os avisos da revisão.
    if (tentativa > 1 && Date.now() - inicio > TEMPO_PARA_REFAZER_MS) break;

    const nova = await escreverMensagem(
      negocio,
      diag,
      canal,
      remetente,
      { perfil, observacao, dossie, camada },
      correcao,
      inicio + 45_000,
    );
    // Se a segunda tentativa falhar, a primeira continua valendo.
    if (!nova) break;
    texto = nova;

    const local = checagemLocal(dossie, texto, remetente, camada);
    const ia = await revisarComIa(dossie, texto, camada);
    const falhas = [...local.falhas, ...(ia?.falhas ?? [])];

    revisao = {
      aprovada: falhas.length === 0,
      verificacoes: { ...(ia?.verificacoes ?? {}) },
      falhas,
      avisos: [...local.avisos, ...(ia?.avisos ?? [])],
      tentativas: tentativa,
      revisadaPorIa: ia !== null,
    };
    if (revisao.aprovada) break;
    correcao = falhas.join("; ");
  }

  // Depois da revisão: a linha é fixa, e a revisão não tem o que julgar nela.
  const final = texto ? comPortfolio(texto, canal, remetente.empresa) : null;
  return { dossie, texto: final, revisao, perfil, diagnosticoNovo };
}
