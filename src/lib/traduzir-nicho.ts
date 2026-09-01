/// ══════════════════════════════════════════════════════════════
///  O NICHO QUE A PESSOA DIGITA NÃO É O QUE A FONTE ENTENDE
/// ══════════════════════════════════════════════════════════════
///
///  O OpenStreetMap não conhece "consultório odontológico". Ele conhece
///  `amenity=dentist`. A Geoapify não conhece "pet shop", conhece
///  `pet.shop`. Até agora essa tradução era uma lista fixa de 12 nichos
///  escrita à mão, e tudo que caísse fora dela virava busca por nome, que
///  rende quase nada.
///
///  Foi exatamente isso que aconteceu: "consultório odontológico" em
///  Canoas devolveu DOIS resultados, não porque a cidade tenha dois
///  dentistas, mas porque a pergunta foi feita errado.
///
///  Este módulo entrega a pergunta certa para qualquer nicho digitado.
///
///  ── Por que a resposta é conferida em vez de aceita ──
///
///  Modelo inventa etiqueta que não existe, e etiqueta inventada não dá
///  erro: dá zero resultado, silenciosamente, que é o pior tipo de falha
///  para quem está esperando lead. Por isso tudo que volta passa por uma
///  lista do que as fontes realmente usam, e o que não bate é descartado.

const MODELO = "gemini-3.6-flash";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`;
const TEMPO_LIMITE_MS = 30_000;

/// Chaves que o OpenStreetMap usa para negócio. Etiqueta com chave fora
/// desta lista é invenção do modelo, e vai fora.
const CHAVES_VALIDAS = new Set([
  "shop",
  "amenity",
  "office",
  "healthcare",
  "leisure",
  "craft",
  "tourism",
  "club",
]);

/// Raízes de categoria da Geoapify. Mesma checagem, do outro lado.
const RAIZES_GEOAPIFY = new Set([
  "commercial",
  "service",
  "healthcare",
  "office",
  "catering",
  "leisure",
  "sport",
  "pet",
  "education",
  "entertainment",
  "accommodation",
  "building",
  "activity",
]);

export type NichoTraduzido = {
  /// Filtros prontos do Overpass, no formato `["shop"="hairdresser"]`.
  etiquetasOSM: string[];
  /// Categorias da Geoapify, separadas por vírgula na consulta.
  categoriasGeoapify: string[];
  /// Termos parecidos, para a busca cobrir o leque em vez de um ponto só.
  nichosParecidos: string[];
};

const INSTRUCAO = `Voce traduz um nicho de negocio brasileiro para as etiquetas tecnicas usadas por bases de mapa.

Responda SOMENTE um JSON valido, sem texto antes ou depois, neste formato:
{"osm":[["shop","hairdresser"],["shop","beauty"],["shop","massage"]],"geoapify":["service.beauty","service.beauty.hairdresser"],"parecidos":["barbearia","cabeleireiro","estetica"]}

REGRAS:
1. "osm": pares [chave,valor] reais do OpenStreetMap. Chave so pode ser shop, amenity, office, healthcare, leisure, craft, tourism ou club.
2. "geoapify": categorias reais da Geoapify Places API, com ponto separando os niveis.
3. INCLUA TAMBEM as etiquetas dos nichos VIZINHOS, aqueles que um vendedor de sites abordaria na mesma leva. Para "salao de beleza", inclua barbearia, estetica e manicure. Para "odontologia", inclua clinica e consultorio medico. De 4 a 10 etiquetas no total, cobrindo o leque.
4. "parecidos": ate 6 nichos brasileiros vizinhos, em portugues e minusculas. Servem para mostrar ao usuario o que foi incluido na busca.
5. Nunca invente etiqueta. Se nao souber, devolva lista vazia em vez de chutar. Etiqueta inventada nao da erro, da zero resultado em silencio, que e pior.`;

/// Tradução não muda. Guardar em memória evita gastar cota perguntando
/// duas vezes o mesmo nicho na mesma sessão do servidor.
const memoria = new Map<string, NichoTraduzido>();

/// ══════════════════════════════════════════════════════════════
///  FALHA TAMBÉM PRECISA SER LEMBRADA
/// ══════════════════════════════════════════════════════════════
///
///  A camada gratuita do Google AI devolve 429 quando é chamada demais em
///  pouco tempo. Sem lembrar disso, cada rodada da busca perguntava de
///  novo o mesmo nicho, levava 429 de novo, e ainda esperava o tempo
///  limite antes de desistir. Medido em 2026-09-01: dez rodadas, dez
///  tentativas, dez falhas, e a busca gastando segundos com uma resposta
///  que já se sabia que não viria.
///
///  Cinco minutos atravessam uma busca inteira sem reperguntar, e são
///  curtos o bastante para a próxima busca tentar de novo, já que o limite
///  do Google se renova por minuto.
const FALHAS_VALEM_MS = 5 * 60_000;
const falhas = new Map<string, number>();

export async function traduzirNicho(
  nicho: string,
): Promise<NichoTraduzido | null> {
  const chaveMemoria = nicho.trim().toLowerCase();
  const guardado = memoria.get(chaveMemoria);
  if (guardado) return guardado;

  const falhouEm = falhas.get(chaveMemoria);
  if (falhouEm && Date.now() - falhouEm < FALHAS_VALEM_MS) return null;

  const chave = process.env.GOOGLE_AI_API_KEY;
  if (!chave) return null;

  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);

  try {
    const resposta = await fetch(`${ENDPOINT}?key=${chave}`, {
      method: "POST",
      signal: controle.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCAO }] },
        contents: [{ parts: [{ text: `Nicho: ${nicho}` }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 1200 },
      }),
    });
    if (!resposta.ok) {
      console.warn(`IA respondeu ${resposta.status} ao traduzir nicho.`);
      falhas.set(chaveMemoria, Date.now());
      return null;
    }

    const dados = (await resposta.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const bruto = dados.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

    // O modelo às vezes embrulha o JSON em bloco de código.
    const inicio = bruto.indexOf("{");
    const fim = bruto.lastIndexOf("}");
    if (inicio < 0 || fim <= inicio) return null;

    const json = JSON.parse(bruto.slice(inicio, fim + 1)) as {
      osm?: [string, string][];
      geoapify?: string[];
      parecidos?: string[];
    };

    // ═══ A CONFERÊNCIA, QUE É O CORAÇÃO DESTE ARQUIVO ═══
    //
    // Etiqueta inventada não dá erro: dá zero resultado em silêncio. O que
    // não bate com o vocabulário real das fontes é descartado aqui, e não
    // descoberto depois numa busca vazia.
    const etiquetasOSM = (json.osm ?? [])
      .filter(
        (par) =>
          Array.isArray(par) &&
          par.length === 2 &&
          CHAVES_VALIDAS.has(par[0]) &&
          /^[a-z_]{2,40}$/.test(par[1]),
      )
      .map(([k, v]) => `["${k}"="${v}"]`);

    const categoriasGeoapify = (json.geoapify ?? []).filter(
      (c) =>
        typeof c === "string" &&
        /^[a-z_.]{3,60}$/.test(c) &&
        RAIZES_GEOAPIFY.has(c.split(".")[0]),
    );

    const nichosParecidos = (json.parecidos ?? [])
      .filter((n) => typeof n === "string" && n.length >= 3 && n.length <= 40)
      .slice(0, 6);

    // Tradução que não rendeu etiqueta nenhuma não serve de nada: melhor
    // devolver null e deixar a lista fixa assumir.
    if (etiquetasOSM.length === 0 && categoriasGeoapify.length === 0) {
      return null;
    }

    const traduzido = { etiquetasOSM, categoriasGeoapify, nichosParecidos };
    memoria.set(chaveMemoria, traduzido);
    return traduzido;
  } catch (e) {
    console.warn("Não consegui traduzir o nicho:", e);
    falhas.set(chaveMemoria, Date.now());
    return null;
  } finally {
    clearTimeout(relogio);
  }
}
