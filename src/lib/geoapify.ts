import { emailDe } from "./email";
import { UFS } from "./estados";
import {
  CidadeNaoEncontrada,
  instagramDe,
  mesmoNome,
  origemTelefoneDe,
  siteDe,
  telefoneDe,
} from "./osm";
import type { Negocio } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  FONTE GRATUITA: GEOAPIFY PLACES API
/// ══════════════════════════════════════════════════════════════
///
///  Sem cartão, sem cobrança: 3.000 requisições/dia grátis para sempre
///  (myprojects.geoapify.com). Entrou no lugar da Google Places API porque,
///  desde fev/2025, o Google exige conta de faturamento completa (não-trial)
///  para liberar qualquer chamada. Ver o comentário no topo de places.ts.
///
///  DIFERENÇA IMPORTANTE: a Geoapify não tem busca por texto livre como o
///  Google ("estética em Canoas"). Ela busca por CATEGORIA dentro de uma
///  área. Por isso existe o mapeamento CATEGORIAS abaixo, mesma ideia do
///  ETIQUETAS em osm.ts, adaptada ao vocabulário de categorias da Geoapify
///  (https://apidocs.geoapify.com/docs/places/#categories). Nicho fora do
///  mapa cai numa busca ampla (várias categorias-mãe) combinada com o
///  parâmetro `name`, que filtra por texto dentro dessa busca ampla.
///
///  Cobertura de telefone/site/Instagram: a Geoapify também é alimentada
///  pelo OpenStreetMap, então os mesmos campos que osm.ts já sabe ler
///  (contact:phone, website, contact:instagram) aparecem aqui dentro de
///  `properties.datasource.raw` quando existem. As funções de extração são
///  as mesmas.

const ENDPOINT = "https://api.geoapify.com/v2/places";
const GEOCODIFICADOR = "https://api.geoapify.com/v1/geocode/search";

export class GeoapifySemChave extends Error {
  constructor() {
    super("GEOAPIFY_API_KEY não está configurada");
  }
}

/// Nicho em português para categorias da Geoapify. Cobre os mesmos nichos
/// do mapeamento do OSM (osm.ts) para manter as duas fontes consistentes.
const CATEGORIAS: { termos: string[]; categorias: string[] }[] = [
  { termos: ["estética", "estetica"], categorias: ["service.beauty"] },
  {
    termos: ["salão", "salao", "cabeleireiro", "barbearia", "barbeiro"],
    categorias: ["service.beauty.hairdresser"],
  },
  {
    termos: ["odonto", "dentista", "dentário", "dentario"],
    categorias: ["healthcare.dentist"],
  },
  {
    termos: ["fisioterapia", "fisioterapeuta"],
    categorias: ["healthcare.clinic_or_praxis.general"],
  },
  {
    termos: ["pet", "veterinár", "veterinar"],
    categorias: ["pet.veterinary", "pet.shop"],
  },
  {
    termos: ["oficina", "mecânic", "mecanic", "auto center"],
    categorias: ["service.vehicle.repair.car"],
  },
  {
    termos: ["advocacia", "advogad", "jurídic", "juridic"],
    categorias: ["office.lawyer"],
  },
  {
    termos: ["contabilidade", "contador", "contábil", "contabil"],
    categorias: ["office.accountant"],
  },
  {
    termos: ["academia", "musculação", "musculacao", "crossfit"],
    categorias: ["sport.fitness.gym", "sport.fitness.fitness_centre"],
  },
  {
    termos: ["restaurante", "lanchonete"],
    categorias: ["catering.restaurant"],
  },
  { termos: ["farmácia", "farmacia"], categorias: ["healthcare.pharmacy"] },
  {
    termos: ["clínica", "clinica", "consultório", "consultorio"],
    categorias: ["healthcare.clinic_or_praxis.general"],
  },
];

/// Categorias-mãe usadas quando o nicho não bate com o mapa acima. Ficam
/// amplas de propósito; o parâmetro `name` faz o filtro fino.
const CATEGORIAS_AMPLAS = [
  "commercial",
  "service",
  "healthcare",
  "office",
  "catering",
  "sport",
  "pet",
].join(",");

function categoriasDoNicho(categoria: string): {
  categorias: string;
  usarNome: boolean;
} {
  const alvo = categoria.toLowerCase();
  const casado = CATEGORIAS.find((c) => c.termos.some((t) => alvo.includes(t)));
  if (casado)
    return { categorias: casado.categorias.join(","), usarNome: false };
  return { categorias: CATEGORIAS_AMPLAS, usarNome: true };
}

/// ══════════════════════════════════════════════════════════════
///  A FRONTEIRA DO MUNICÍPIO, E NÃO UM CÍRCULO EM VOLTA DELE
/// ══════════════════════════════════════════════════════════════
///
///  A versão anterior filtrava por `circle:lon,lat,raio`, com raio de até
///  40 km a partir do centro da cidade. Medido com "cabeleireiro" em Porto
///  Alegre, os seis primeiros resultados eram quatro de São Leopoldo, um de
///  Sapucaia do Sul e um de Alvorada. Nenhum de Porto Alegre. E o código
///  gravava `cidade: "Porto Alegre"` em todos, porque copiava o que a
///  pessoa tinha digitado.
///
///  A Geoapify aceita `filter=place:<id>`, onde o id é a fronteira
///  administrativa devolvida pelo geocodificador dela. Com esse filtro, a
///  mesma busca deu 20 resultados, todos em Porto Alegre.
type LocalGeoapify = { placeId: string; cidade: string; uf: string };

/// Fronteira de município não muda. Guardar em memória evita repetir a
/// mesma consulta uma vez por nicho da mesma busca.
const fronteiras = new Map<string, LocalGeoapify>();

async function localizarCidadeGeoapify(
  cidade: string,
  uf: string,
  chave: string,
): Promise<LocalGeoapify> {
  const memoria = fronteiras.get(`${cidade}|${uf}`);
  if (memoria) return memoria;

  const estado = UFS.find((u) => u.sigla === uf);

  const params = new URLSearchParams({
    city: cidade,
    state: estado?.nome ?? uf,
    country: "Brazil",
    type: "city",
    format: "json",
    limit: "5",
    lang: "pt",
    apiKey: chave,
  });

  const resposta = await fetch(`${GEOCODIFICADOR}?${params}`);
  if (!resposta.ok) throw new CidadeNaoEncontrada(cidade, uf);

  const dados = (await resposta.json()) as {
    results?: {
      place_id?: string;
      city?: string;
      state_code?: string;
      country_code?: string;
    }[];
  };

  // O estado é conferido contra a resposta, não pedido e esquecido: é o
  // que impede que "Porto Alegre" caia numa homônima de outro estado.
  const achado = (dados.results ?? []).find(
    (r) =>
      r.place_id &&
      r.country_code === "br" &&
      r.state_code === uf &&
      r.city &&
      mesmoNome(r.city, cidade),
  );

  if (!achado?.place_id) throw new CidadeNaoEncontrada(cidade, uf);

  const local: LocalGeoapify = {
    placeId: achado.place_id,
    cidade: achado.city ?? cidade,
    uf,
  };
  fronteiras.set(`${cidade}|${uf}`, local);
  return local;
}

type FeatureGeoapify = {
  properties?: {
    place_id?: string;
    name?: string;
    formatted?: string;
    address_line1?: string;
    address_line2?: string;
    city?: string;
    state_code?: string;
    datasource?: { raw?: Record<string, string> };
  };
};

export async function buscarNegociosGeoapify(
  categoria: string,
  cidade: string,
  uf: string,
  /// Categorias vindas da IA, já conferidas em `traduzir-nicho.ts`. Mesma
  /// razão do parâmetro equivalente em osm.ts: a lista fixa cobre 12 nichos
  /// e erra em todo o resto.
  categoriasDaIA?: string[],
): Promise<Negocio[]> {
  const chave = process.env.GEOAPIFY_API_KEY;
  if (!chave) throw new GeoapifySemChave();

  const local = await localizarCidadeGeoapify(cidade, uf, chave);

  // Com categoria vinda da IA, o filtro por nome sai: ele existia só para
  // salvar o caso em que a lista fixa não conhecia o nicho, e estreitava o
  // resultado a quem tem o termo escrito no nome.
  const { categorias, usarNome } =
    categoriasDaIA && categoriasDaIA.length > 0
      ? { categorias: categoriasDaIA.join(","), usarNome: false }
      : categoriasDoNicho(categoria);

  // ═══════════════════════════════════════════════════════════
  //  A CIDADE INTEIRA, E NÃO A PRIMEIRA PÁGINA DELA
  // ═══════════════════════════════════════════════════════════
  //
  //  A versão anterior pedia 50 e parava. Numa capital, 50 é o começo da
  //  lista: o resto dos negócios existia e nunca era visto.
  //
  //  Cada página é uma requisição da cota diária (3.000), então o teto de
  //  páginas existe para uma busca de três nichos não consumir a cota de
  //  um dia inteiro. Com 4 páginas de 100, dá até 400 por nicho.
  const POR_PAGINA = 100;
  const MAX_PAGINAS = 4;

  const brutos: FeatureGeoapify[] = [];

  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const params = new URLSearchParams({
      categories: categorias,
      filter: `place:${local.placeId}`,
      limit: String(POR_PAGINA),
      offset: String(pagina * POR_PAGINA),
      lang: "pt",
      apiKey: chave,
    });
    if (usarNome) params.set("name", categoria);

    const resposta = await fetch(`${ENDPOINT}?${params}`);
    if (!resposta.ok) {
      // Falha na primeira página é falha da busca. Falha na terceira é só
      // o fim do que deu para trazer: o que já veio continua valendo.
      if (pagina === 0) {
        const detalhe = await resposta.text();
        throw new Error(
          `Geoapify Places respondeu ${resposta.status}: ${detalhe.slice(0, 300)}`,
        );
      }
      break;
    }

    const dados = (await resposta.json()) as { features?: FeatureGeoapify[] };
    const lote = dados.features ?? [];
    brutos.push(...lote);

    // Página incompleta significa que acabou.
    if (lote.length < POR_PAGINA) break;
  }

  const vistos = new Set<string>();
  const negocios: Negocio[] = [];

  for (const f of brutos) {
    const p = f.properties;
    if (!p?.place_id || !p.name) continue;
    if (vistos.has(p.place_id)) continue;
    vistos.add(p.place_id);

    // Segunda conferência, agora resultado a resultado. O filtro por
    // fronteira já deveria bastar, mas quem vai receber a mensagem é uma
    // pessoa real: endereço que discorda da cidade buscada fica de fora
    // em vez de virar lead com etiqueta errada.
    if (p.state_code && p.state_code !== local.uf) continue;
    if (p.city && !mesmoNome(p.city, local.cidade)) continue;

    const raw = p.datasource?.raw ?? {};
    negocios.push({
      placeId: `geoapify-${p.place_id}`,
      nome: p.name,
      endereco:
        p.formatted ??
        [p.address_line1, p.address_line2].filter(Boolean).join(", "),
      // Da resposta, nunca do que foi digitado na busca.
      cidade: p.city ?? local.cidade,
      uf: p.state_code ?? local.uf,
      telefone: telefoneDe(raw),
      telefoneOrigem: origemTelefoneDe(raw),
      site: siteDe(raw),
      instagram: instagramDe(raw),
      email: emailDe(raw),
      // A Geoapify não devolve nota nem número de avaliações: esses
      // campos só existem no Google Places.
      nota: null,
      totalAvaliacoes: null,
      categoria,
    });
  }

  return negocios;
}
