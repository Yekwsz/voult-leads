import type { Negocio } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  A FRASE QUE SÓ SERVE PARA AQUELE NEGÓCIO
/// ══════════════════════════════════════════════════════════════
///
///  O formato de mensagem aprovado exige "uma observação específica e real
///  sobre o negócio, nunca genérica". O sistema sozinho só cumpre isso
///  quando existe defeito técnico medido: sem site, site lento, sem versão
///  de celular.
///
///  Quando o site do lead está em ordem, a mensagem caía no genérico, que é
///  justamente o que o formato manda evitar. Este módulo resolve isso: lê o
///  texto do site que o diagnóstico já baixou e escreve uma linha sobre
///  AQUELE negócio.
///
///  Exemplo real, gerado no teste desta implementação:
///
///    "Notei que o site da Barbearia Velho Tranquilo, na Rua Ipiranga,
///     leva 6,2 segundos para carregar no celular."
///
///  A rua veio do texto do site; os 6,2 segundos vieram da medição. Nenhum
///  dos dois estava disponível para a mensagem antes.
///
///  ── Por que Gemini e não Claude ──
///
///  O Claude escreve melhor, e isso foi dito ao dono. Mas ele está sem
///  caixa, e a camada gratuita do Google AI Studio não pede cartão. Trocar
///  de provedor depois é mudar esta função e nada mais, porque nenhum outro
///  arquivo sabe que existe IA no sistema.

/// `gemini-2.5-flash` foi descontinuado para contas novas em 2026 e responde
/// 404 com um recado apontando o substituto. Se este sair do ar também, o
/// erro dirá qual é o próximo.
const MODELO = "gemini-3.6-flash";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`;

/// O modelo pensa antes de responder, e o pensamento consome o mesmo
/// orçamento da resposta. Com 200, ele gastou 193 pensando e devolveu duas
/// palavras. Este teto é folgado de propósito.
const MAX_TOKENS = 1200;

/// 30s e nao 15s: sem um problema tecnico para se apoiar, o modelo pensa
/// mais para achar sozinho o que dizer, e estourava o limite justamente no
/// caso em que ele e mais necessario.
const TEMPO_LIMITE_MS = 30_000;

/// Quanto do site vai para o modelo. O suficiente para ele achar o que o
/// negócio faz, sem mandar a página inteira e gastar com menu e rodapé.
const MAX_CARACTERES_SITE = 3000;

const INSTRUCAO = `Voce escreve UMA frase de abordagem comercial para um negocio local brasileiro, em portugues do Brasil.

REGRAS:
1. Cite algo REAL e ESPECIFICO do negocio, tirado do texto do site. Nunca generico.
2. Uma frase so, no maximo 25 palavras.
3. Nunca use travessao. Use virgula ou ponto.
4. Nao elogie, nao venda, nao ofereca nada. So constate o que voce observou.
5. Se o texto nao permitir nada especifico, responda exatamente: SEM OBSERVACAO`;

/// Tira etiquetas, script e estilo, e devolve só o texto que uma pessoa
/// leria. Mandar HTML cru gastaria o dobro de tokens com colchete e classe.
export function textoDoSite(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CARACTERES_SITE);
}

/// Escreve a observação específica, ou devolve null.
///
/// Null não é falha: é o caminho normal quando não há chave configurada,
/// quando o lead não tem site, ou quando o modelo não achou nada concreto
/// para dizer. Quem chama continua com o texto por motivo, que é como o
/// sistema funcionava antes disto existir. Nada aqui pode impedir uma
/// mensagem de sair.
export async function escreverObservacao(
  negocio: Negocio,
  textoSite: string | null,
  problemaMedido: string | null,
): Promise<string | null> {
  const chave = process.env.GOOGLE_AI_API_KEY;
  if (!chave) return null;

  // Sem material sobre o negócio, a IA inventaria. Melhor não chamar.
  if (!textoSite || textoSite.length < 120) return null;

  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);

  try {
    const resposta = await fetch(`${ENDPOINT}?key=${chave}`, {
      method: "POST",
      signal: controle.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCAO }] },
        contents: [
          {
            parts: [
              {
                text: [
                  `Negocio: ${negocio.nome}`,
                  `Nicho: ${negocio.categoria}`,
                  `Cidade: ${negocio.cidade}, ${negocio.uf}`,
                  problemaMedido
                    ? `Problema medido no site: ${problemaMedido}`
                    : "Nenhum problema tecnico medido no site.",
                  "",
                  "Texto do site:",
                  textoSite,
                ].join("\n"),
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.7, maxOutputTokens: MAX_TOKENS },
      }),
    });

    if (!resposta.ok) {
      console.warn(`IA respondeu ${resposta.status} ao escrever observação.`);
      return null;
    }

    const dados = (await resposta.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const texto = dados.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!texto || texto.includes("SEM OBSERVACAO")) return null;

    // O modelo às vezes devolve entre aspas ou com espaço sobrando.
    const limpo = texto
      .replace(/^["'`]+|["'`]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

    // Frase comprida demais não é observação, é parágrafo: descarta em vez
    // de colar um texto que quebra o formato da mensagem.
    if (limpo.length > 260) return null;

    return limpo;
  } catch (e) {
    console.warn("Não consegui escrever a observação:", e);
    return null;
  } finally {
    clearTimeout(relogio);
  }
}
