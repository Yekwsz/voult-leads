import { montarDossie, type Dossie } from "./analista";
import { perfilDoSite, sinaisDeRedeNoSite } from "./diagnostico";
import type { PerfilSite } from "./diagnostico";
import {
  chaveDaGroq,
  escreverMensagem,
  type Remetente,
} from "./escrever-mensagem";
import type { CanalId, Diagnostico, Negocio } from "./tipos";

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
};

const PROIBIDAS =
  /\b(prezado|prezada|alavancar|impulsionar|presen[cç]a digital robusta|como posso ajudar|espero que esteja bem|gostaria de me apresentar|solu[cç][aã]o inovadora|potencializar)\b/i;

const PROMESSA =
  /(vai|v[aã]o|iria|iriam|ir[aá]) (trazer|render|gerar|aumentar|dobrar|multiplicar)|faturar|recuperar o investimento|retorno (financeiro|garantido)|garant(o|imos|ido)|estão perdendo|est[aã]o deixando de/i;

const OUTROS_SERVICOS =
  /\b(chatbot|crm|automa[cç][aã]o|identidade visual|manuten[cç][aã]o|tr[aá]fego pago|an[uú]ncios?|logo(tipo)?)\b/i;

const ELOGIO_SEM_BASE =
  /\b(adorei|amei|achei (muito )?(legal|bom|incr[ií]vel|lindo)|trabalho (incr[ií]vel|maravilhoso|excelente)|atendimento (incr[ií]vel|excelente)|dei uma olhada no (trabalho|perfil|site|instagram))\b/i;

function palavras(t: string): number {
  return t.trim().split(/\s+/).filter(Boolean).length;
}

/// As regras que não dependem de modelo.
function checagemLocal(
  dossie: Dossie,
  texto: string,
): { falhas: string[]; avisos: string[] } {
  const falhas: string[] = [];
  const avisos: string[] = [];

  if (PROIBIDAS.test(texto)) {
    falhas.push("usa uma expressão de texto corporativo ou de agência");
  }
  if (PROMESSA.test(texto)) {
    falhas.push(
      "promete resultado ou afirma que estão perdendo clientes, sem evidência",
    );
  }
  if (/[—–]/.test(texto)) falhas.push("tem travessão");
  if (/\([^)]*\)/.test(texto)) falhas.push("tem parênteses");
  if (/https?:\/\/|www\./i.test(texto)) falhas.push("tem link");

  // Uma mensagem, uma oportunidade: falar de outro serviço só é aceito
  // quando é justamente o serviço da oportunidade escolhida.
  if (dossie.oportunidade.id !== "atendimento" && OUTROS_SERVICOS.test(texto)) {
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
): Promise<{
  verificacoes: Record<string, boolean>;
  falhas: string[];
  avisos: string[];
} | null> {
  const chave = chaveDaGroq();
  if (!chave) return null;
  const modelo = process.env.GROQ_MODELO_REVISOR || "openai/gpt-oss-20b";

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
          max_completion_tokens: 700,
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

Seja literal e exigente. Na dúvida sobre uma afirmação, considere que NÃO está comprovada.`,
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
    for (const c of CRITERIOS) {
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

export async function gerarAbordagem(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
  canal: CanalId,
  remetente: Remetente,
  observacao?: string | null,
): Promise<Abordagem> {
  // Site que nem abriu no diagnóstico não vale mais 5 segundos de espera.
  const perfil =
    negocio.site && !(diagnostico && !diagnostico.alcancavel)
      ? await perfilDoSite(negocio.site)
      : null;

  const dossie = montarDossie(negocio, diagnostico, {
    perfil,
    observacao,
    redePeloSite: sinaisDeRedeNoSite(perfil),
  });

  let texto: string | null = null;
  let correcao: string | undefined;
  let revisao: Revisao | null = null;

  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    texto = await escreverMensagem(
      negocio,
      diagnostico,
      canal,
      remetente,
      { perfil, observacao, dossie },
      correcao,
    );
    if (!texto) break;

    const local = checagemLocal(dossie, texto);
    const ia = await revisarComIa(dossie, texto);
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

  return { dossie, texto, revisao, perfil };
}
