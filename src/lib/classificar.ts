import { conhecimentoDe } from "./nichos";
import type { Caixa } from "./osm";
import { nomeDeRede } from "./redes";
import type { AlvoBusca } from "./tipos";
import { traduzirNicho } from "./traduzir-nicho";
import type { Tarefa } from "./varredura";
import { classificarTelefone } from "./whatsapp";

/// ══════════════════════════════════════════════════════════════
///  A IA JULGA O QUE VOLTOU, EM VEZ DE ADIVINHAR O QUE PEDIR
/// ══════════════════════════════════════════════════════════════
///
///  Antes, a IA traduzia o nicho em etiquetas ANTES da busca, e a consulta
///  perguntava só por elas. Isso põe todo o peso numa única adivinhação:
///  se o modelo não lembrou de `shop=beauty`, todo salão etiquetado assim
///  ficava invisível, e ninguém ficava sabendo.
///
///  E a adivinhação falhava muito. Medido em 2026-09-01: das 6 traduções
///  de uma busca, 3 falharam com erro 503 ou tempo esgotado da camada
///  gratuita do Google AI, e nesses casos a busca caiu para uma lista fixa
///  de 12 nichos.
///
///  Agora a varredura traz tudo que existe no lugar, e a decisão de nicho
///  acontece aqui, com o negócio na mão. Três camadas, da mais confiável
///  para a menos:
///
///    1. etiqueta      o mapa diz `shop=hairdresser` e o nicho pedido
///                     inclui essa etiqueta. É afirmação, não palpite
///    2. nome          "Barbearia do Zé" contém a palavra do nicho. O
///                     dono escreveu o que faz na própria placa
///    3. nada bate     fica de fora, e é isso que faz a lista ser do
///                     nicho pedido em vez de "tudo que tem na rua"
///
///  Se a IA falhar por inteiro, a camada 2 continua funcionando com a
///  palavra que ele digitou. A busca piora, mas não morre.

/// ══════════════════════════════════════════════════════════════
///  O DICIONÁRIO SAIU DAQUI, E O PORQUÊ
/// ══════════════════════════════════════════════════════════════
///
///  Havia aqui dois dicionários, `ETIQUETAS_CONHECIDAS` com 23 entradas
///  e `SINONIMOS_DE_NOME` com 14, e os dois eram consultados por
///  IGUALDADE exata contra o texto digitado. Medido em Canoas,
///  20/09/2026, contra o Overpass:
///
///    "consultório odontológico"   nenhuma etiqueta, 0 leads
///    "clínica de estética"        nenhuma etiqueta, 0 leads
///    "advogados"                  UM filtro,        1 lead
///
///  Plural não casava com singular. Frase composta não casava com
///  nada. Era o "pedi 50 e recebi 3" inteiro, escrito numa linha só.
///
///  O casamento agora é por RAIZ e mora em `nichos.ts`, com 50
///  segmentos em vez de 23. Lá está o desenho e a medição que o gerou.

/// As chaves que carregam o tipo do estabelecimento, na ordem em que
/// valem mais. `shop=hairdresser` é mais específico que `office=yes`.
const CHAVES_DE_TIPO = [
  "shop",
  "amenity",
  "craft",
  "healthcare",
  "office",
  "leisure",
  "tourism",
  "club",
];

/// ══════════════════════════════════════════════════════════════
///  O QUE NUNCA É LEAD, POR MAIS QUE O NOME BATA
/// ══════════════════════════════════════════════════════════════
///
///  Na primeira medição do motor novo, o "Salão do Reino das Testemunhas
///  de Jeová" entrou numa busca por salão de beleza: o nome tem a palavra.
///  Igreja, escola pública, posto de saúde e repartição não compram site
///  de ninguém, e um lead desses na lista custa o tempo dele lendo e
///  descartando, além de ser o tipo de erro que faz duvidar do resto.
const NUNCA_E_LEAD = new Set([
  "amenity=place_of_worship",
  "amenity=school",
  "amenity=kindergarten",
  "amenity=college",
  "amenity=university",
  "amenity=hospital",
  "amenity=police",
  "amenity=fire_station",
  "amenity=townhall",
  "amenity=courthouse",
  "amenity=prison",
  "amenity=public_building",
  "amenity=community_centre",
  "amenity=social_facility",
  "amenity=bus_station",
  "amenity=parking",
  "amenity=toilets",
  "amenity=bench",
  "amenity=waste_disposal",
  "amenity=recycling",
  "amenity=atm",
  "amenity=fuel",
  "amenity=charging_station",
  "amenity=drinking_water",
  "amenity=shelter",
  "office=government",
  "office=political_party",
  "office=ngo",
  "office=diplomatic",
  "leisure=park",
  "leisure=playground",
  "leisure=pitch",
  "leisure=garden",
  "leisure=nature_reserve",
  "tourism=attraction",
  "tourism=viewpoint",
  "tourism=artwork",
  "tourism=information",
  "tourism=picnic_site",
]);

function semAcento(t: string): string {
  return t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/// Palavras curtas demais dariam falso positivo em qualquer nome: "spa"
/// dentro de "Espaço" é o caso clássico.
function palavrasDe(termo: string): string[] {
  return semAcento(termo)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 4);
}

export type Julgador = {
  /// Decide se este estabelecimento pertence ao nicho pedido.
  aceita: (tags: Record<string, string>) => boolean;
  /// O que entrou na decisão, para a tela poder dizer o que foi buscado
  /// em vez de só mostrar o resultado.
  etiquetas: string[];
  palavras: string[];
  /// As raízes vindas do catálogo de `nichos.ts`. São separadas das
  /// `palavras` porque foram escolhidas à mão para aquele ramo, então
  /// não precisam do corte de tamanho que protege contra uma palavra
  /// genérica digitada virar filtro caro.
  curadas: string[];
  /// Os segmentos que o catálogo reconheceu no que foi pedido. A tela
  /// usa para dizer "busquei Odontologia" em vez de repetir o texto
  /// cru, e serve de aviso quando o catálogo não reconheceu nada.
  rotulos: string[];
  /// As frases em português, para as fontes que entendem texto livre.
  /// O Overpass não usa nenhuma delas: ele quer etiqueta ou regex. O
  /// Google Places usa todas, e é lá que perguntar de quatro jeitos
  /// diferentes vira quatro listas diferentes.
  buscas: string[];
  /// Falso quando a IA não respondeu e o julgamento caiu para a lista fixa
  /// mais o nome. A rota usa isto para avisar na tela.
  viaIA: boolean;
};

/// Aceita tudo. É o que a busca usa quando ele não pede nicho nenhum e
/// quer ver o que existe no lugar.
export function julgadorAberto(alvo: AlvoBusca = "qualquer"): Julgador {
  return {
    // "Aberto" deixou de querer dizer "qualquer coisa". Quer dizer
    // "qualquer nicho que pague", que é o que ele pediu em 11/09/2026.
    // Sem esta linha, a Geoapify e o cache continuariam devolvendo
    // sorveteria mesmo com a consulta já corrigida.
    aceita: (tags) =>
      !ehDescartavel(tags) &&
      ehNichoQuePaga(tags) &&
      atendeAlvoNaFonte(tags, alvo),
    etiquetas: [...ETIQUETAS_QUE_PAGAM],
    palavras: [],
    curadas: [],
    rotulos: [],
    buscas: [],
    viaIA: false,
  };
}

/// O estabelecimento está num dos ramos que costumam ter verba.
export function ehNichoQuePaga(tags: Record<string, string>): boolean {
  for (const chave of CHAVES_DE_TIPO) {
    const valor = tags[chave];
    if (valor && ETIQUETAS_QUE_PAGAM.has(`${chave}=${valor}`)) return true;
  }
  return false;
}

export async function julgadorDeNicho(
  nichos: string[],
  alvo: AlvoBusca = "qualquer",
): Promise<Julgador> {
  const etiquetas = new Set<string>();
  const palavras = new Set<string>();
  const curadas = new Set<string>();
  const rotulos = new Set<string>();
  const buscas = new Set<string>();
  let viaIA = false;

  // ═══════════════════════════════════════════════════════════
  //  NOVE NICHOS EM SÉRIE ESTOURAVAM OS 60 SEGUNDOS DA VERCEL
  // ═══════════════════════════════════════════════════════════
  //
  //  Medido no log de produção em 11/09/2026, com a busca dele de nove
  //  nichos em Canoas: 504, "Task timed out after 60 seconds", e antes
  //  disso "Não consegui traduzir o nicho: AbortError".
  //
  //  A tradução rodava dentro do laço, uma por vez, com `await`. Nove
  //  chamadas em série a um serviço que pendura consomem o minuto
  //  inteiro ANTES de a busca começar. A tela recebia uma página de erro
  //  em HTML e reclamava de JSON inválido, que é por que o sintoma não
  //  parecia ter relação com a IA.
  //
  //  Agora as traduções saem todas juntas e o conjunto tem teto de
  //  tempo. Quem não voltar a tempo simplesmente não amplia: a lista
  //  fixa e a palavra digitada continuam funcionando, e é melhor uma
  //  busca um pouco mais estreita do que nenhuma busca.
  const TETO_TRADUCAO_MS = 8_000;

  const traducoes = new Map<
    string,
    Awaited<ReturnType<typeof traduzirNicho>>
  >();

  await Promise.race([
    Promise.allSettled(
      nichos.map(async (nicho) => {
        const r = await traduzirNicho(nicho);
        if (r) traducoes.set(nicho, r);
      }),
    ),
    new Promise((r) => setTimeout(r, TETO_TRADUCAO_MS)),
  ]);

  for (const nicho of nichos) {
    // A palavra digitada sempre entra: é a única coisa que não depende de
    // serviço nenhum estar no ar.
    for (const p of palavrasDe(nicho)) palavras.add(p);

    // ═══════════════════════════════════════════════════════════
    //  O CATÁLOGO ENTRA ANTES DA IA, E SOZINHO JÁ BASTA
    // ═══════════════════════════════════════════════════════════
    //
    //  Daqui saíam dois dicionários consultados por igualdade exata, e
    //  o efeito medido está no comentário lá em cima: dois nichos
    //  comuns rendiam ZERO etiqueta e zero lead.
    //
    //  `conhecimentoDe` casa por raiz e devolve as duas coisas de uma
    //  vez: as etiquetas que o mapa usa e as raízes que aparecem no
    //  nome do negócio.
    //
    //  As raízes do catálogo são CURADAS, diferente das palavras soltas
    //  da frase digitada. Por isso vão para um conjunto próprio: elas
    //  não sofrem o corte de tamanho que existe para conter o estrago
    //  de uma palavra genérica qualquer virar filtro.
    const doCatalogo = conhecimentoDe([nicho]);
    for (const e of doCatalogo.etiquetas) etiquetas.add(e);
    for (const n of doCatalogo.nomes) {
      palavras.add(n);
      curadas.add(n);
    }
    for (const r of doCatalogo.rotulos) rotulos.add(r);
    for (const b of doCatalogo.buscas) buscas.add(b);

    // A IA amplia: traz as etiquetas dos nichos vizinhos, que é o que faz
    // "salão de beleza" cobrir barbearia, estética e manicure na mesma
    // busca. Falha dela não trava nada, só encolhe o leque.
    const traduzido = traducoes.get(nicho) ?? null;
    if (traduzido) {
      viaIA = true;
      // `traduzirNicho` devolve no formato do Overpass, `["shop"="x"]`.
      // Aqui a comparação é com a etiqueta crua, então o formato muda.
      for (const filtro of traduzido.etiquetasOSM) {
        const par = /\["([a-z]+)"="([a-z_]+)"\]/.exec(filtro);
        if (par) etiquetas.add(`${par[1]}=${par[2]}`);
      }
      for (const parecido of traduzido.nichosParecidos) {
        for (const p of palavrasDe(parecido)) palavras.add(p);
      }
    }
  }

  const listaEtiquetas = [...etiquetas];
  // ═══════════════════════════════════════════════════════════
  //  PALAVRA QUE CONTÉM OUTRA NÃO ACRESCENTA NADA
  // ═══════════════════════════════════════════════════════════
  //
  //  A comparação é por `includes`, então quem casa com "advogado" já
  //  casou com "advogad" uma linha antes. Guardar as duas não muda
  //  resultado nenhum e custa caro no lugar errado: cada palavra vira um
  //  filtro na consulta, e acima de quatro filtros a varredura parte a
  //  consulta em duas. Medido com "advogado": 5 filtros e 2 consultas
  //  viravam 4 filtros e 1.
  const listaPalavras = [...palavras].filter(
    (p) => ![...palavras].some((outra) => outra !== p && p.includes(outra)),
  );

  // As curadas passam pelo mesmo enxugamento, pelo mesmo motivo:
  // `advocacia` e `advogad` coexistem no catálogo de propósito, e no
  // filtro do servidor a segunda já cobre a primeira.
  const listaCuradas = [...curadas].filter(
    (p) => ![...curadas].some((outra) => outra !== p && p.includes(outra)),
  );

  return {
    etiquetas: listaEtiquetas,
    palavras: listaPalavras,
    curadas: listaCuradas,
    rotulos: [...rotulos],
    buscas: [...buscas],
    viaIA,
    aceita: (tags) => {
      if (ehDescartavel(tags)) return false;
      if (!atendeAlvoNaFonte(tags, alvo)) return false;

      for (const chave of CHAVES_DE_TIPO) {
        const valor = tags[chave];
        if (valor && etiquetas.has(`${chave}=${valor}`)) return true;
      }

      // O nome é a segunda chance, e vale bastante no Brasil: boa parte
      // dos negócios locais tem o serviço escrito no próprio nome.
      const nome = semAcento(tags.name ?? "");
      return listaPalavras.some((p) => nome.includes(p));
    },
  };
}

/// ══════════════════════════════════════════════════════════════
///  REDE GRANDE NÃO COMPRA SITE DE FREELANCER
/// ══════════════════════════════════════════════════════════════
///
///  Em 2026-09-11 ele abriu a lista e achou LEGO e Droga Raia. Loja de
///  rede não decide nada na unidade: o site é corporativo, a decisão é de
///  outro estado, e quem atende o balcão não tem a quem encaminhar. Cada
///  um desses custa o tempo dele lendo, mandando mensagem e não sendo
///  respondido.
///
///  O sinal é preciso e existe no próprio mapa: quem é de rede carrega
///  `brand` ou `brand:wikidata`. A segunda é a mais confiável, porque
///  aponta para uma entidade cadastrada, e ninguém põe isso num salão de
///  bairro.
///
///  `operator` sozinho NÃO serve: padaria familiar às vezes preenche com
///  o nome do dono.
function ehRede(tags: Record<string, string>): boolean {
  if (tags["brand:wikidata"]) return true;
  if (tags.brand) return true;
  // Franquia declarada, que é o caso de farmácia e lanchonete grandes.
  if (tags.franchise === "yes") return true;

  // ═══════════════════════════════════════════════════════════
  //  A ETIQUETA COBRE POUCO, O NOME COBRE O RESTO
  // ═══════════════════════════════════════════════════════════
  //
  //  `brand` é preenchida por quem mapeia com cuidado. A unidade de
  //  franquia cadastrada às pressas tem só o nome, e o nome entrega:
  //  ninguém chama o consultório da família de "OdontoCompany".
  //
  //  A outra metade do filtro, a repetição do mesmo nome na mesma
  //  busca, não cabe aqui: ela precisa ver a lista inteira, e por isso
  //  mora em `selecionar`, em qualidade.ts.
  if (nomeDeRede(tags.name)) return true;

  return false;
}

/// ══════════════════════════════════════════════════════════════
///  O QUE JÁ FECHOU
/// ══════════════════════════════════════════════════════════════
///
///  Três lugares que ele contatou já tinham fechado. É o pior tipo de
///  lead: gasta mensagem, não responde, e ainda faz duvidar da lista
///  inteira.
///
///  O OpenStreetMap não avisa quando uma empresa fecha, então isto não
///  resolve o problema todo. Mas resolve a parte que ESTÁ registrada:
///  quem mapeia costuma marcar o ponto como desativado em vez de apagar.
///
///  As etiquetas com prefixo (`disused:shop`, `abandoned:shop`) já não
///  entram, porque a consulta pergunta por `shop` e o prefixo muda a
///  chave. O que passava eram estas de baixo, que mantêm a chave original
///  e acrescentam a marca de desativado ao lado.
function estaFechado(tags: Record<string, string>): boolean {
  if (tags.disused === "yes" || tags.abandoned === "yes") return true;
  if (tags.shop === "vacant" || tags.office === "vacant") return true;
  if (tags.opening_hours === "closed" || tags.opening_hours === "off") {
    return true;
  }
  // Ponto que existe mas ainda vai abrir. Não é lead hoje.
  if (tags.construction || tags.proposed) return true;
  for (const chave of Object.keys(tags)) {
    if (chave.startsWith("disused:") || chave.startsWith("abandoned:")) {
      return true;
    }
    if (chave.startsWith("was:") || chave.startsWith("removed:")) return true;
  }
  return false;
}

/// Igreja, escola e repartição saem antes de qualquer outra pergunta.
/// Rede grande e ponto fechado saem junto, pelos motivos acima.
export function ehDescartavel(tags: Record<string, string>): boolean {
  for (const chave of CHAVES_DE_TIPO) {
    const valor = tags[chave];
    if (valor && NUNCA_E_LEAD.has(`${chave}=${valor}`)) return true;
  }
  if (ehRede(tags)) return true;
  if (estaFechado(tags)) return true;
  return false;
}

/// ══════════════════════════════════════════════════════════════
///  A META CONTA O QUE ELE VAI CONSEGUIR ABORDAR
/// ══════════════════════════════════════════════════════════════
///
///  Medido em Recife, 2026-09-01: 101 leads de salão e barbearia, dos
///  quais 7 com WhatsApp. Uma busca que para em 100 "leads" e entrega 7
///  contatáveis cumpriu o número e não cumpriu o pedido.
///
///  Com o alvo ligado à meta, quem pede 100 com WhatsApp faz a busca
///  continuar varrendo até achar 100 com WhatsApp, ou até o mapa acabar,
///  e aí a tela diz quantos existiam de verdade. As duas respostas são
///  úteis; parar em 100 nomes sem telefone não é nenhuma das duas.
function temCelular(tags: Record<string, string>): boolean {
  const bruto =
    tags["contact:whatsapp"] ??
    tags.whatsapp ??
    tags["contact:mobile"] ??
    tags.mobile ??
    tags["contact:phone"] ??
    tags.phone ??
    null;
  return classificarTelefone(bruto) === "celular";
}

function temInstagram(tags: Record<string, string>): boolean {
  return Boolean(tags["contact:instagram"] ?? tags.instagram);
}

/// O site conta como caminho para contato porque o diagnóstico abre esse
/// site e resgata de lá o telefone, o @ e o e-mail que a fonte não tinha.
/// Medido: dos 9 sites abertos numa amostra, 4 renderam canal novo.
function podeRenderContato(tags: Record<string, string>): boolean {
  return Boolean(
    tags.website ??
      tags["contact:website"] ??
      tags.email ??
      tags["contact:email"],
  );
}

export function atendeAlvoNaFonte(
  tags: Record<string, string>,
  alvo: AlvoBusca,
): boolean {
  switch (alvo) {
    case "whatsapp":
      return temCelular(tags) || podeRenderContato(tags);
    case "instagram":
      return temInstagram(tags) || podeRenderContato(tags);
    case "ambos":
      return (temCelular(tags) && temInstagram(tags)) || podeRenderContato(tags);
    case "qualquer":
      return true;
  }
}

/// ══════════════════════════════════════════════════════════════
///  AS CONSULTAS QUE VÃO PARA O SERVIDOR
/// ══════════════════════════════════════════════════════════════
///
///  Uma tarefa só, com tudo dentro. Medido em Porto Alegre: nove
///  etiquetas mais cinco nomes numa consulta devolveram 143 leads em 13,6
///  segundos, contra 22 leads em 283 segundos quando a mesma busca foi
///  fatiada em retângulos. Se o servidor recusar, `varrer` divide.
///
///  A busca por NOME é o que pega quem está etiquetado errado, que no
///  OpenStreetMap do Brasil é muita gente: metade dos salões está como
///  `shop=yes` com "Salão da Ju" escrito no nome.
/// ══════════════════════════════════════════════════════════════
///  ETIQUETA É BARATA, NOME É CARO. NÃO VIAJAM JUNTOS
/// ══════════════════════════════════════════════════════════════
///
///  Medido em Canoas, 20/09/2026, contra o Overpass, e foi o que mudou
///  este desenho:
///
///    6 filtros, sendo 2 etiquetas e 4 nomes         2,6s
///    5 filtros, sendo 1 etiqueta  e 4 nomes        30,5s
///    4 filtros, sendo 1 etiqueta  e 3 nomes        19,5s
///    1 filtro,  sendo 0 etiqueta  e 1 nome         19,0s
///
///  A etiqueta é indexada e atravessa a cidade em segundos. O
///  `["name"~"...",i]` é varredura de texto sobre tudo que existe no
///  retângulo, e cada um custa dezenas de segundos sozinho.
///
///  Numa consulta única os dois viajavam juntos, e o resultado era o
///  pior dos dois mundos: a parte barata ficava presa esperando a cara,
///  e se o servidor recusasse pelo tamanho, as etiquetas se perdiam
///  junto com os nomes.
///
///  Agora saem separados. A primeira tarefa leva TODAS as etiquetas e
///  volta rápido, que é o que faz a lista começar a encher. Os nomes vêm
///  depois, em blocos pequenos, e cada bloco que estourar o prazo volta
///  na continuação sem levar o resto junto.
export function tarefasDoNicho(julgador: Julgador, caixa: Caixa): Tarefa[] {
  const tarefas: Tarefa[] = [];

  const porEtiqueta = julgador.etiquetas.map((e) => {
    const [chave, valor] = e.split("=");
    return `["${chave}"="${valor}"]`;
  });
  if (porEtiqueta.length > 0) {
    tarefas.push({ filtros: porEtiqueta, caixa, nivelMapa: 0, custo: "barata" });
  }

  // As raízes do catálogo entram a partir de 4 letras, e as palavras
  // soltas da frase digitada só a partir de 5.
  //
  // A diferença não é capricho: `odonto` foi escolhida à mão para
  // odontologia e é precisa, enquanto uma palavra qualquer de 4 letras
  // que ele digitou casa com pedaço de nome aleatório e faz a consulta
  // custar caro sem trazer nada. O julgamento fino acontece depois, em
  // `aceita`, que é barato porque roda em memória.
  const curadas = new Set(julgador.curadas);
  const porNome = [
    ...julgador.curadas.filter((p) => p.length >= 4),
    ...julgador.palavras.filter((p) => p.length >= 5 && !curadas.has(p)),
  ];

  // Blocos de três. Cada `name~` custa caro sozinho, então o bloco
  // pequeno é o que mantém a consulta dentro do prazo em vez de voltar
  // 504 e desperdiçar a viagem inteira.
  for (let i = 0; i < porNome.length; i += 3) {
    tarefas.push({
      filtros: porNome.slice(i, i + 3).map((p) => `["name"~"${p}",i]`),
      caixa,
      nivelMapa: 0,
      // Varredura de texto: 19 a 30 segundos medidos. Ver `custo` em
      // varredura.ts.
      custo: "cara",
    });
  }

  return tarefas;
}

/// ══════════════════════════════════════════════════════════════
///  AMPLIAR PARA O LADO CERTO, E NÃO PARA TUDO
/// ══════════════════════════════════════════════════════════════
///
///  Em 11/09/2026 ele abriu a lista e reclamou com razão: pediu clínicas
///  e recebeu sorveteria e borracharia. Disse a frase que define o
///  produto: "eu quero lugares que vão botar dinheiro no meu bolso".
///
///  A causa não era bug, era desenho. Quando o nicho pedido acabava, o
///  modo aberto perguntava por `shop`, `amenity`, `office` e `leisure`
///  inteiros, ou seja, TODO o comércio da região. Foi decisão dele em
///  setembro, para conseguir chegar a cem leads. Só que cem leads
///  misturados valem menos que vinte que pagam.
///
///  Agora a ampliação vai para nichos de ticket alto: consultório,
///  clínica, escritório, construtora, imobiliária. Gente que cobra caro
///  pelo próprio serviço tem verba para site e entende o que ele custa.
///
///  ═══ O QUE FICOU DE FORA, E POR QUÊ ═══
///
///  Sorveteria, lanchonete, padaria, mercearia, açougue, borracharia,
///  bar e tabacaria. Não é desprezo pelo ramo: é margem. Comércio de
///  giro rápido vende por metro quadrado e por vitrine, não por site, e
///  o dono raramente tem de onde tirar dois mil reais para presença
///  digital. Mandar mensagem para eles gasta o tempo dele e o número
///  dele.
///
///  Se um dia ele quiser esses de volta, é acrescentar aqui.
const NICHOS_QUE_PAGAM: string[] = [
  // ── Saúde, o de maior ticket depois do jurídico ──
  "amenity=dentist",
  "healthcare=dentist",
  "amenity=doctors",
  "amenity=clinic",
  "healthcare=doctor",
  "healthcare=clinic",
  "healthcare=physiotherapist",
  "healthcare=psychotherapist",
  "healthcare=alternative",
  "healthcare=laboratory",
  "amenity=veterinary",
  "shop=optician",
  "shop=hearing_aids",
  "shop=medical_supply",

  // ── Serviços profissionais ──
  "office=lawyer",
  "office=accountant",
  "office=estate_agent",
  "office=architect",
  "office=engineer",
  "office=insurance",
  "office=financial",
  "office=consulting",
  "office=tax_advisor",
  "office=notary",
  "office=advertising_agency",
  "office=it",
  "office=employment_agency",
  "office=company",

  // ── Estética, que é onde mais se investe em imagem ──
  "shop=beauty",
  "shop=cosmetics",
  "amenity=spa",
  "leisure=spa",
  "shop=hairdresser",
  "craft=hairdresser",
  "shop=tattoo",

  // ── Ticket alto por valor de produto ──
  "shop=car",
  "shop=motorcycle",
  "shop=jewelry",
  "shop=furniture",
  "shop=kitchen",
  "shop=interior_decoration",
  "shop=flooring",
  "shop=doityourself",
  "shop=trade",
  "craft=window_construction",
  "craft=metal_construction",
  "craft=carpenter",

  // ── Educação e hospedagem privadas ──
  "amenity=driving_school",
  "amenity=language_school",
  "amenity=music_school",
  "leisure=fitness_centre",
  "tourism=hotel",
  "tourism=guest_house",
];

/// O mesmo conjunto, para consulta rápida em `aceita` e na pontuação.
export const ETIQUETAS_QUE_PAGAM = new Set(NICHOS_QUE_PAGAM);

/// As consultas do modo aberto. Antes eram seis chaves inteiras
/// (`shop`, `amenity`, ...), que é como sorveteria entrava. Agora são as
/// etiquetas de ticket alto, agrupadas para caber numa consulta por
/// bloco: `varrer` divide sozinha se o servidor recusar.
export function tarefasAbertas(caixa: Caixa): Tarefa[] {
  const filtros = NICHOS_QUE_PAGAM.map((e) => {
    const [chave, valor] = e.split("=");
    return `["${chave}"="${valor}"]["name"]`;
  });

  // Blocos de quatro, que é o mesmo teto que `varrer` usa antes de
  // partir a consulta. Manda já partido em vez de esperar o 504.
  const tarefas: Tarefa[] = [];
  for (let i = 0; i < filtros.length; i += 4) {
    tarefas.push({ filtros: filtros.slice(i, i + 4), caixa, nivelMapa: 0, custo: "barata" });
  }
  return tarefas;
}
