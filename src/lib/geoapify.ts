import { instagramDe, localizarCidade, siteDe, telefoneDe } from "./osm";
import type { Caixa } from "./osm";
import type { Negocio } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  FONTE GRATUITA: GEOAPIFY PLACES API
/// ══════════════════════════════════════════════════════════════
///
///  Sem cartão, sem cobrança: 3.000 requisições/dia grátis pra sempre
///  (myprojects.geoapify.com). Entrou no lugar da Google Places API porque,
///  desde fev/2025, o Google exige conta de faturamento completa (não-trial)
///  pra liberar qualquer chamada — ver o comentário no topo de places.ts.
///
///  DIFERENÇA IMPORTANTE: a Geoapify não tem busca por texto livre como o
///  Google ("estética em Canoas"). Ela busca por CATEGORIA dentro de uma
///  área. Por isso existe o mapeamento CATEGORIAS abaixo — mesma ideia do
///  ETIQUETAS em osm.ts, adaptada pro vocabulário de categorias da Geoapify
///  (https://apidocs.geoapify.com/docs/places/#categories). Nicho fora do
///  mapa cai numa busca ampla (várias categorias-mãe) combinada com o
///  parâmetro `name`, que filtra por texto dentro dessa busca ampla.
///
///  Cobertura de telefone/site/Instagram: a Geoapify também é alimentada
///  pelo OpenStreetMap, então os mesmos campos que osm.ts já sabe ler
///  (contact:phone, website, contact:instagram, etc.) aparecem aqui dentro
///  de `properties.datasource.raw` quando existem. Reaproveitamos as
///  mesmas funções de extração.
///
///  Geocodifica a cidade com o mesmo Nominatim que buscarNegociosOSM usa
///  (localizarCidade, importado de osm.ts) — chamada duplicada quando as
///  duas fontes rodam juntas, mas mantém a assinatura da função simples e
///  simétrica à do OSM.

const ENDPOINT = "https://api.geoapify.com/v2/places";

export class GeoapifySemChave extends Error {
  constructor() {
    super("GEOAPIFY_API_KEY não está configurada");
  }
}

/// Nicho em português → categorias da Geoapify. Cobre os mesmos nichos do
/// mapeamento do OSM (osm.ts) pra manter os dois fallbacks consistentes.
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
/// amplas de propósito; o parâmetro `name` (abaixo) faz o filtro fino.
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

/// Raio (em metros) que cobre a caixa da cidade a partir do centro, com
/// piso de 3km (cidade pequena/bbox impreciso) e teto de 40km (evita
/// devolver a região metropolitana inteira pra cidades grandes).
function raioMetros(caixa: Caixa): number {
  const R = 6371000;
  const distLat = ((caixa.norte - caixa.sul) * Math.PI * R) / 180;
  const latMediaRad = ((caixa.norte + caixa.sul) / 2) * (Math.PI / 180);
  const distLon =
    ((caixa.leste - caixa.oeste) * Math.PI * R * Math.cos(latMediaRad)) / 180;
  const diagonal = Math.sqrt(distLat ** 2 + distLon ** 2) / 2;
  return Math.min(Math.max(diagonal, 3000), 40000);
}

type FeatureGeoapify = {
  properties?: {
    place_id?: string;
    name?: string;
    formatted?: string;
    address_line1?: string;
    address_line2?: string;
    datasource?: { raw?: Record<string, string> };
  };
};

export async function buscarNegociosGeoapify(
  categoria: string,
  cidade: string,
  uf: string,
): Promise<Negocio[]> {
  const chave = process.env.GEOAPIFY_API_KEY;
  if (!chave) throw new GeoapifySemChave();

  // Geocodifica a cidade de novo aqui (mesmo Nominatim que o fallback OSM
  // usa). Repete a chamada que buscarNegociosOSM já faz por conta própria,
  // mas o `route.ts` chama as duas fontes em paralelo sem bbox pronta pra
  // compartilhar — manter a assinatura simples (3 args, igual buscarNegociosOSM)
  // evita acoplar os dois módulos.
  const caixa: Caixa = await localizarCidade(cidade, uf);
  const centroLat = (caixa.norte + caixa.sul) / 2;
  const centroLon = (caixa.leste + caixa.oeste) / 2;
  const raio = raioMetros(caixa);

  const { categorias, usarNome } = categoriasDoNicho(categoria);

  const params = new URLSearchParams({
    categories: categorias,
    filter: `circle:${centroLon},${centroLat},${raio}`,
    bias: `proximity:${centroLon},${centroLat}`,
    limit: "20",
    lang: "pt",
    apiKey: chave,
  });
  if (usarNome) params.set("name", categoria);

  const resposta = await fetch(`${ENDPOINT}?${params}`);
  if (!resposta.ok) {
    const detalhe = await resposta.text();
    throw new Error(
      `Geoapify Places respondeu ${resposta.status}: ${detalhe.slice(0, 300)}`,
    );
  }

  const dados = (await resposta.json()) as { features?: FeatureGeoapify[] };

  const vistos = new Set<string>();
  const negocios: Negocio[] = [];

  for (const f of dados.features ?? []) {
    const p = f.properties;
    if (!p?.place_id || !p.name) continue;
    if (vistos.has(p.place_id)) continue;
    vistos.add(p.place_id);

    const raw = p.datasource?.raw ?? {};
    negocios.push({
      placeId: `geoapify-${p.place_id}`,
      nome: p.name,
      endereco:
        p.formatted ??
        [p.address_line1, p.address_line2].filter(Boolean).join(", "),
      cidade,
      uf,
      telefone: telefoneDe(raw),
      site: siteDe(raw),
      instagram: instagramDe(raw),
      // A Geoapify não devolve nota/avaliações: esses campos só existem
      // no Google Places.
      nota: null,
      totalAvaliacoes: null,
      categoria,
    });
  }

  return negocios;
}
