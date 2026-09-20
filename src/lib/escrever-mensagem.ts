import { MOTIVO_FRASE, detectarMotivo } from "./motivo";
import { dorDoLead } from "./nichos";
import { segmentoEmPortugues } from "./segmentos";
import type { CanalId, Diagnostico, Negocio } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  UMA MENSAGEM PARA CADA LUGAR, E NÃO UM MODELO COM O NOME TROCADO
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele em 14/09/2026: "eu quero que cada mensagem seja
///  personalizada para o lugar (...) não só substituindo o nome".
///
///  Os modelos por motivo continuam existindo e são o que aparece se a IA
///  falhar. Esta função escreve por cima deles quando consegue.
///
///  ── O que a IA recebe ──
///
///  Só FATOS que o sistema conferiu: nome, ramo, cidade, se tem site, o
///  que foi medido no site, se tem Instagram. Ela não recebe o site
///  inteiro nem pode abrir nada.
///
///  ── O que ela não pode fazer, e por quê ──
///
///  O exemplo que ele deu dizia "eu gostei muito do trabalho de vocês" e
///  "percebi o quão bom e profissional vocês são". Ninguém olhou o
///  trabalho de ninguém: a mensagem sai escrita por um programa. Elogiar
///  o que não foi visto é inventar, e quem responde "qual trabalho?"
///  queima o contato. Então ela pode ser calorosa, mas só afirma o que
///  está nos fatos.
///
///  ── Variedade ──
///
///  Além de ser o pedido dele, texto idêntico enviado para dezenas de
///  números é justamente o padrão que o WhatsApp trata como disparo em
///  massa. Cada chamada sorteia um jeito de abrir e de fechar, e a
///  temperatura é alta.
///
///  ── Por que Groq, e a cota ──
///
///  É a conta gratuita que já atende o chatbot. Na Groq a cota é por
///  modelo, então usar o mesmo modelo do chatbot divide a cota com ele.
///  Cada mensagem gasta uns 900 tokens, pouco perto do limite diário, mas
///  o modelo fica configurável em GROQ_MODELO_MENSAGEM para separar os dois
///  se o chatbot começar a esbarrar no limite.

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const MODELO_PADRAO = "openai/gpt-oss-120b";
const TEMPO_LIMITE_MS = 25_000;

export class IaSemChave extends Error {
  constructor() {
    super("GROQ_API_KEY não configurada");
  }
}

export type Remetente = {
  nome: string;
  empresa: string;
};

const ABERTURAS = [
  "Cumprimente pelo período do dia e se apresente numa frase curta, depois vá ao negócio.",
  "Comece pelo que foi observado sobre o negócio, e só depois diga quem você é.",
  "Cumprimente citando o nome do negócio, e se apresente logo em seguida.",
  "Comece com uma pergunta curta e natural sobre como os clientes encontram o negócio, e se apresente depois.",
];

const FECHAMENTOS = [
  "Feche perguntando se faz sentido para eles, sem pedir reunião.",
  "Feche oferecendo um diagnóstico rápido e sem custo, e pergunte se eles têm interesse.",
  "Feche dizendo que dá para mostrar num diagnóstico sem custo como ficaria para o caso deles, e pergunte se querem.",
  "Feche dizendo que fica à espera de uma resposta, sem pressionar.",
];

function sortear<T>(lista: readonly T[]): T {
  return lista[Math.floor(Math.random() * lista.length)];
}

function periodoDoDia(): string {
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

/// O nome pelo qual o lugar é chamado: a parte antes de " - ", " | " ou
/// " – ", quando essa parte não fica curta demais para identificar o lugar.
export function nomeCurto(nome: string): string {
  const primeiro = nome.split(/\s+[-–—|]\s+/)[0]?.trim() ?? nome;
  return primeiro.length >= 3 ? primeiro : nome.trim();
}

/// O que se sabe de verdade sobre o negócio, em frases que a IA não tem
/// como interpretar errado.
export function fatosDoNegocio(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
): string[] {
  const fatos: string[] = [];
  const segmento = segmentoEmPortugues(negocio.categoria);

  // "Bem Bonita - Moda e Beleza" vira "Bem Bonita": é como as pessoas chamam
  // o lugar, e o hífen com espaços lê como travessão dentro da mensagem.
  fatos.push(`Nome do negócio: ${nomeCurto(negocio.nome)}`);
  if (segmento) fatos.push(`Ramo: ${segmento}`);
  if (negocio.cidade) fatos.push(`Cidade: ${negocio.cidade}`);

  if (negocio.instagram) {
    fatos.push(`Tem Instagram: @${negocio.instagram}`);
  } else {
    fatos.push("Instagram: não encontrado");
  }

  // ═══════════════════════════════════════════════════════════
  //  A DOR DO RAMO, QUE NÃO É A DOR DAQUELA EMPRESA
  // ═══════════════════════════════════════════════════════════
  //
  //  Até aqui os fatos diziam o que o sistema MEDIU sobre aquele
  //  negócio: tem site, não tem, carrega em tantos segundos. Isso é sob
  //  medida e continua sendo o principal.
  //
  //  O que faltava era o ramo. A mensagem para um escritório de
  //  advocacia e a para uma lanchonete saíam da mesma forma, falando de
  //  site em geral, quando o que move os dois donos é bem diferente.
  //
  //  E no caso da advocacia, que é o nicho da VOULT, não é só pontaria:
  //  a publicidade de advogado é regulada pela OAB, e prometer "mais
  //  clientes" para um escritório é a maneira mais rápida de queimar o
  //  contato com quem conhece a própria regra. A frase do catálogo
  //  carrega esse limite junto.
  //
  //  Vai como CONTEXTO do ramo, nunca como afirmação sobre a empresa,
  //  pela mesma razão de sempre: ninguém olhou o trabalho deles.
  const dor = dorDoLead(negocio.categoria);
  if (dor) fatos.push(`Como este ramo é procurado: ${dor}`);

  const motivo = detectarMotivo(negocio, diagnostico);
  if (!negocio.site) {
    // O "não tem site" é dedução de uma fonte que quase nunca preenche
    // esse campo, e já rendeu o "tá mal informado" de quem tinha site.
    fatos.push(
      "Site: não foi encontrado um site do negócio na busca. Diga isso como algo que você não encontrou, nunca como certeza de que não existe.",
    );
  } else {
    fatos.push(`Tem site: ${negocio.site}`);
    if (diagnostico) {
      if (!diagnostico.alcancavel) {
        fatos.push("Medido: o site não abriu quando foi testado.");
      } else if (diagnostico.tempoCarregamentoMs !== null) {
        const s = (diagnostico.tempoCarregamentoMs / 1000)
          .toFixed(1)
          .replace(".", ",");
        fatos.push(`Medido: o site levou ${s} segundos para carregar.`);
      }
      if (motivo !== "sem_problema_claro" && motivo !== "site_fora_do_ar") {
        fatos.push(`Problema principal medido: ${MOTIVO_FRASE[motivo]}.`);
      }
      if (motivo === "sem_problema_claro") {
        fatos.push(
          "O site não tem problema técnico evidente. Fale de aparecer mais no Google e de receber contato pelo site, sem criticar o site.",
        );
      }
    }
  }

  return fatos;
}

function instrucoes(canal: CanalId, remetente: Remetente): string {
  const incluirLink = canal !== "instagram";
  const meio =
    canal === "whatsapp"
      ? "WhatsApp"
      : canal === "instagram"
        ? "direct do Instagram"
        : "e-mail";

  return `Você escreve UMA mensagem de primeiro contato comercial, em português do Brasil, que ${remetente.nome} vai enviar pelo ${meio} para um negócio local.

QUEM ESCREVE
${remetente.nome}, responsável pela ${remetente.empresa}, uma empresa de tecnologia da região que faz sites com domínio próprio, automação de atendimento e presença no Google. Escreva na primeira pessoa, como ele.

REGRAS QUE NÃO PODEM SER QUEBRADAS
1. Use somente os FATOS recebidos. Nunca diga que viu fotos, trabalhos, avaliações, clientes, serviços, preços ou a qualidade do negócio. Não elogie o trabalho deles, porque ninguém viu. Pode ser simpático sem afirmar nada que não esteja nos fatos.
2. Nunca fale de preço, valor, desconto ou prazo.
3. Português correto, com acento e concordância. Trate o negócio por "vocês".
4. Sem travessão, sem emoji, sem lista, sem hashtag.
5. Nunca use: "prezado", "solução", "alavancar", "impulsionar", "presença digital robusta", "como posso ajudar", "espero que esteja bem".
6. Escreva o nome do negócio exatamente como está nos fatos, no máximo uma vez.
7. Entre 60 e 110 palavras, em 2 ou 3 parágrafos curtos.
10. Nunca peça reunião, ligação, horário ou visita. O convite é sempre para um diagnóstico rápido e sem custo, ou para a pessoa responder se tem interesse.
11. Sem parênteses. Escreva o @ do Instagram solto na frase.
12. Não comece a mensagem chamando o negócio pelo nome, como se fosse uma pessoa. O nome aparece dentro de uma frase.
13. Frases naturais, como uma pessoa escreveria. Nunca "notei que não encontrei"; prefira "procurei e não achei um site de vocês".
8. Diga em algum momento "Sou o ${remetente.nome}, responsável pela ${remetente.empresa}" ou uma variação natural disso.
${incluirLink ? `9. Cite uma vez o site www.voult.net.br como lugar para ver como a ${remetente.empresa} trabalha.` : "9. Não coloque link nenhum."}

O ARGUMENTO
Se o negócio não tem site e tem Instagram: o trabalho deles fica só no Instagram, e uma página própria, com domínio, aparece no Google para quem procura esse tipo de serviço na cidade.
Se não tem site nem Instagram: quem procura no Google não encontra o negócio.
Se tem site com problema medido: use o problema medido, com o número quando houver.

O RAMO
Quando os fatos trouxerem "Como este ramo é procurado", use isso para escolher o ângulo da mensagem, porque é o que aquele dono já sabe que é o problema dele. Fale do mercado dele, nunca do negócio dele: "quem procura advogado pesquisa antes de ligar" pode ser dito, "vocês não estão sendo encontrados" não pode, porque ninguém mediu isso. Se essa frase trouxer uma restrição, ela vale acima de qualquer outra instrução deste texto.

VARIE A ESCRITA
Cada mensagem precisa soar diferente das outras, com outra estrutura e outras palavras, e não o mesmo texto com o nome trocado.

Responda só com o texto da mensagem, sem aspas e sem comentário.`;
}

/// Tira o que a regra proíbe mesmo que o modelo escorregue, e recusa o
/// texto quando ele fala de dinheiro.
export function limparMensagem(bruto: string): string | null {
  let texto = bruto
    .trim()
    .replace(/^["“”']+|["“”']+$/g, "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (/R\$|\breais\b|desconto|\bpreço\b|\bvalor(es)?\b/i.test(texto)) return null;
  if (/marcar (um|uma)? ?(horário|reunião|call|ligação|visita)|\breunião\b/i.test(texto)) return null;
  texto = texto.replace(/\s*\((@[\w.]+)\)/g, " $1");
  if (texto.length < 120) return null;
  if (texto.length > 1400) texto = texto.slice(0, 1400);
  return texto;
}

export async function escreverMensagem(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
  canal: CanalId,
  remetente: Remetente,
): Promise<string | null> {
  const chave = process.env.GROQ_API_KEY;
  if (!chave) throw new IaSemChave();

  const modelo = process.env.GROQ_MODELO_MENSAGEM || MODELO_PADRAO;
  const fatos = fatosDoNegocio(negocio, diagnostico);

  const usuario = `FATOS
${fatos.map((f) => `- ${f}`).join("\n")}

Cumprimento para usar, se for cumprimentar: ${periodoDoDia()}
Como abrir: ${sortear(ABERTURAS)}
Como fechar: ${sortear(FECHAMENTOS)}`;

  const corpo: Record<string, unknown> = {
    model: modelo,
    temperature: 1,
    max_completion_tokens: 1200,
    messages: [
      { role: "system", content: instrucoes(canal, remetente) },
      { role: "user", content: usuario },
    ],
  };
  // Os modelos gpt-oss pensam antes de responder, e o pensamento gasta o
  // mesmo limite de tokens da resposta. Pensamento curto basta aqui.
  if (modelo.startsWith("openai/gpt-oss")) corpo.reasoning_effort = "low";

  const chamar = async (payload: Record<string, unknown>) => {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);
    try {
      return await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${chave}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controle.signal,
      });
    } finally {
      clearTimeout(relogio);
    }
  };

  let resposta = await chamar(corpo);

  // Se o parâmetro de pensamento não for aceito por este modelo, tenta de
  // novo sem ele em vez de desistir.
  if (resposta.status === 400 && "reasoning_effort" in corpo) {
    const semPensamento = { ...corpo };
    delete semPensamento.reasoning_effort;
    resposta = await chamar(semPensamento);
  }

  if (!resposta.ok) {
    const detalhe = await resposta.text().catch(() => "");
    console.warn("A IA não escreveu a mensagem:", resposta.status, detalhe.slice(0, 300));
    return null;
  }

  const dados = (await resposta.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const texto = dados.choices?.[0]?.message?.content ?? "";
  return limparMensagem(texto);
}
