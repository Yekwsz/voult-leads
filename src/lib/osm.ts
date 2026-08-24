import { normalizarUsername } from "./instagram";
import type { Negocio } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  FONTE GRATUITA: OPENSTREETMAP
/// ══════════════════════════════════════════════════════════════
///
///  Sem chave, sem cadastro, sem cartão. Dados sob licença ODbL, que
///  exige creditar o OpenStreetMap — o rodapé da lista faz isso.
///
///  A COBERTURA É MUITO MENOR QUE A DO GOOGLE, e isso não é ajustável.
///  Medido em Canoas/RS para salão + estética + odontologia: 13 lugares
///  no total, 11 com nome, 4 com telefone. A mesma busca no Google Places
///  devolve dezenas. O OSM é mapeado por voluntários; telefone e site são
///  campos opcionais que a maioria dos registros não tem.
///
///  Serve para: testar o fluxo inteiro com empresas reais, hoje, sem gastar.
///  Não serve para: volume de prospecção diária.
///
///  Quando o Google Places estiver configurado, ele vira a fonte padrão.

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const OVERPASS = "https://overpass-api.de/api/interpreter";

/// Ambos os serviços são mantidos por doação e pedem identificação de quem
/// chama. Omitir isso é o caminho mais curto para levar bloqueio.
const AGENTE = "voult-leads/0.1 (+https://voult.net.br)";

/// Nicho em português → etiquetas do OSM. O OSM não conhece "clínica de
/// estética"; conhece `shop=beauty`. Sem esse mapa a busca não acha nada.
const ETIQUETAS: { termos: string[]; filtros: string[] }[] = [
  { termos: ["estética", "estetica"], filtros: ['["shop"="beauty"]'] },
  {
    termos: ["salão", "salao", "cabeleireiro", "barbearia", "barbeiro"],
    filtros: ['["shop"="hairdresser"]'],
  },
  {
    termos: ["odonto", "dentista", "dentário", "dentario"],
    filtros: ['["amenity"="dentist"]'],
  },
  {
    termos: ["fisioterapia", "fisioterapeuta"],
    filtros: ['["healthcare"="physiotherapist"]'],
  },
  {
    termos: ["pet", "veterinár", "veterinar"],
    filtros: ['["shop"="pet"]', '["amenity"="veterinary"]'],
  },
  {
    termos: ["oficina", "mecânic", "mecanic", "auto center"],
    filtros: ['["shop"="car_repair"]'],
  },
  {
    termos: ["advocacia", "advogad", "jurídic", "juridic"],
    filtros: ['["office"="lawyer"]'],
  },
  {
    termos: ["contabilidade", "contador", "contábil", "contabil"],
    filtros: ['["office"="accountant"]'],
  },
  {
    termos: ["academia", "musculação", "musculacao", "crossfit"],
    filtros: ['["leisure"="fitness_centre"]'],
  },
  {
    termos: ["restaurante", "lanchonete"],
    filtros: ['["amenity"="restaurant"]'],
  },
  { termos: ["farmácia", "farmacia"], filtros: ['["amenity"="pharmacy"]'] },
  {
    termos: ["clínica", "clinica", "consultório", "consultorio"],
    filtros: ['["amenity"="clinic"]'],
  },
];

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/// Palavras curtas demais ("de", "e") em regex de nome trazem a cidade
/// inteira. Só termos com peso entram na busca por nome.
function palavrasUteis(categoria: string): string[] {
  const ignorar = new Set([
    "de",
    "da",
    "do",
    "das",
    "dos",
    "e",
    "em",
    "a",
    "o",
    "as",
    "os",
    "para",
    "com",
    "clinica",
    "clínica",
    "escritorio",
    "escritório",
    "consultorio",
    "consultório",
    "loja",
    "casa",
    "centro",
    "servico",
    "serviço",
    "servicos",
    "serviços",
  ]);
  return categoria
    .toLowerCase()
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 4 && !ignorar.has(p));
}

/// Monta TODOS os filtros que podem achar este nicho, não só um.
///
/// A versão anterior devolvia a etiqueta casada OU a busca por nome, nunca
/// as duas. Isso perdia dois grupos grandes: quem está com etiqueta
/// genérica (`shop=yes`) mas tem o nicho no nome, e quem tem a etiqueta
/// certa mas nome que não bate. Agora as duas rodam juntas, e o resultado
/// é deduplicado pelo id do OSM.
function filtrosParaNicho(categoria: string): string[] {
  const alvo = categoria.toLowerCase();
  const filtros: string[] = [];

  const casado = ETIQUETAS.find((e) => e.termos.some((t) => alvo.includes(t)));
  if (casado) filtros.push(...casado.filtros);

  for (const palavra of palavrasUteis(categoria)) {
    filtros.push(`["name"~"${escaparRegex(palavra)}",i]`);
  }

  // Nicho sem etiqueta conhecida e sem palavra útil: procura o texto inteiro.
  if (filtros.length === 0) {
    filtros.push(`["name"~"${escaparRegex(categoria)}",i]`);
  }

  return filtros;
}

export type Caixa = {
  sul: number;
  oeste: number;
  norte: number;
  leste: number;
};

export class CidadeNaoEncontrada extends Error {
  constructor(cidade: string) {
    super(`Não encontrei "${cidade}" no OpenStreetMap.`);
  }
}

export class OverpassIndisponivel extends Error {
  constructor() {
    super(
      "O servidor do OpenStreetMap está ocupado. Tente de novo em alguns minutos.",
    );
  }
}

export async function localizarCidade(
  cidade: string,
  uf: string,
): Promise<Caixa> {
  const params = new URLSearchParams({
    city: cidade,
    state: uf,
    country: "Brazil",
    format: "json",
    limit: "1",
  });

  const resposta = await fetch(`${NOMINATIM}?${params}`, {
    headers: { "User-Agent": AGENTE },
  });
  if (!resposta.ok) throw new CidadeNaoEncontrada(cidade);

  const dados = (await resposta.json()) as {
    boundingbox?: [string, string, string, string];
  }[];
  const caixa = dados[0]?.boundingbox;
  if (!caixa) throw new CidadeNaoEncontrada(cidade);

  return {
    sul: Number(caixa[0]),
    norte: Number(caixa[1]),
    oeste: Number(caixa[2]),
    leste: Number(caixa[3]),
  };
}

type Elemento = {
  type: string;
  id: number;
  tags?: Record<string, string>;
};

export function telefoneDe(tags: Record<string, string>): string | null {
  return (
    tags["contact:phone"] ??
    tags.phone ??
    tags["contact:mobile"] ??
    tags.mobile ??
    null
  );
}

export function siteDe(tags: Record<string, string>): string | null {
  const bruto = tags["contact:website"] ?? tags.website;
  if (!bruto) return null;
  // Alguns registros trazem várias URLs separadas por ponto e vírgula.
  return bruto.split(";")[0].trim() || null;
}

export function instagramDe(tags: Record<string, string>): string | null {
  const bruto = tags["contact:instagram"] ?? tags["instagram"];
  return bruto ? normalizarUsername(bruto.split(";")[0]) : null;
}

function enderecoDe(
  tags: Record<string, string>,
  cidade: string,
  uf: string,
): string {
  const rua = tags["addr:street"];
  const numero = tags["addr:housenumber"];
  const bairro = tags["addr:suburb"] ?? tags["addr:neighbourhood"];
  const partes = [
    rua && numero ? `${rua}, ${numero}` : rua,
    bairro,
    `${cidade}, ${uf}`,
  ].filter(Boolean);
  return partes.join(", ");
}

export async function buscarNegociosOSM(
  categoria: string,
  cidade: string,
  uf: string,
): Promise<Negocio[]> {
  const caixa = await localizarCidade(cidade, uf);
  const bbox = `${caixa.sul},${caixa.oeste},${caixa.norte},${caixa.leste}`;

  const consultas = filtrosParaNicho(categoria)
    .map((filtro) => `nwr${filtro}(${bbox});`)
    .join("");
  const query = `[out:json][timeout:60];(${consultas});out center tags;`;

  const resposta = await fetch(OVERPASS, {
    method: "POST",
    headers: {
      "User-Agent": AGENTE,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ data: query }),
  });

  // Sob carga o Overpass devolve 200 com uma página de erro em XML.
  const texto = await resposta.text();
  if (!resposta.ok || !texto.trimStart().startsWith("{")) {
    throw new OverpassIndisponivel();
  }

  const dados = JSON.parse(texto) as { elements?: Elemento[] };

  // Etiqueta e nome podem casar no mesmo negócio: o Overpass devolve ele
  // uma vez por filtro que bateu.
  const unicos = new Map<string, Elemento>();
  for (const e of dados.elements ?? []) {
    if (e.tags?.name) unicos.set(`${e.type}-${e.id}`, e);
  }

  return [...unicos.values()].map((e) => {
    const tags = e.tags!;
    return {
      placeId: `osm-${e.type}-${e.id}`,
      nome: tags.name,
      endereco: enderecoDe(tags, cidade, uf),
      cidade,
      uf,
      telefone: telefoneDe(tags),
      site: siteDe(tags),
      instagram: instagramDe(tags),
      // O OSM não guarda avaliação: esses campos só existem no Google.
      nota: null,
      totalAvaliacoes: null,
      categoria,
    } satisfies Negocio;
  });
}
