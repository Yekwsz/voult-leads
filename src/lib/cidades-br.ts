/// ══════════════════════════════════════════════════════════════
///  ONDE TEM GENTE, POR ESTADO
/// ══════════════════════════════════════════════════════════════
///
///  Quando a cidade pedida acaba, a busca precisa saber para onde ir. Até
///  agora ela perguntava ao mapa quais municípios encostam na fronteira, e
///  o resultado medido em 2026-09-01, partindo de Recife, foi: Ipojuca,
///  Sirinhaém, Nazaré da Mata, Limoeiro, Escada. Todas devolveram ZERO.
///
///  O problema é que "vizinho" não quer dizer "tem comércio mapeado".
///  Sirinhaém tem vinte mil habitantes; Jaboatão dos Guararapes, colada em
///  Recife, tem setecentos mil, e não apareceu na lista porque a ordem era
///  geográfica, não por tamanho.
///
///  Esta tabela resolve isso. São as maiores cidades de cada estado, em
///  ordem de tamanho, que é onde estão as empresas com telefone e
///  Instagram cadastrados. Não é a lista completa de municípios do Brasil,
///  e não precisa ser: é a fila de para onde ir primeiro.
///
///  ═══ POR QUE NO CÓDIGO, E NÃO NUMA API ═══
///
///  Isto não muda: o ranking das maiores cidades de um estado é o mesmo
///  daqui a cinco anos. Buscar isso em serviço externo seria mais uma
///  chamada para falhar, mais uma cota para estourar e mais um ponto que
///  quebra quando a rede cai. Cada nome aqui é conferido contra o
///  Nominatim antes de virar busca, então nome errado não vira lead
///  errado: vira cidade pulada.
export const CIDADES_POR_UF: Record<string, string[]> = {
  AC: ["Rio Branco", "Cruzeiro do Sul", "Sena Madureira", "Tarauacá"],
  AL: [
    "Maceió",
    "Arapiraca",
    "Rio Largo",
    "Palmeira dos Índios",
    "União dos Palmares",
  ],
  AM: ["Manaus", "Parintins", "Itacoatiara", "Manacapuru", "Coari"],
  AP: ["Macapá", "Santana", "Laranjal do Jari", "Oiapoque"],
  BA: [
    "Salvador",
    "Feira de Santana",
    "Vitória da Conquista",
    "Camaçari",
    "Itabuna",
    "Juazeiro",
    "Lauro de Freitas",
    "Ilhéus",
    "Jequié",
    "Barreiras",
  ],
  CE: [
    "Fortaleza",
    "Caucaia",
    "Juazeiro do Norte",
    "Maracanaú",
    "Sobral",
    "Crato",
    "Itapipoca",
    "Maranguape",
  ],
  DF: ["Brasília", "Ceilândia", "Taguatinga", "Gama", "Sobradinho"],
  ES: [
    "Serra",
    "Vila Velha",
    "Cariacica",
    "Vitória",
    "Cachoeiro de Itapemirim",
    "Linhares",
    "São Mateus",
    "Guarapari",
  ],
  GO: [
    "Goiânia",
    "Aparecida de Goiânia",
    "Anápolis",
    "Rio Verde",
    "Luziânia",
    "Águas Lindas de Goiás",
    "Valparaíso de Goiás",
    "Itumbiara",
  ],
  MA: [
    "São Luís",
    "Imperatriz",
    "São José de Ribamar",
    "Timon",
    "Caxias",
    "Codó",
    "Paço do Lumiar",
    "Açailândia",
  ],
  MG: [
    "Belo Horizonte",
    "Uberlândia",
    "Contagem",
    "Juiz de Fora",
    "Betim",
    "Montes Claros",
    "Ribeirão das Neves",
    "Uberaba",
    "Governador Valadares",
    "Ipatinga",
    "Sete Lagoas",
    "Divinópolis",
    "Poços de Caldas",
  ],
  MS: ["Campo Grande", "Dourados", "Três Lagoas", "Corumbá", "Ponta Porã"],
  MT: [
    "Cuiabá",
    "Várzea Grande",
    "Rondonópolis",
    "Sinop",
    "Tangará da Serra",
    "Cáceres",
  ],
  PA: [
    "Belém",
    "Ananindeua",
    "Santarém",
    "Marabá",
    "Parauapebas",
    "Castanhal",
    "Abaetetuba",
    "Cametá",
  ],
  PB: [
    "João Pessoa",
    "Campina Grande",
    "Santa Rita",
    "Patos",
    "Bayeux",
    "Sousa",
  ],
  PE: [
    "Recife",
    "Jaboatão dos Guararapes",
    "Olinda",
    "Caruaru",
    "Petrolina",
    "Paulista",
    "Cabo de Santo Agostinho",
    "Camaragibe",
    "Garanhuns",
    "Vitória de Santo Antão",
  ],
  PI: ["Teresina", "Parnaíba", "Picos", "Piripiri", "Floriano"],
  PR: [
    "Curitiba",
    "Londrina",
    "Maringá",
    "Ponta Grossa",
    "Cascavel",
    "São José dos Pinhais",
    "Foz do Iguaçu",
    "Colombo",
    "Guarapuava",
    "Paranaguá",
    "Toledo",
  ],
  RJ: [
    "Rio de Janeiro",
    "São Gonçalo",
    "Duque de Caxias",
    "Nova Iguaçu",
    "Niterói",
    "Belford Roxo",
    "Campos dos Goytacazes",
    "São João de Meriti",
    "Petrópolis",
    "Volta Redonda",
    "Macaé",
    "Cabo Frio",
  ],
  RN: ["Natal", "Mossoró", "Parnamirim", "São Gonçalo do Amarante", "Macaíba"],
  RO: ["Porto Velho", "Ji-Paraná", "Ariquemes", "Vilhena", "Cacoal"],
  RR: ["Boa Vista", "Rorainópolis", "Caracaraí"],
  RS: [
    "Porto Alegre",
    "Caxias do Sul",
    "Canoas",
    "Pelotas",
    "Santa Maria",
    "Gravataí",
    "Viamão",
    "Novo Hamburgo",
    "São Leopoldo",
    "Rio Grande",
    "Alvorada",
    "Passo Fundo",
    "Sapucaia do Sul",
    "Uruguaiana",
    "Santa Cruz do Sul",
    "Cachoeirinha",
    "Bagé",
    "Bento Gonçalves",
    "Erechim",
    "Guaíba",
  ],
  SC: [
    "Joinville",
    "Florianópolis",
    "Blumenau",
    "São José",
    "Criciúma",
    "Chapecó",
    "Itajaí",
    "Jaraguá do Sul",
    "Lages",
    "Palhoça",
    "Balneário Camboriú",
    "Brusque",
  ],
  SE: [
    "Aracaju",
    "Nossa Senhora do Socorro",
    "Lagarto",
    "Itabaiana",
    "São Cristóvão",
  ],
  SP: [
    "São Paulo",
    "Guarulhos",
    "Campinas",
    "São Bernardo do Campo",
    "Santo André",
    "Osasco",
    "São José dos Campos",
    "Ribeirão Preto",
    "Sorocaba",
    "Santos",
    "Mauá",
    "São José do Rio Preto",
    "Mogi das Cruzes",
    "Diadema",
    "Jundiaí",
    "Piracicaba",
    "Carapicuíba",
    "Bauru",
    "Franca",
    "Limeira",
  ],
  TO: [
    "Palmas",
    "Araguaína",
    "Gurupi",
    "Porto Nacional",
    "Paraíso do Tocantins",
  ],
};

/// A fila de cidades para esta busca, começando pela que ele pediu.
///
/// A cidade pedida vem sempre na frente, mesmo que seja pequena: foi o que
/// ele escolheu, e o resultado dela é o que ele espera ver primeiro.
/// Depois vêm as maiores do estado, na ordem de tamanho, que é a ordem de
/// quantas empresas cada uma tem mapeada.
export function filaDoEstado(cidadePedida: string, uf: string): string[] {
  const limpar = (t: string) =>
    t
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const pedida = limpar(cidadePedida);
  const grandes = (CIDADES_POR_UF[uf] ?? []).filter(
    (c) => limpar(c) !== pedida,
  );

  return [cidadePedida, ...grandes];
}
