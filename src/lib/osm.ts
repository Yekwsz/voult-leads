import { emailDe } from "./email";
import { UFS } from "./estados";
import { normalizarUsername } from "./instagram";
import type { Negocio, OrigemTelefone } from "./tipos";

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

/// ══════════════════════════════════════════════════════════════
///  UM LUGAR, CONFERIDO
/// ══════════════════════════════════════════════════════════════
///
///  Não é só a coordenada da cidade: é a confirmação de que o lugar
///  encontrado fica mesmo no estado pedido, mais o identificador da
///  fronteira dele, que é o que permite procurar DENTRO do município em
///  vez de dentro de um retângulo.
export type Local = {
  /// Nome do município como o OpenStreetMap o conhece.
  cidade: string;
  uf: string;
  caixa: Caixa;
  /// Área do Overpass, quando o município tem fronteira mapeada. Sem ela
  /// a busca cai para o retângulo, que é aproximado.
  areaId: number | null;
};

export class CidadeNaoEncontrada extends Error {
  constructor(cidade: string, uf: string) {
    super(`Não encontrei "${cidade}" em ${uf} no OpenStreetMap.`);
  }
}

export class OverpassIndisponivel extends Error {
  constructor() {
    super(
      "O servidor do OpenStreetMap está ocupado. Tente de novo em alguns minutos.",
    );
  }
}

/// Compara nome de cidade ignorando acento, caixa e pontuação:
/// "Sao Leopoldo" e "São Leopoldo" são a mesma cidade.
export function mesmoNome(a: string, b: string): boolean {
  const limpar = (t: string) =>
    t
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  return limpar(a) === limpar(b);
}

/// ══════════════════════════════════════════════════════════════
///  O ESTADO PRECISA SER CONFERIDO, NÃO PEDIDO
/// ══════════════════════════════════════════════════════════════
///
///  A versão anterior mandava `state=RS` e aceitava o primeiro resultado,
///  qualquer que fosse. Duas coisas davam errado:
///
///    o Nominatim entende o nome do estado ("Rio Grande do Sul") melhor
///      que a sigla, e quando não casa ele ignora a parte que não
///      entendeu em vez de recusar
///    existe mais de um lugar com o mesmo nome no Brasil, então "Porto
///      Alegre" pode devolver um povoado em outro estado
///
///  Agora a resposta é conferida contra o código ISO do estado (`BR-RS`)
///  e contra o tipo do lugar. O que não bate é descartado, e cidade
///  nenhuma é adivinhada.
/// Fronteira de município não muda, e o Nominatim é mantido por doação:
/// repetir a mesma consulta uma vez por nicho da mesma busca é caminho
/// curto para levar bloqueio.
const municipios = new Map<string, Local>();

export async function localizarCidade(
  cidade: string,
  uf: string,
): Promise<Local> {
  const memoria = municipios.get(`${cidade}|${uf}`);
  if (memoria) return memoria;

  const estado = UFS.find((u) => u.sigla === uf);

  const params = new URLSearchParams({
    city: cidade,
    state: estado?.nome ?? uf,
    country: "Brazil",
    format: "json",
    limit: "8",
    addressdetails: "1",
  });

  const resposta = await fetch(`${NOMINATIM}?${params}`, {
    headers: { "User-Agent": AGENTE },
  });
  if (!resposta.ok) throw new CidadeNaoEncontrada(cidade, uf);

  const dados = (await resposta.json()) as {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    addresstype?: string;
    boundingbox?: [string, string, string, string];
    address?: Record<string, string>;
  }[];

  // Município antes de distrito ou bairro homônimo: os dois existem, e o
  // Nominatim devolve os dois na mesma consulta.
  const ordem = ["municipality", "city", "town", "village"];
  const achado = dados
    .filter(
      (d) =>
        d.boundingbox &&
        d.address?.["ISO3166-2-lvl4"] === `BR-${uf}` &&
        ordem.includes(d.addresstype ?? ""),
    )
    .sort(
      (a, b) =>
        ordem.indexOf(a.addresstype ?? "") - ordem.indexOf(b.addresstype ?? ""),
    )[0];

  if (!achado?.boundingbox) throw new CidadeNaoEncontrada(cidade, uf);

  const caixa = achado.boundingbox;

  const local: Local = {
    cidade:
      achado.address?.municipality ??
      achado.address?.city ??
      achado.name ??
      cidade,
    uf,
    caixa: {
      sul: Number(caixa[0]),
      norte: Number(caixa[1]),
      oeste: Number(caixa[2]),
      leste: Number(caixa[3]),
    },
    // O Overpass numera áreas somando 3.600.000.000 ao id da relação.
    areaId:
      achado.osm_type === "relation" && achado.osm_id
        ? 3_600_000_000 + achado.osm_id
        : null,
  };

  municipios.set(`${cidade}|${uf}`, local);
  return local;
}

type Elemento = {
  type: string;
  id: number;
  tags?: Record<string, string>;
};

/// ══════════════════════════════════════════════════════════════
///  QUAL DOS TELEFONES, QUANDO A EMPRESA PUBLICOU MAIS DE UM
/// ══════════════════════════════════════════════════════════════
///
///  A ordem anterior pegava `contact:phone` primeiro, que é onde mora o
///  fixo, e só olhava `mobile` se não houvesse nenhum outro. Empresa com
///  fixo e celular cadastrados entregava o fixo, e o fixo virava um botão
///  de WhatsApp que não abre conversa nenhuma.
///
///  A ordem agora segue o quanto a própria empresa se comprometeu com o
///  número:
///
///    contact:whatsapp   ela escreveu, na tag chamada whatsapp, que é ali
///                       que se fala com ela. Não é palpite
///    contact:mobile     celular declarado como celular
///    contact:phone      pode ser qualquer coisa, inclusive o fixo da
///                       recepção
///
///  Quem separa celular de fixo depois é `classificarTelefone`, e quem
///  decide se aquilo vira canal é `montarCanais`.
export function telefoneDe(tags: Record<string, string>): string | null {
  const bruto =
    tags["contact:whatsapp"] ??
    tags.whatsapp ??
    tags["contact:mobile"] ??
    tags.mobile ??
    tags["contact:phone"] ??
    tags.phone ??
    null;
  // Vários registros trazem mais de um número separado por ponto e
  // vírgula, igual ao que já acontece com o site. O primeiro é o que a
  // empresa pôs na frente.
  return bruto ? bruto.split(";")[0].trim() || null : null;
}

/// De qual campo do cadastro saiu o número que `telefoneDe` escolheu.
export function origemTelefoneDe(tags: Record<string, string>): OrigemTelefone | null {
  if (tags["contact:whatsapp"] ?? tags.whatsapp) return "whatsapp_mapa";
  if (tags["contact:mobile"] ?? tags.mobile) return "celular_mapa";
  if (tags["contact:phone"] ?? tags.phone) return "mapa";
  return null;
}

/// ══════════════════════════════════════════════════════════════
///  PERFIL EM REDE SOCIAL NÃO É SITE
/// ══════════════════════════════════════════════════════════════
///
///  Medido no banco em 14/09/2026: dos 144 negócios com "site", uns vinte
///  tinham no campo um link do Instagram, do Facebook, do Linktree, do
///  Flickr ou de um design do Canva. Contados como site, eles perdiam os
///  pontos de "não tem site", que é exatamente o que se vende, e a
///  mensagem podia falar do "site de vocês" para quem só tem um perfil.
const NAO_E_SITE =
  /(^|\.)(instagram\.com|instagr\.am|facebook\.com|fb\.com|fb\.me|linktr\.ee|linkin\.bio|beacons\.ai|bio\.link|wa\.me|api\.whatsapp\.com|whatsapp\.com|tiktok\.com|youtube\.com|youtu\.be|twitter\.com|x\.com|flickr\.com|canva\.com|pinterest\.com)$/i;

export function ehSiteProprio(bruto: string | null | undefined): boolean {
  if (!bruto) return false;
  const texto = bruto.trim();
  if (!texto || texto.startsWith("@")) return false;
  try {
    const url = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`);
    return !NAO_E_SITE.test(url.hostname.replace(/^www\./i, ""));
  } catch {
    return false;
  }
}

export function siteDe(tags: Record<string, string>): string | null {
  const bruto = tags["contact:website"] ?? tags.website;
  if (!bruto) return null;
  // Alguns registros trazem várias URLs separadas por ponto e vírgula.
  const primeiro = bruto.split(";")[0].trim();
  return ehSiteProprio(primeiro) ? primeiro : null;
}

export function instagramDe(tags: Record<string, string>): string | null {
  const bruto = tags["contact:instagram"] ?? tags["instagram"];
  if (bruto) return normalizarUsername(bruto.split(";")[0]);

  // Sem a etiqueta própria, o @ às vezes está no campo de site.
  const site = (tags["contact:website"] ?? tags.website ?? "").split(";")[0].trim();
  if (/instagram\.com\/|instagr\.am\/|^@/i.test(site)) {
    return normalizarUsername(site);
  }
  return null;
}

/// ══════════════════════════════════════════════════════════════
///  QUANDO A CIDADE ACABA, A REGIÃO CONTINUA
/// ══════════════════════════════════════════════════════════════
///
///  Medido em 2026-09-01: Recife inteira tem 12 salões e barbearias com
///  algum caminho de contato no OpenStreetMap. Uma busca que pede 100 e
///  esgota a cidade em 9 segundos deu a resposta certa e não resolveu o
///  problema dele.
///
///  A saída é a região metropolitana, que é como esse tipo de venda
///  funciona de qualquer jeito: quem atende Recife atende Olinda e
///  Jaboatão.
///
///  Os vizinhos vêm do próprio mapa, e não da IA. Pedir nomes de cidade a
///  um modelo devolve município que não existe, ou de outro estado, e o
///  erro só aparece depois. Aqui a pergunta é geométrica: quais fronteiras
///  municipais encostam na caixa desta cidade. O que volta é, por
///  definição, um município de verdade.
export async function cidadesVizinhas(
  local: Local,
  limite = 8,
): Promise<string[]> {
  const { sul, oeste, norte, leste } = local.caixa;
  // Uma margem em volta da cidade. Meio grau é da ordem de 50 km, que
  // cobre a região metropolitana sem puxar o estado inteiro.
  const margem = 0.35;
  const bbox = `${sul - margem},${oeste - margem},${norte + margem},${leste + margem}`;

  const consulta = `[out:json][timeout:60];relation["boundary"="administrative"]["admin_level"="8"]["name"](${bbox});out tags;`;

  try {
    const resposta = await fetch(OVERPASS, {
      method: "POST",
      headers: {
        "User-Agent": AGENTE,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ data: consulta }),
      signal: AbortSignal.timeout(60_000),
    });

    const texto = await resposta.text();
    if (!resposta.ok || !texto.trimStart().startsWith("{")) return [];

    const dados = JSON.parse(texto) as {
      elements?: { tags?: Record<string, string> }[];
      remark?: string;
    };
    if (dados.remark) return [];

    const nomes: string[] = [];
    for (const e of dados.elements ?? []) {
      const nome = e.tags?.name;
      if (!nome) continue;
      // A própria cidade não é vizinha dela mesma.
      if (mesmoNome(nome, local.cidade)) continue;
      // Fronteira de outro estado entra na caixa quando a cidade é de
      // divisa. O estado é conferido, nunca presumido: foi um lead de
      // outro estado que criou essa regra no projeto.
      const uf = e.tags?.["ISO3166-2"]?.replace("BR-", "");
      if (uf && uf !== local.uf) continue;
      nomes.push(nome);
    }

    return nomes.slice(0, limite);
  } catch {
    // Sem vizinhas a busca simplesmente termina na cidade pedida, que é o
    // comportamento de antes. Não é erro.
    return [];
  }
}

export function enderecoDe(
  tags: Record<string, string>,
  local: Local,
): string {
  const rua = tags["addr:street"];
  const numero = tags["addr:housenumber"];
  const bairro = tags["addr:suburb"] ?? tags["addr:neighbourhood"];
  const partes = [
    rua && numero ? `${rua}, ${numero}` : rua,
    bairro,
    // A cidade só entra aqui porque foi conferida: ou o negócio está
    // dentro da fronteira dela, ou ele mesmo declarou estar nela.
    `${local.cidade}, ${local.uf}`,
  ].filter(Boolean);
  return partes.join(", ");
}

export async function buscarNegociosOSM(
  categoria: string,
  cidade: string,
  uf: string,
  /// Etiquetas vindas da IA, já conferidas em `traduzir-nicho.ts`. Quando
  /// existem, substituem a lista fixa: ela cobre 12 nichos escritos à mão e
  /// erra em tudo que está fora deles. Foi o que fez "consultório
  /// odontológico" em Canoas devolver dois resultados.
  etiquetasDaIA?: string[],
): Promise<Negocio[]> {
  const local = await localizarCidade(cidade, uf);
  const { caixa } = local;
  const bbox = `${caixa.sul},${caixa.oeste},${caixa.norte},${caixa.leste}`;

  // ═══════════════════════════════════════════════════════════
  //  DENTRO DO MUNICÍPIO, NÃO DENTRO DE UM RETÂNGULO
  // ═══════════════════════════════════════════════════════════
  //
  //  A versão anterior procurava dentro da caixa que envolve a cidade. A
  //  caixa de Porto Alegre tem 37 km por 27 km e cobre pedaços de Canoas,
  //  Alvorada, Viamão e Guaíba. A busca trazia empresas dessas cidades e
  //  a tela carimbava "Porto Alegre" em todas elas, porque a cidade vinha
  //  do que a pessoa digitou e não do que a fonte disse.
  //
  //  `area` é a fronteira real do município no OpenStreetMap. O que está
  //  do lado de fora não volta, e não há o que carimbar errado.
  //  O retângulo continua na consulta, junto com a área, e não no lugar
  //  dela. Os dois filtros valem ao mesmo tempo: o retângulo é indexado
  //  por coordenada e descarta o país inteiro de graça, a área faz o corte
  //  fino. Sozinha, a área obrigava o Overpass a testar a fronteira contra
  //  cada objeto com nome do planeta, e a busca por nome estourava os 60
  //  segundos. Como o retângulo sempre contém o município, somar os dois
  //  não descarta nenhum resultado válido.
  const dentroDe = local.areaId
    ? `(${bbox})(area.cidade)`
    : `(${bbox})`;
  const escopo = local.areaId ? `area(id:${local.areaId})->.cidade;` : "";

  // A IA manda quando responde. A lista fixa é a rede de segurança para
  // quando não há chave, a cota acabou, ou o modelo não soube traduzir.
  const filtros =
    etiquetasDaIA && etiquetasDaIA.length > 0
      ? etiquetasDaIA
      : filtrosParaNicho(categoria);

  const consultas = filtros.map((filtro) => `nwr${filtro}${dentroDe};`).join("");
  const query = `[out:json][timeout:60];${escopo}(${consultas});out center tags;`;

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

  const dados = JSON.parse(texto) as {
    elements?: Elemento[];
    remark?: string;
  };

  // ═══════════════════════════════════════════════════════════
  //  RECUSA DISFARÇADA DE LISTA VAZIA
  // ═══════════════════════════════════════════════════════════
  //
  //  Quando o Overpass recusa a consulta por excesso de uso, ele nem
  //  sempre devolve erro: às vezes devolve JSON válido, com zero
  //  elementos e um `remark` explicando. Sem esta checagem, "estou
  //  ocupado" virava "esta cidade não tem nenhuma empresa", e a rota
  //  caía em dado de demonstração como se a busca tivesse dado certo.
  if (dados.remark) {
    console.warn("Overpass recusou a consulta:", dados.remark);
    throw new OverpassIndisponivel();
  }

  // Etiqueta e nome podem casar no mesmo negócio: o Overpass devolve ele
  // uma vez por filtro que bateu.
  const unicos = new Map<string, Elemento>();
  for (const e of dados.elements ?? []) {
    if (e.tags?.name) unicos.set(`${e.type}-${e.id}`, e);
  }

  const negocios: Negocio[] = [];

  for (const e of unicos.values()) {
    const tags = e.tags!;

    // Município sem fronteira mapeada: a busca usou o retângulo, que
    // atravessa cidade vizinha. Nesse caso só entra quem declara a cidade
    // certa. É a diferença entre "provavelmente" e "conferido".
    if (!local.areaId) {
      const declarada = tags["addr:city"];
      if (!declarada || !mesmoNome(declarada, local.cidade)) continue;
    }

    negocios.push({
      placeId: `osm-${e.type}-${e.id}`,
      nome: tags.name,
      endereco: enderecoDe(tags, local),
      // Do lugar conferido, nunca do que foi digitado na busca.
      cidade: local.cidade,
      uf: local.uf,
      telefone: telefoneDe(tags),
      telefoneOrigem: origemTelefoneDe(tags),
      site: siteDe(tags),
      instagram: instagramDe(tags),
      email: emailDe(tags),
      // O OSM não guarda avaliação: esses campos só existem no Google.
      nota: null,
      totalAvaliacoes: null,
      categoria,
    } satisfies Negocio);
  }

  return negocios;
}
