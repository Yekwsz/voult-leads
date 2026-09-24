/// ══════════════════════════════════════════════════════════════
///  REDE GRANDE NÃO COMPRA SITE DE FREELANCER
/// ══════════════════════════════════════════════════════════════
///
///  Isto já era filtrado por etiqueta em `classificar.ts`: quem carrega
///  `brand`, `brand:wikidata` ou `franchise=yes` sai. A etiqueta é o
///  sinal mais confiável que existe, e continua valendo.
///
///  O problema é a cobertura. No OpenStreetMap brasileiro a etiqueta
///  `brand` é preenchida por quem mapeia com cuidado, e a maior parte
///  das unidades de franquia foi cadastrada por alguém que só escreveu
///  o nome e foi embora. Uma OdontoCompany cadastrada como
///  `amenity=dentist` com `name="OdontoCompany Canoas"` e mais nada
///  passa direto pelo filtro de etiqueta.
///
///  Então aqui entram as outras duas provas, nesta ordem de confiança:
///
///    1. o NOME carrega uma marca de rede conhecida
///    2. o mesmo nome aparece VÁRIAS VEZES na mesma busca
///
///  ═══ POR QUE A REPETIÇÃO É A PROVA MAIS FORTE DAS DUAS ═══
///
///  A lista de marcas envelhece: rede nova abre, rede velha fecha, e
///  nenhuma lista escrita à mão acompanha. A repetição não envelhece.
///  Três "Espaço Laser" na mesma cidade é rede hoje, e vai continuar
///  sendo rede com qualquer marca que ainda nem existe.
///
///  E ela pega o caso que mais custa: a rede REGIONAL, que é grande o
///  suficiente para ter marketing próprio e pequena o suficiente para
///  não estar em lista nenhuma.
///
///  ═══ O QUE ISSO CUSTA ═══
///
///  Duas unidades de um negócio familiar que abriu uma filial vão cair
///  junto. É troca consciente e o número explica: quem tem duas lojas
///  raramente decide site pelo WhatsApp, e cada rede na lista custa o
///  tempo dele lendo, mandando mensagem e não sendo respondido. O teto
///  está em TRÊS, e não em duas, justamente para deixar o negócio de
///  duas portas passar.

/// ══════════════════════════════════════════════════════════════
///  AS MARCAS
/// ══════════════════════════════════════════════════════════════
///
///  Comparadas contra o nome sem acento, sem espaço e sem pontuação,
///  por `includes`. Por isso todas têm 6 caracteres ou mais já
///  normalizadas: abaixo disso o pedaço casa dentro de palavra comum e
///  derruba lead legítimo.
///
///  As montadoras entram porque concessionária oficial é rede por
///  definição, e ele pediu concessionária fora. Revenda multimarcas
///  independente não tem marca no nome e continua entrando, que é o
///  certo: aquela é dono acessível.
const MARCAS = [
  // ── Odontologia, onde a franquia mais avançou no Brasil ──
  "odontocompany",
  "sorridents",
  "orthodontic",
  "ortodontic",
  "oralunic",
  "odontoexcellence",
  "imperialodonto",
  "uniodonto",

  // ── Saúde e laboratório ──
  "fleury",
  "hermespardini",
  "weinmann",
  "drconsulta",
  "cartaodetodos",
  "amorsaude",

  // ── Farmácia ──
  "drogaraia",
  "drogasil",
  "raiadrogasil",
  "drogariasaopaulo",
  "paguemenos",
  "panvel",
  "farmaciassaojoao",
  "saojoaofarmacias",
  "drogariavenancio",
  "ultrafarma",

  // ── Academia ──
  "smartfit",
  "bluefit",
  "selfit",
  "panobianco",
  "bodytech",
  "justfit",

  // ── Estética e beleza ──
  "espacolaser",
  "onodera",
  "jacquesjanine",
  "wernercoiffeur",
  "depilfarma",

  // ── Ótica ──
  "chillibeans",
  "oticascarol",
  "oticasdiniz",
  "oticaswanny",
  "sunglasshut",

  // ── Educação e idiomas ──
  "wizardidiomas",
  "culturainglesa",
  "yazigi",
  "fiskidiomas",
  "microlins",
  "kumon",
  "supergeeks",
  "senac",
  "senai",
  "sesi",
  "sebrae",

  // ── Imobiliária ──
  "remax",
  "lopesimoveis",
  "century21",
  "auxiliadorapredial",

  // ── Alimentação ──
  "mcdonalds",
  "burgerking",
  "habibs",
  "giraffas",
  "spoleto",
  "chinainbox",
  "outback",
  "starbucks",
  "cacaushow",
  "kopenhagen",
  "boticario",
  "casadopaodequeijo",
  "vivendadocamarao",
  "madero",
  "dominos",
  "pizzahut",

  // ── Varejo ──
  "magazineluiza",
  "casasbahia",
  "pontofrio",
  "americanas",
  "riachuelo",
  "renner",
  "marisalojas",
  "pernambucanas",
  "havaianas",
  "centauro",
  "decathlon",
  "leroymerlin",
  "telhanorte",
  "tumelero",
  "queroquero",
  "carrefour",
  "atacadao",
  "assaiatacadista",
  "zaffari",
  "bourbonsupermercados",
  "nacionalsupermercados",
  "tendaatacado",

  // ── Montadoras, porque concessionária oficial é rede ──
  "chevrolet",
  "volkswagen",
  "fiatautomoveis",
  "toyota",
  "hyundai",
  "renault",
  "nissan",
  "hondaautomoveis",
  "mitsubishi",
  "peugeot",
  "citroen",
  "mercedesbenz",
  "volvocar",

  // ── Serviços e combustível ──
  "localiza",
  "movida",
  "unidas",
  "ipiranga",
  "petrobras",
  "shellbrasil",
  "correios",
  "cvcviagens",
  "cvcturismo",
];

/// Marcas curtas demais para `includes`, comparadas como palavra
/// inteira. "CNA" dentro de "Canção" não pode derrubar ninguém.
const MARCAS_CURTAS = new Set([
  "cna",
  "ccaa",
  "fisk",
  "objetivo",
  "anglo",
  "poliedro",
  "gm",
  "vw",
  "bmw",
  "audi",
  "kia",
  "jac",
  "byd",
  "caoa",
  "jeep",
  "ford",
  "iveco",
  "scania",
  "havan",
  "subway",
  "bobs",
  "oxxo",
  // Estava passando: "Lego" foi contatado pela lista dele. Quatro letras é
  // curto demais para `includes` (pegaria pedaço de outro nome), então
  // entra aqui, como palavra inteira.
  "lego",
]);

/// Sem acento, minúsculo, e sem nada que não seja letra ou número.
/// "Odonto Company - Canoas" e "OdontoCompany Canoas" viram a mesma
/// coisa, que é o ponto: a mesma rede é escrita de dez jeitos.
export function normalizarNome(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function palavrasDoNome(nome: string): string[] {
  return nome
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/// ══════════════════════════════════════════════════════════════
///  MARCA DE CARRO NÃO É SEMPRE CONCESSIONÁRIA
/// ══════════════════════════════════════════════════════════════
///
///  "GM Wash Estética Automotiva", em Florianópolis, saía como "rede ou
///  marca conhecida": GM ali são as iniciais do dono de um lava-jato. O
///  mesmo pegaria "BMW Mecânica Especializada" e "Oficina VW", que são
///  oficinas independentes, de dono, e bons leads. Montadora no nome só é
///  concessionária (rede) quando o nome não diz serviço independente.
const MARCAS_DE_CARRO = new Set([
  "chevrolet", "volkswagen", "fiatautomoveis", "toyota", "hyundai",
  "renault", "nissan", "hondaautomoveis", "mitsubishi", "peugeot",
  "citroen", "mercedesbenz", "volvocar",
  "gm", "vw", "bmw", "audi", "kia", "jac", "byd", "caoa", "jeep", "ford",
  "iveco", "scania",
]);

const SERVICO_INDEPENDENTE =
  /\b(wash|lava|lavagem|lavacao|estetica|polimento|detail|detailing|funilaria|pintura|oficina|mecanica|autocenter|auto center|centro automotivo|pecas|eletrica|insulfilm|vidros?|pneus?|borracharia|guincho|reboque|especializad[ao]s?)\b/;

/// O nome carrega marca de rede conhecida.
export function nomeDeRede(nome: string | null | undefined): boolean {
  if (!nome) return false;

  const palavras = palavrasDoNome(nome);
  const independente = SERVICO_INDEPENDENTE.test(palavras.join(" "));
  const conta = (marca: string) =>
    !(independente && MARCAS_DE_CARRO.has(marca));

  const colado = normalizarNome(nome);
  if (MARCAS.some((m) => colado.includes(m) && conta(m))) return true;

  return palavras.some((p) => MARCAS_CURTAS.has(p) && conta(p));
}

/// ══════════════════════════════════════════════════════════════
///  A UNIDADE ESTÁ NO NOME, E É ELA QUE ESCONDE A REDE
/// ══════════════════════════════════════════════════════════════
///
///  Rede não repete o nome igual. Ela escreve "Espaço Laser Canoas",
///  "Espaço Laser Nilo Peçanha", "Espaço Laser Shopping". Contar o
///  nome inteiro daria três nomes diferentes e rede nenhuma.
///
///  Então a contagem usa as DUAS primeiras palavras, que é onde a marca
///  mora, e joga fora o resto, que é onde mora a unidade. Com uma
///  palavra só daria falso positivo fácil: "Clínica" abre metade dos
///  nomes de saúde do país.
export function chaveDeMarca(nome: string): string {
  const partes = palavrasDoNome(nome)
    // Preposição não identifica ninguém e desloca a janela: em "Casa da
    // Sogra" as duas primeiras seriam "casa" e "da".
    .filter((p) => !["de", "da", "do", "das", "dos", "e"].includes(p));
  return partes.slice(0, 2).join("");
}

/// Da terceira unidade em diante é operação com padrão, com marketing
/// próprio e com decisão longe do balcão. Duas ainda é negócio de dono,
/// que é exatamente o ICP.
const UNIDADES_PARA_SER_REDE = 3;

/// Recebe os nomes da busca inteira e devolve as chaves de marca que se
/// repetem a partir do teto. Quem chama decide o que fazer com elas.
export function nomesQueSeRepetem(
  nomes: (string | null | undefined)[],
): Set<string> {
  const contagem = new Map<string, number>();

  for (const nome of nomes) {
    if (!nome) continue;
    const chave = chaveDeMarca(nome);
    // Chave curta é frágil demais para contar: duas lojas chamadas
    // "Bella" podem não ter relação nenhuma uma com a outra.
    if (chave.length < 5) continue;
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
  }

  const repetidos = new Set<string>();
  for (const [chave, vezes] of contagem) {
    if (vezes >= UNIDADES_PARA_SER_REDE) repetidos.add(chave);
  }
  return repetidos;
}
