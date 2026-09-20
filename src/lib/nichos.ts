/// ══════════════════════════════════════════════════════════════
///  O QUE ELE DIGITA NUNCA É O QUE O MAPA GUARDA
/// ══════════════════════════════════════════════════════════════
///
///  Este arquivo existe por uma medição feita em Canoas, 20/09/2026,
///  contra o Overpass, com os filtros que a busca gerava naquele dia:
///
///    "consultório odontológico"   2 filtros, nenhuma etiqueta      0
///    "clínica de estética"        2 filtros, nenhuma etiqueta      0
///    "advogados"                  1 filtro                         1
///    "advogado"                   4 filtros                        3
///    "dentista"                   6 filtros                        3
///    "escritório de advocacia"    5 filtros                        4
///
///  Os dois zeros não são cidade vazia. São a pergunta saindo errada.
///
///  A causa estava numa linha de `classificar.ts`:
///
///      if (semAcento(conhecido) === chave)
///
///  Igualdade exata contra um dicionário de 23 nichos. "consultório
///  odontológico" não é igual a "clínica odontológica" nem a "dentista",
///  então o dicionário devolvia NADA, e a busca caía nas palavras soltas
///  da frase digitada: `consultorio` e `odontologico`. Quase nenhuma
///  clínica se chama "Consultório Odontológico Alguma Coisa". Elas se
///  chamam "Odonto Art", "Odontologia ULBRA", "Clínica Dr. Fulano".
///
///  O mesmo buraco engolia o plural: "advogados" não é "advogado", e
///  sobrava UM filtro para a cidade inteira.
///
///  ═══ COMO ESTE CATÁLOGO RESOLVE ═══
///
///  Casamento por RAIZ, não por igualdade. Cada segmento carrega os
///  pedaços de palavra que o identificam, truncados onde a palavra se
///  ramifica: `odontolog` cobre odontologia, odontológico e
///  odontológica de uma vez, e `advogad` cobre advogado, advogada e
///  advogados.
///
///  E cada segmento carrega DUAS listas, porque são dois trabalhos:
///
///    etiquetas   o que o mapa usa quando alguém etiquetou direito
///    nomes       as raízes que aparecem no NOME do negócio, que é o
///                que salva quem está como `shop=yes`, e no Brasil
///                isso é a maioria
///
///  ═══ POR QUE OS GENÉRICOS SÃO SEPARADOS ═══
///
///  "consultório" aparece em consultório odontológico E em consultório
///  médico. Se as duas listas competissem no mesmo nível, pedir dentista
///  traria clínico geral junto, e ele já disse a frase que decide isto:
///  "quando eu pedir 100 dentistas, eu quero 100 dentistas".
///
///  Então o genérico só é consultado quando nenhuma raiz específica
///  casou em segmento nenhum. "consultório odontológico" casa por
///  `odontolog` e para ali. "consultório" sozinho cai no genérico e
///  traz os dois, que é o certo, porque foi o que ele pediu.

export type Segmento = {
  /// Como o segmento é chamado, para a tela poder dizer o que buscou.
  rotulo: string;
  /// Raízes que identificam este segmento no que foi digitado. Sem
  /// acento, minúsculas, truncadas onde a palavra se ramifica.
  gatilhos: string[];
  /// Raízes largas demais para decidir sozinhas. Só entram quando
  /// nenhum gatilho específico casou em segmento nenhum.
  genericos?: string[];
  /// Etiquetas reais do OpenStreetMap, no formato `chave=valor`.
  etiquetas: string[];
  /// Raízes que aparecem no nome do estabelecimento. Viram filtro
  /// `["name"~"raiz",i]` na consulta e também julgam o que voltou.
  nomes: string[];
  /// ══════════════════════════════════════════════════════════════
  ///  AS FRASES, QUE SÓ SERVEM PARA FONTE DE TEXTO LIVRE
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  O Overpass não entende frase: ele quer etiqueta ou regex. O
  ///  Google Places entende, e é a fonte onde "escritório de advocacia
  ///  em Canoas" e "advogado trabalhista em Canoas" devolvem listas
  ///  diferentes e as duas úteis.
  ///
  ///  É aqui que a variação por segmento que ele pediu vira volume de
  ///  verdade, porque no Places cada frase é uma pergunta nova sobre a
  ///  mesma cidade.
  ///
  ///  Opcional: sem isto, a frase é o próprio rótulo do segmento, que
  ///  já é português correto. Quem tem lista própria é quem ganha com
  ///  mais de um jeito de perguntar.
  buscas?: string[];
};

/// ══════════════════════════════════════════════════════════════
///  O CATÁLOGO
/// ══════════════════════════════════════════════════════════════
///
///  A ordem não importa para o casamento, mas a cobertura importa
///  muito: segmento que não está aqui volta a depender da IA, e a IA
///  cai. Medido em 01/09/2026: das 6 traduções de uma busca, 3
///  falharam com 503 ou tempo esgotado.
///
///  A advocacia vem primeiro e é a mais cuidada de propósito. É o nicho
///  da VOULT desde 05/09/2026, é o ticket mais alto, e é onde o
///  OpenStreetMap ajuda menos: `office=lawyer` cobre uma fração dos
///  escritórios, e o resto está como `office=yes` com o ramo escrito só
///  no nome.
export const SEGMENTOS: Segmento[] = [
  {
    rotulo: "Advocacia",
    gatilhos: ["advogad", "advocacia", "juridic", "oab"],
    etiquetas: ["office=lawyer", "office=notary"],
    // "Ernani Daniel Advogados Associados", "Mossmann Advocacia",
    // "Assessoria Jurídica Tal". `associad` sozinho traria clínica
    // junto, então fica de fora: quem se chama só "Associados" volta
    // pela etiqueta.
    nomes: ["advocacia", "advogad", "juridic"],
    buscas: ["escritório de advocacia", "advogado", "assessoria jurídica", "sociedade de advogados"],
  },
  {
    rotulo: "Contabilidade",
    gatilhos: ["contabil", "contador", "contadora", "escrita fiscal"],
    etiquetas: ["office=accountant", "office=tax_advisor"],
    nomes: ["contabil", "contador", "fiscal"],
    buscas: ["escritório de contabilidade", "contador", "assessoria contábil"],
  },
  {
    rotulo: "Odontologia",
    gatilhos: [
      "odontolog",
      "odonto",
      "dentist",
      "dentaria",
      "dentario",
      "ortodont",
      "implantodont",
    ],
    etiquetas: ["amenity=dentist", "healthcare=dentist"],
    // `odonto` e `dental` são os dois nomes comerciais mais usados, e
    // foram o que a medição de Canoas achou: "Odonto Art",
    // "Odontologia ULBRA".
    nomes: ["odonto", "dental", "dentaria", "ortodont", "sorriso"],
    buscas: ["clínica odontológica", "dentista", "consultório odontológico", "ortodontia"],
  },
  {
    rotulo: "Medicina e clínicas",
    gatilhos: [
      "medic",
      "clinica geral",
      "cardiolog",
      "dermatolog",
      "pediatr",
      "ginecolog",
      "ortoped",
      "oftalmolog",
      "urolog",
      "endocrinolog",
      "otorrino",
    ],
    genericos: ["consultorio", "clinica", "ambulatorio"],
    etiquetas: [
      "amenity=doctors",
      "amenity=clinic",
      "healthcare=doctor",
      "healthcare=clinic",
      "healthcare=centre",
    ],
    nomes: ["clinica", "consultorio", "medic", "saude"],
    buscas: ["clínica médica", "consultório médico", "centro médico"],
  },
  {
    rotulo: "Psicologia e terapia",
    gatilhos: ["psicolog", "psicoterap", "psicanal", "terapeuta", "psiquiatr"],
    etiquetas: ["healthcare=psychotherapist", "healthcare=counselling"],
    nomes: ["psicolog", "psiquiatr", "terapia"],
    buscas: ["psicólogo", "clínica de psicologia", "psicoterapia"],
  },
  {
    rotulo: "Fisioterapia",
    gatilhos: ["fisioterap", "quiroprax", "osteopat", "pilates clinico"],
    etiquetas: ["healthcare=physiotherapist"],
    nomes: ["fisio", "reabilit", "quiroprax"],
    buscas: ["clínica de fisioterapia", "fisioterapeuta"],
  },
  {
    rotulo: "Nutrição",
    gatilhos: ["nutric", "nutrolog"],
    etiquetas: ["healthcare=nutrition_counselling", "healthcare=dietitian"],
    nomes: ["nutri"],
    buscas: ["nutricionista", "consultório de nutrição"],
  },
  {
    rotulo: "Veterinária e pet",
    gatilhos: ["veterinar", "pet shop", "petshop", "banho e tosa"],
    etiquetas: ["amenity=veterinary", "shop=pet", "shop=pet_grooming"],
    nomes: ["veterinar", "petshop", "pet shop", "agropet"],
    buscas: ["clínica veterinária", "pet shop", "banho e tosa"],
  },
  {
    rotulo: "Estética e beleza",
    gatilhos: [
      "estetic",
      "harmonizac",
      "depilac",
      "micropigment",
      "sobrancelha",
      "podolog",
    ],
    etiquetas: ["shop=beauty", "shop=cosmetics", "amenity=spa", "leisure=spa"],
    nomes: ["estetica", "beleza", "studio"],
    buscas: ["clínica de estética", "estética facial", "depilação a laser", "harmonização facial"],
  },
  {
    rotulo: "Salão e cabeleireiro",
    gatilhos: ["salao", "cabeleir", "penteado", "manicure", "esmalteria"],
    etiquetas: [
      "shop=hairdresser",
      "craft=hairdresser",
      "shop=beauty",
      "shop=nails",
    ],
    nomes: ["salao", "cabelo", "hair", "beleza"],
    buscas: ["salão de beleza", "cabeleireiro", "esmalteria"],
  },
  {
    rotulo: "Barbearia",
    gatilhos: ["barbear", "barber", "barbeiro"],
    etiquetas: ["shop=hairdresser", "shop=barber", "craft=hairdresser"],
    nomes: ["barbearia", "barber", "barbershop"],
    buscas: ["barbearia", "barbeiro"],
  },
  {
    rotulo: "Tatuagem",
    gatilhos: ["tatuagem", "tattoo", "tatuad", "piercing"],
    etiquetas: ["shop=tattoo"],
    nomes: ["tattoo", "tatuagem"],
  },
  {
    rotulo: "Academia e treino",
    gatilhos: ["academia", "crossfit", "pilates", "musculac", "personal train"],
    etiquetas: ["leisure=fitness_centre", "leisure=sports_centre"],
    nomes: ["academia", "crossfit", "pilates", "training"],
    buscas: ["academia", "studio de pilates", "crossfit"],
  },
  {
    rotulo: "Imobiliária",
    gatilhos: ["imobiliar", "imoveis", "corretor de imov", "corretora de imov"],
    etiquetas: ["office=estate_agent"],
    nomes: ["imobiliaria", "imoveis", "corretor"],
    buscas: ["imobiliária", "corretor de imóveis"],
  },
  {
    rotulo: "Arquitetura",
    gatilhos: ["arquitet", "urbanis", "design de interior"],
    etiquetas: ["office=architect", "shop=interior_decoration"],
    nomes: ["arquitet", "interiores"],
    buscas: ["escritório de arquitetura", "arquiteto", "design de interiores"],
  },
  {
    rotulo: "Engenharia",
    gatilhos: ["engenhar", "engenheir", "topograf", "calculo estrutural"],
    etiquetas: ["office=engineer", "craft=civil_engineer"],
    nomes: ["engenharia", "engenhar", "projetos"],
    buscas: ["escritório de engenharia", "engenharia civil"],
  },
  {
    rotulo: "Construção e reforma",
    gatilhos: ["construtora", "construcao civil", "reforma", "empreiteir"],
    etiquetas: ["craft=builder", "shop=doityourself", "shop=trade"],
    nomes: ["construtora", "construcao", "empreendimento"],
    buscas: ["construtora", "empresa de reformas"],
  },
  {
    rotulo: "Marcenaria e serralheria",
    gatilhos: ["marcenar", "serralher", "esquadria", "planejados"],
    etiquetas: [
      "craft=carpenter",
      "craft=metal_construction",
      "craft=window_construction",
      "shop=kitchen",
    ],
    nomes: ["marcenaria", "serralheria", "planejados", "esquadrias"],
    buscas: ["marcenaria", "serralheria", "móveis planejados"],
  },
  {
    rotulo: "Consultoria e assessoria",
    // `consultor` NÃO pode entrar aqui, e a medição mostrou o estrago:
    // "consultório" contém "consultor", então pedir consultório
    // odontológico trazia Motobombas, Engenharia Ambiental e Comércio
    // junto. `consultoria` termina em A e não casa com `consultorio`,
    // que termina em O.
    gatilhos: [
      "consultoria",
      "consultor empresarial",
      "consultor financeiro",
      "assessoria empresarial",
      "gestao empresarial",
    ],
    genericos: ["assessoria", "escritorio"],
    etiquetas: ["office=consulting", "office=company", "office=financial"],
    nomes: ["consultoria", "assessoria", "solucoes"],
    buscas: ["consultoria empresarial", "assessoria empresarial"],
  },
  {
    rotulo: "Seguros",
    gatilhos: ["seguro", "corretora de seguro", "securit"],
    etiquetas: ["office=insurance"],
    nomes: ["seguros", "corretora", "securit"],
    buscas: ["corretora de seguros", "corretor de seguros"],
  },
  {
    rotulo: "Agência de marketing",
    gatilhos: ["marketing", "publicidade", "propaganda", "social media"],
    etiquetas: ["office=advertising_agency", "shop=advertising_agency"],
    nomes: ["marketing", "publicidade", "agencia", "propaganda"],
    buscas: ["agência de marketing", "agência de publicidade"],
  },
  {
    rotulo: "Tecnologia e informática",
    gatilhos: ["informatic", "tecnologia", "software", "assistencia tecnica"],
    etiquetas: [
      "office=it",
      "shop=computer",
      "shop=electronics",
      "craft=electronics_repair",
    ],
    nomes: ["informatica", "tecnologia", "sistemas", "digital"],
    buscas: ["assistência técnica de informática", "empresa de tecnologia"],
  },
  {
    rotulo: "Autoescola",
    gatilhos: ["autoescola", "auto escola", "carteira de habilit"],
    etiquetas: ["amenity=driving_school"],
    nomes: ["autoescola", "auto escola"],
    buscas: ["autoescola", "centro de formação de condutores"],
  },
  {
    rotulo: "Escola de idiomas",
    gatilhos: ["idioma", "ingles", "espanhol", "curso de lingua"],
    etiquetas: ["amenity=language_school"],
    nomes: ["idiomas", "english", "ingles", "language"],
  },
  {
    rotulo: "Escola de música e dança",
    gatilhos: ["escola de musica", "musicaliz", "escola de danca", "ballet"],
    etiquetas: ["amenity=music_school", "leisure=dance", "amenity=arts_centre"],
    nomes: ["musica", "danca", "ballet"],
  },
  {
    rotulo: "Curso e treinamento",
    gatilhos: ["curso", "treinament", "capacitac", "preparatorio", "concurso"],
    etiquetas: [
      "amenity=training",
      "amenity=prep_school",
      "office=educational_institution",
    ],
    nomes: ["curso", "ensino", "educac", "treinamento"],
  },
  {
    rotulo: "Ótica",
    gatilhos: ["otica", "optica", "oculos"],
    etiquetas: ["shop=optician"],
    nomes: ["otica", "optica", "oculos"],
    buscas: ["ótica", "loja de óculos"],
  },
  {
    rotulo: "Farmácia e manipulação",
    gatilhos: ["farmac", "drogaria", "manipulac"],
    etiquetas: ["amenity=pharmacy", "shop=chemist"],
    nomes: ["farmacia", "drogaria", "manipulacao"],
  },
  {
    rotulo: "Laboratório e exames",
    gatilhos: ["laborator", "analises clinicas", "radiolog", "exame"],
    etiquetas: ["healthcare=laboratory", "healthcare=sample_collection"],
    nomes: ["laboratorio", "analises", "diagnostico"],
    buscas: ["laboratório de análises clínicas", "clínica de exames"],
  },
  {
    rotulo: "Oficina e autopeças",
    gatilhos: [
      "oficina",
      "mecanic",
      "autopeca",
      "auto peca",
      "funilar",
      "borrachar",
    ],
    etiquetas: [
      "shop=car_repair",
      "shop=motorcycle_repair",
      "shop=car_parts",
      "shop=tyres",
    ],
    nomes: ["oficina", "mecanica", "pneus", "funilaria"],
    buscas: ["oficina mecânica", "auto center", "autopeças"],
  },
  {
    rotulo: "Concessionária e veículos",
    gatilhos: [
      "concessionar",
      "seminovos",
      "veiculo",
      "automovel",
      "multimarcas",
    ],
    etiquetas: ["shop=car", "shop=motorcycle"],
    nomes: ["veiculos", "automoveis", "motors", "seminovos", "multimarcas"],
    buscas: ["revenda de veículos", "loja de carros seminovos"],
  },
  {
    rotulo: "Lava-rápido e estética automotiva",
    gatilhos: ["lava rapido", "lava-rapido", "estetica automotiv", "polimento"],
    etiquetas: ["shop=car_wash", "amenity=car_wash"],
    nomes: ["lava", "estetica automotiva"],
  },
  {
    rotulo: "Hotel e pousada",
    gatilhos: ["hotel", "pousada", "hostel", "hospedagem", "motel"],
    etiquetas: [
      "tourism=hotel",
      "tourism=guest_house",
      "tourism=hostel",
      "tourism=motel",
    ],
    nomes: ["hotel", "pousada", "hostel"],
    buscas: ["hotel", "pousada"],
  },
  {
    rotulo: "Restaurante",
    gatilhos: ["restaurante", "churrascar", "pizzar", "bistro", "sushi"],
    etiquetas: ["amenity=restaurant"],
    nomes: ["restaurante", "churrascaria", "pizzaria", "sushi", "cozinha"],
  },
  {
    rotulo: "Cafeteria e confeitaria",
    gatilhos: ["cafeteria", "confeitar", "doceria", "bolo"],
    etiquetas: ["amenity=cafe", "shop=pastry", "shop=confectionery"],
    nomes: ["cafe", "confeitaria", "doceria", "bolos"],
  },
  {
    rotulo: "Padaria",
    gatilhos: ["padar", "panific"],
    etiquetas: ["shop=bakery"],
    nomes: ["padaria", "panificadora", "panific"],
  },
  {
    rotulo: "Lanchonete",
    gatilhos: ["lanchonete", "lanche", "hamburgu", "hot dog", "pastel"],
    etiquetas: ["amenity=fast_food"],
    nomes: ["lanches", "lanchonete", "burger", "hamburgueria"],
  },
  {
    rotulo: "Joalheria e relojoaria",
    gatilhos: ["joalher", "joia", "relojoar", "ourives", "semijoia"],
    etiquetas: ["shop=jewelry", "shop=watches", "craft=jeweller"],
    nomes: ["joias", "joalheria", "relojoaria", "semijoias"],
    buscas: ["joalheria", "relojoaria"],
  },
  {
    rotulo: "Moda e vestuário",
    gatilhos: ["roupa", "moda", "boutique", "vestuar", "confecc"],
    etiquetas: ["shop=clothes", "shop=boutique", "shop=fashion_accessories"],
    nomes: ["moda", "boutique", "modas", "fashion"],
    buscas: ["loja de roupas", "boutique"],
  },
  {
    rotulo: "Calçados",
    gatilhos: ["calcad", "sapat", "tenis"],
    etiquetas: ["shop=shoes"],
    nomes: ["calcados", "sapataria", "shoes"],
  },
  {
    rotulo: "Móveis e decoração",
    gatilhos: ["moveis", "decorac", "colchao", "estofad"],
    etiquetas: [
      "shop=furniture",
      "shop=interior_decoration",
      "shop=bed",
      "craft=upholsterer",
    ],
    nomes: ["moveis", "decoracoes", "colchoes", "estofados"],
    buscas: ["loja de móveis", "loja de decoração"],
  },
  {
    rotulo: "Material de construção",
    gatilhos: ["material de construc", "materiais de construc", "ferragem"],
    etiquetas: [
      "shop=doityourself",
      "shop=hardware",
      "shop=trade",
      "shop=paint",
    ],
    nomes: ["materiais", "construcao", "ferragem", "deposito"],
    buscas: ["material de construção", "depósito de materiais"],
  },
  {
    rotulo: "Pisos e revestimentos",
    gatilhos: ["piso", "revestiment", "porcelanato", "ceramica"],
    etiquetas: ["shop=flooring", "shop=tiles"],
    nomes: ["pisos", "revestimentos", "porcelanato", "acabamentos"],
  },
  {
    rotulo: "Floricultura e paisagismo",
    gatilhos: ["floricultura", "flores", "buque", "jardinag", "paisagis"],
    etiquetas: ["shop=florist", "shop=garden_centre", "craft=gardener"],
    nomes: ["flores", "floricultura", "jardim", "paisagismo"],
  },
  {
    rotulo: "Gráfica e comunicação visual",
    gatilhos: ["grafica", "comunicacao visual", "impress", "banner", "adesiv"],
    etiquetas: [
      "shop=copyshop",
      "shop=printer",
      "craft=sign_maker",
      "craft=printer",
    ],
    nomes: ["grafica", "comunicacao visual", "impressos"],
    buscas: ["gráfica", "comunicação visual"],
  },
  {
    rotulo: "Fotografia e filmagem",
    gatilhos: ["fotograf", "filmagem", "audiovisual"],
    etiquetas: ["shop=photo", "craft=photographer"],
    nomes: ["foto", "fotografia", "filmes"],
    buscas: ["estúdio de fotografia", "fotógrafo profissional"],
  },
  {
    rotulo: "Lavanderia",
    gatilhos: ["lavanderia", "lavagem de roupa"],
    etiquetas: ["shop=laundry", "shop=dry_cleaning"],
    nomes: ["lavanderia"],
  },
  {
    rotulo: "Funerária",
    gatilhos: ["funerar", "cemiter"],
    etiquetas: ["shop=funeral_directors"],
    nomes: ["funeraria", "funeral", "memorial"],
  },
  {
    rotulo: "Agência de viagens",
    gatilhos: ["agencia de viage", "turismo", "passagem aerea"],
    etiquetas: ["shop=travel_agency", "office=travel_agent"],
    nomes: ["turismo", "viagens", "travel"],
  },
  {
    rotulo: "Despachante",
    gatilhos: ["despachant", "documentac veicular"],
    etiquetas: ["office=company"],
    nomes: ["despachante", "documentacao"],
  },
  {
    rotulo: "Eventos e buffet",
    gatilhos: ["buffet", "evento", "festa", "cerimonial", "casament"],
    etiquetas: ["amenity=events_venue", "shop=party", "office=event_management"],
    nomes: ["buffet", "eventos", "festas", "cerimonial"],
    buscas: ["buffet de eventos", "espaço para eventos", "cerimonial"],
  },
];

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/// ══════════════════════════════════════════════════════════════
///  DO QUE ELE DIGITOU PARA OS SEGMENTOS QUE AQUILO SIGNIFICA
/// ══════════════════════════════════════════════════════════════
///
///  Uma passada pelos gatilhos específicos. Se nenhum casou, uma segunda
///  pelos genéricos, que é o que faz "consultório" sozinho ainda
///  encontrar alguma coisa em vez de devolver lista vazia.
///
///  Devolve TODOS os que casaram, e não o primeiro: "clínica de
///  estética" casa com estética por `estetic`, e quem digita "clínica
///  odontológica" casa só com odontologia, porque `clinica` é genérico e
///  nem chega a ser consultado.
/// ══════════════════════════════════════════════════════════════
///  A RAIZ TEM QUE COMEÇAR UMA PALAVRA
/// ══════════════════════════════════════════════════════════════
///
///  Um `includes` solto casa no meio da palavra, e a medição pegou o
///  caso: "corretor de imóveis" casava com Móveis e decoração, porque
///  "imoveis" contém "moveis". O lead voltava com loja de colchão.
///
///  Exigir começo de palavra mata a classe inteira desse erro sem
///  perder nada do que funcionava: "odontolog" continua começando
///  "odontológico", e "advogad" continua começando "advogados".
///
///  Raiz com espaço dentro é a exceção, e por isso é tratada à parte:
///  "pet shop" e "lava rápido" já são a frase, e forçar começo de
///  palavra em cada pedaço não diria a mesma coisa.
function raizCasa(texto: string, raiz: string): boolean {
  const alvo = semAcento(raiz);
  if (!alvo) return false;
  if (alvo.includes(" ")) return texto.includes(alvo);

  const escapada = alvo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escapada}`).test(texto);
}

export function segmentosDoTermo(termo: string): Segmento[] {
  const texto = semAcento(termo);
  if (!texto) return [];

  const especificos = SEGMENTOS.filter((s) =>
    s.gatilhos.some((g) => raizCasa(texto, g)),
  );
  if (especificos.length > 0) return especificos;

  return SEGMENTOS.filter((s) =>
    (s.genericos ?? []).some((g) => raizCasa(texto, g)),
  );
}

/// Tudo que o catálogo sabe sobre os nichos pedidos, já somado e sem
/// repetição. É o que `julgadorDeNicho` consome.
export function conhecimentoDe(nichos: string[]): {
  etiquetas: string[];
  nomes: string[];
  rotulos: string[];
  /// As frases para fonte de texto livre. Já inclui o que ele digitou,
  /// porque ninguém conhece o próprio mercado melhor que ele: se pediu
  /// "advogado trabalhista", essa frase vale mais que qualquer variação
  /// que o catálogo invente.
  buscas: string[];
} {
  const etiquetas = new Set<string>();
  const nomes = new Set<string>();
  const rotulos = new Set<string>();
  const buscas = new Set<string>();

  for (const nicho of nichos) {
    const digitado = nicho.trim();
    if (digitado) buscas.add(digitado);

    for (const segmento of segmentosDoTermo(nicho)) {
      rotulos.add(segmento.rotulo);
      for (const e of segmento.etiquetas) etiquetas.add(e);
      for (const n of segmento.nomes) nomes.add(semAcento(n));

      // Sem lista própria, a frase é o rótulo, que já é português
      // correto e funciona numa busca de texto.
      for (const b of segmento.buscas ?? [segmento.rotulo]) buscas.add(b);
    }
  }

  return {
    etiquetas: [...etiquetas],
    nomes: [...nomes],
    rotulos: [...rotulos],
    buscas: [...buscas],
  };
}
