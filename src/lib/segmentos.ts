/// ══════════════════════════════════════════════════════════════
///  O QUE O MAPA CHAMA DE hairdresser, ELE CHAMA DE CABELEIREIRO
/// ══════════════════════════════════════════════════════════════
///
///  A categoria de um lead vem da etiqueta do OpenStreetMap, escrita em
///  inglês técnico e feita para máquina: `car_parts`, `greengrocer`,
///  `doityourself`. Isso vazava direto para a tela e para o filtro, e ele
///  pediu em português, com razão: ninguém trabalha com uma lista de
///  segmentos que precisa ser traduzida de cabeça a cada leitura.
///
///  A lista cobre o que aparece de verdade em cidade brasileira. O que não
///  estiver aqui aparece assim mesmo, com o sublinhado virando espaço, e
///  isso é melhor que sumir: segmento estranho na tela é um convite para
///  acrescentar a tradução, enquanto campo vazio esconde o lead.
const EM_PORTUGUES: Record<string, string> = {
  // ── Beleza e estética ──
  hairdresser: "Cabeleireiro",
  barber: "Barbearia",
  beauty: "Estética e beleza",
  nails: "Manicure",
  cosmetics: "Cosméticos",
  massage: "Massagem",
  spa: "Spa",

  // ── Saúde ──
  dentist: "Odontologia",
  doctors: "Consultório médico",
  clinic: "Clínica",
  hospital: "Hospital",
  pharmacy: "Farmácia",
  chemist: "Farmácia e drogaria",
  veterinary: "Veterinário",
  physiotherapist: "Fisioterapia",
  psychotherapist: "Psicologia",

  // ── Serviços profissionais ──
  lawyer: "Advocacia",
  accountant: "Contabilidade",
  estate_agent: "Imobiliária",
  insurance: "Seguros",
  financial: "Serviços financeiros",
  employment_agency: "Agência de empregos",
  travel_agent: "Agência de viagens",
  advertising_agency: "Agência de publicidade",
  it: "Tecnologia e informática",
  notary: "Cartório",
  educational_institution: "Instituição de ensino",
  telecommunication: "Telecomunicações",

  // ── Alimentação ──
  restaurant: "Restaurante",
  fast_food: "Lanchonete",
  cafe: "Cafeteria",
  bakery: "Padaria",
  pastry: "Confeitaria",
  confectionery: "Doces e bombons",
  seafood: "Peixaria",
  supermarket: "Supermercado",
  convenience: "Mercearia",
  food_court: "Praça de alimentação",

  // ── Veículos ──
  car: "Concessionária",
  car_repair: "Oficina mecânica",
  motorcycle: "Motos",
  motorcycle_repair: "Oficina de motos",
  car_wash: "Lava-rápido",
  fuel: "Posto de combustível",
  bicycle: "Bicicletaria",

  // ── Casa e construção ──
  furniture: "Móveis",
  paint: "Tintas",
  electrical: "Material elétrico",
  interior_decoration: "Decoração",
  flooring: "Pisos e revestimentos",
  kitchen: "Cozinhas planejadas",
  bed: "Colchões",
  houseware: "Utilidades domésticas",
  locksmith: "Chaveiro",

  // ── Comércio ──
  clothes: "Roupas",
  shoes: "Calçados",
  jewelry: "Joalheria",
  bag: "Bolsas e acessórios",
  boutique: "Boutique",
  fabric: "Tecidos",
  sports: "Artigos esportivos",
  toys: "Brinquedos",
  books: "Livraria",
  stationery: "Papelaria",
  gift: "Presentes",
  florist: "Floricultura",
  pet: "Pet shop",
  pet_grooming: "Banho e tosa",
  mobile_phone: "Celulares",
  computer: "Informática",
  electronics: "Eletrônicos",
  photo: "Fotografia",
  music: "Música",
  variety_store: "Loja de variedades",
  department_store: "Loja de departamentos",
  mall: "Shopping",
  printer: "Gráfica",
  travel_agency: "Agência de viagens",
  funeral_directors: "Funerária",
  second_hand: "Brechó",
  charity: "Bazar beneficente",
  tobacco: "Tabacaria",
  wholesale: "Atacado",
  trade: "Materiais e atacado",

  // ── Lazer e hospedagem ──
  fitness_centre: "Academia",
  sports_centre: "Centro esportivo",
  hotel: "Hotel",
  guest_house: "Pousada",
  hostel: "Hostel",
  apartment: "Apart-hotel",
  swimming_pool: "Piscina",
  dance: "Escola de dança",
  cinema: "Cinema",
  nightclub: "Casa noturna",
  theatre: "Teatro",

  // ── Faltavam, e apareciam crus na tela em 11/09/2026 ──
  //
  //  Ele mandou o print da lista e apareciam "Music school",
  //  "Construction company" e "Art", em inglês, porque o dicionário não
  //  tinha e o texto caía no plano B, que só troca underline por espaço
  //  e põe maiúscula. Etiqueta em inglês na tela entrega que o dado veio
  //  cru de fonte estrangeira.
  music_school: "Escola de música",
  language_school: "Escola de idiomas",
  driving_school: "Autoescola",
  art: "Arte e decoração",
  artwork: "Arte",
  construction: "Construção civil",
  company: "Empresa",
  yes: "Comércio",
  engineer: "Engenharia",
  architect: "Arquitetura",
  tattoo: "Tatuagem",
  ice_cream: "Sorveteria",
  beverages: "Bebidas",
  butcher: "Açougue",
  greengrocer: "Hortifrúti",
  deli: "Empório",
  bar: "Bar",
  pub: "Pub",
  doityourself: "Material de construção",
  hardware: "Ferragens",
  garden_centre: "Jardinagem",
  car_parts: "Autopeças",
  tyres: "Borracharia",
  laundry: "Lavanderia",
  dry_cleaning: "Lavanderia a seco",
  copyshop: "Gráfica rápida",
  optician: "Ótica",
  hearing_aids: "Aparelhos auditivos",
  medical_supply: "Produtos médicos",
  nutrition_supplements: "Suplementos",
  herbalist: "Produtos naturais",
  perfumery: "Perfumaria",

  // ── Ofícios ──
  carpenter: "Marcenaria",
  electrician: "Eletricista",
  plumber: "Encanador",
  painter: "Pintor",
  photographer: "Fotógrafo",
  shoemaker: "Sapateiro",
  tailor: "Alfaiataria",
  jeweller: "Joalheiro",
  gardener: "Jardineiro",
  brewery: "Cervejaria",
  confectioner: "Confeiteiro",
  sign_maker: "Comunicação visual",
  key_cutter: "Chaveiro",
  upholsterer: "Estofador",
  window_construction: "Esquadrias",
  metal_construction: "Serralheria",
};

/// ── Faltavam na base dele em 24/09/2026 ──
///
/// Levantadas no banco: 42 categorias de leads reais sem tradução, que
/// chegavam à IA como "Ramo: Water sports" ou "Ramo: Chamber".
const FALTAVAM: Record<string, string> = {
  coffee: "Cafeteria",
  dojo: "Artes marciais",
  general: "Comércio",
  electronics_repair: "Conserto de eletrônicos",
  health_food: "Produtos naturais",
  alternative: "Terapias alternativas",
  dressmaker: "Costureira",
  guide: "Guia de turismo",
  craft: "Artesanato",
  handicraft: "Artesanato",
  antiques: "Antiquário",
  chamber: "Entidade de classe",
  animal_boarding: "Hotel para pets",
  frame: "Molduras",
  water_utility: "Saneamento",
  association: "Associação",
  construction_company: "Construtora",
  studio: "Estúdio",
  prep_school: "Cursinho",
  erotic: "Sex shop",
  union: "Sindicato",
  wine: "Adega",
  events_venue: "Espaço de eventos",
  dancing_school: "Escola de dança",
  coworking: "Coworking",
  coworking_space: "Coworking",
  car_pooling: "Transporte",
  caterer: "Buffet",
  graphic_design: "Design gráfico",
  nursing_home: "Casa de repouso",
  sewing: "Aviamentos",
  pottery: "Cerâmica",
  newsagent: "Banca de revistas",
  love_hotel: "Motel",
  lighting: "Iluminação",
  water_sports: "Esportes aquáticos",
  taxi: "Táxi",
  financial_advisor: "Consultoria financeira",
};

/// Siglas que o plano B deixaria em minúscula ("serviços em ti").
const SIGLAS: Record<string, string> = { ti: "TI", rh: "RH", seo: "SEO" };

/// O segmento como ele deve aparecer na tela.
///
/// O que não está no dicionário volta legível mesmo assim: um
/// `pet_grooming` desconhecido viraria "Pet grooming" em vez de sumir.
/// Some só o que chegou vazio, porque aí não há segmento a mostrar.
export function segmentoEmPortugues(bruto: string | null | undefined): string {
  if (!bruto) return "";
  // "clothes;second_hand" é etiqueta com dois valores; vale o primeiro.
  // "lavação_de_carro,_serviços_de_pintura,_serviços_gerais" é texto
  // livre com lista; vale o primeiro item.
  const primeiro = bruto.split(";")[0].split(",")[0].trim();
  if (!primeiro) return "";
  const chave = primeiro.toLowerCase();
  const conhecido = EM_PORTUGUES[chave] ?? FALTAVAM[chave];
  if (conhecido) return conhecido;

  const legivel = primeiro
    .replace(/_/g, " ")
    .trim()
    .split(/\s+/)
    .map((p) => SIGLAS[p.toLowerCase()] ?? p)
    .join(" ");
  return legivel.charAt(0).toUpperCase() + legivel.slice(1);
}

/// ══════════════════════════════════════════════════════════════
///  O RAMO QUE VAI PARA O LEAD
/// ══════════════════════════════════════════════════════════════
///
///  "Humana Odontologia" chega com a categoria "yes" (a etiqueta do mapa
///  sem o tipo), e o ramo virava "Comércio": a IA escreveria que estava
///  pesquisando comércio. Na tela isso é só feio; na mensagem, é um
///  estranho vendo que o programa não sabe o que ele faz.
///
///  Quando a categoria é genérica, o ramo sai do nome. Se o nome também
///  não disser, o ramo fica vazio: melhor a mensagem não citar o ramo do
///  que citar o errado.
const GENERICAS = new Set(["", "yes", "company", "general", "shop", "office", "commercial"]);

const RAMO_PELO_NOME: [RegExp, string][] = [
  [/odonto|dentist|dental|sorriso/, "Odontologia"],
  [/advoga|advocacia|juridic/, "Advocacia"],
  [/contab/, "Contabilidade"],
  [/imobiliari|imoveis/, "Imobiliária"],
  [/veterinari|\bpet\b|petshop/, "Veterinária e pet"],
  [/estetica/, "Estética e beleza"],
  [/barbearia/, "Barbearia"],
  [/cabele|salao/, "Cabeleireiro"],
  [/psicolog/, "Psicologia"],
  [/fisioterap/, "Fisioterapia"],
  [/nutricion/, "Nutrição"],
  [/clinica/, "Clínica"],
  [/arquitet/, "Arquitetura"],
  [/engenharia/, "Engenharia"],
  [/fotograf/, "Fotografia"],
  [/academia|crossfit|fitness/, "Academia"],
  [/pizzaria/, "Pizzaria"],
  [/restaurante|churrascaria|hamburgueria|lanchonete/, "Restaurante"],
  [/padaria|confeitaria/, "Padaria e confeitaria"],
  [/oficina|mecanica|auto ?center/, "Oficina mecânica"],
];

export function ramoDoNegocio(negocio: {
  nome: string;
  categoria: string | null;
}): string {
  const bruto = (negocio.categoria ?? "").trim().toLowerCase();
  if (!GENERICAS.has(bruto)) return segmentoEmPortugues(negocio.categoria);

  const nome = negocio.nome
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return RAMO_PELO_NOME.find(([padrao]) => padrao.test(nome))?.[1] ?? "";
}
