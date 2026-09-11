import type { Caixa } from "./osm";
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

/// Nichos que a lista fixa cobre sem precisar de IA nenhuma. Não é para
/// substituir o modelo: é o chão quando ele está fora do ar.
const ETIQUETAS_CONHECIDAS: Record<string, string[]> = {
  barbearia: ["shop=hairdresser", "shop=barber", "craft=hairdresser"],
  cabeleireiro: ["shop=hairdresser", "shop=beauty"],
  "salão de beleza": ["shop=beauty", "shop=hairdresser", "shop=massage"],
  estética: ["shop=beauty", "shop=cosmetics", "amenity=spa"],
  manicure: ["shop=beauty", "shop=nails"],
  "pet shop": ["shop=pet", "shop=pet_grooming", "amenity=veterinary"],
  veterinário: ["amenity=veterinary", "shop=pet"],
  restaurante: ["amenity=restaurant", "amenity=fast_food"],
  lanchonete: ["amenity=fast_food", "amenity=cafe"],
  padaria: ["shop=bakery", "shop=pastry"],
  academia: ["leisure=fitness_centre", "leisure=sports_centre"],
  dentista: ["amenity=dentist", "healthcare=dentist"],
  "clínica odontológica": ["amenity=dentist", "healthcare=dentist"],
  médico: ["amenity=doctors", "amenity=clinic", "healthcare=doctor"],
  advogado: ["office=lawyer"],
  contador: ["office=accountant"],
  // Estava faltando: quem digita "contabilidade" caía só na busca por
  // nome, sem a etiqueta que o mapa de fato usa.
  contabilidade: ["office=accountant"],
  advocacia: ["office=lawyer"],
  "escritório de advocacia": ["office=lawyer"],
  imobiliária: ["office=estate_agent"],
  oficina: ["shop=car_repair", "shop=motorcycle_repair"],
  farmácia: ["amenity=pharmacy", "shop=chemist"],
  hotel: ["tourism=hotel", "tourism=guest_house"],
};

/// ══════════════════════════════════════════════════════════════
///  COMO O NEGÓCIO SE CHAMA NÃO É COMO ELE É PROCURADO
/// ══════════════════════════════════════════════════════════════
///
///  Buscar "advogado" achava quase nada, e a razão é boba: a busca por
///  nome usa a palavra digitada, e escritório nenhum se chama "Advogado
///  Alguma Coisa". Eles se chamam "Silva Advocacia", "Advogados
///  Associados", "Assessoria Jurídica Tal".
///
///  A etiqueta `office=lawyer` existe e é usada, mas cobre pouco: no
///  OpenStreetMap do Brasil boa parte dos escritórios está como
///  `office=yes` com o ramo escrito só no nome. Sem estas palavras, a
///  camada 2 do julgamento, que é justamente a que salva quem está
///  etiquetado errado, ficava cega.
///
///  As entradas aqui são os nichos que pagam mais, porque é onde errar a
///  busca custa mais caro. Os pedaços são propositalmente truncados:
///  `advogad` cobre advogado, advogada e advogados numa palavra só, e a
///  comparação é por `includes`, não por palavra inteira.
const SINONIMOS_DE_NOME: Record<string, string[]> = {
  advogado: ["advocacia", "advogad", "juridic"],
  advocacia: ["advocacia", "advogad", "juridic"],
  "escritório de advocacia": ["advocacia", "advogad", "juridic"],
  contador: ["contabil", "contabilidade"],
  contabilidade: ["contabil", "contador"],
  dentista: ["odonto", "odontolog", "dentaria", "dental"],
  "clínica odontológica": ["odonto", "odontolog", "dentaria", "dental"],
  arquiteto: ["arquitetura", "arquitet"],
  engenheiro: ["engenharia", "engenhar"],
  imobiliária: ["imobiliaria", "imoveis", "corretor"],
  psicólogo: ["psicolog", "psicoterapia"],
  veterinário: ["veterinar", "petshop"],
  estética: ["estetica", "esteticista", "harmonizacao"],
  academia: ["academia", "crossfit", "pilates"],
};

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
  /// Falso quando a IA não respondeu e o julgamento caiu para a lista fixa
  /// mais o nome. A rota usa isto para avisar na tela.
  viaIA: boolean;
};

/// Aceita tudo. É o que a busca usa quando ele não pede nicho nenhum e
/// quer ver o que existe no lugar.
export function julgadorAberto(alvo: AlvoBusca = "qualquer"): Julgador {
  return {
    aceita: (tags) => !ehDescartavel(tags) && atendeAlvoNaFonte(tags, alvo),
    etiquetas: [],
    palavras: [],
    viaIA: false,
  };
}

export async function julgadorDeNicho(
  nichos: string[],
  alvo: AlvoBusca = "qualquer",
): Promise<Julgador> {
  const etiquetas = new Set<string>();
  const palavras = new Set<string>();
  let viaIA = false;

  for (const nicho of nichos) {
    const chave = semAcento(nicho.trim());

    // A palavra digitada sempre entra: é a única coisa que não depende de
    // serviço nenhum estar no ar.
    for (const p of palavrasDe(nicho)) palavras.add(p);

    for (const [conhecido, lista] of Object.entries(ETIQUETAS_CONHECIDAS)) {
      if (semAcento(conhecido) === chave) {
        for (const e of lista) etiquetas.add(e);
      }
    }

    // Os apelidos do ramo entram junto com a palavra digitada. É o que
    // faz "advogado" encontrar "Silva Advocacia", que é como o escritório
    // realmente se chama.
    for (const [conhecido, lista] of Object.entries(SINONIMOS_DE_NOME)) {
      if (semAcento(conhecido) === chave) {
        for (const p of lista) palavras.add(semAcento(p));
      }
    }

    // A IA amplia: traz as etiquetas dos nichos vizinhos, que é o que faz
    // "salão de beleza" cobrir barbearia, estética e manicure na mesma
    // busca. Falha dela não trava nada, só encolhe o leque.
    const traduzido = await traduzirNicho(nicho);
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

  return {
    etiquetas: listaEtiquetas,
    palavras: listaPalavras,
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
export function tarefasDoNicho(julgador: Julgador, caixa: Caixa): Tarefa[] {
  const filtros = [
    ...julgador.etiquetas.map((e) => {
      const [chave, valor] = e.split("=");
      return `["${chave}"="${valor}"]`;
    }),
    // Palavra de 5 letras ou mais no filtro do servidor: com 4 o regex
    // casa com pedaço de palavra qualquer e a consulta fica cara sem
    // trazer nada. O julgamento fino acontece depois, em `aceita`.
    ...julgador.palavras
      .filter((p) => p.length >= 5)
      .map((p) => `["name"~"${p}",i]`),
  ];

  if (filtros.length === 0) return [];
  return [{ filtros, caixa, nivelMapa: 0 }];
}

/// As consultas do modo aberto, quando ele quer ver tudo que existe no
/// lugar em vez de um nicho. Uma por chave: medido, `shop` sozinho
/// atravessa Porto Alegre inteira em 16s com 1.690 lugares, enquanto as
/// sete juntas devolvem 504. `amenity` é a maior e costuma precisar de
/// divisão, que `varrer` faz sozinha quando recebe a recusa.
export function tarefasAbertas(caixa: Caixa): Tarefa[] {
  return ["shop", "amenity", "craft", "office", "healthcare", "leisure"].map(
    (chave) => ({
      filtros: [`["${chave}"]["name"]`],
      caixa,
      nivelMapa: 0,
    }),
  );
}
