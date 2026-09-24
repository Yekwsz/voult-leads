import { ETIQUETAS_QUE_PAGAM } from "./classificar";
import { classificarEnderecoSite } from "./endereco-site";
import { segmentoDoLead } from "./nichos";
import { nomeDeRede } from "./redes";
import { ramoDoNegocio } from "./segmentos";
import { telefoneConfirmado } from "./tipos";
import type { Negocio } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  QUEM É LEAD PARA A VOULT, E QUEM SÓ APARECEU NA BUSCA
/// ══════════════════════════════════════════════════════════════
///
///  O padrão que ele definiu em 20/09/2026 diz: negócio independente, uma
///  unidade, dono acessível, presença digital fraca. Descartar franquia,
///  rede, grupo grande, concessionária, associação. Aparecer na busca com
///  telefone e endereço NÃO faz de alguém um lead.
///
///  Olhando os 378 negócios que já estavam no banco dele em 21/09/2026, e
///  os 60 sorteados entre os que ele contatou, o que tinha passado foi:
///
///    rede e marca      Droga Raia (duas vezes), Lego, Bodytech, Farmácias
///                      São João
///    instituição       Associação Atlética Banco do Brasil (duas vezes),
///                      DFSUL Concessionária FIAT, Rede Zincão Tintas,
///                      Super Forlin Filial
///    pessoa, sem ramo  Gabriel Lagoas, Juliano J. Vignolo, Térence Veras
///
///  Isto acontecia porque o filtro de rede olhava só a etiqueta `brand` do
///  mapa e uma lista de marcas, e porque NADA olhava se o nome era o de
///  uma pessoa. Boa parte entrou por buscas feitas antes dos filtros novos
///  e ficou gravada.
///
///  ═══ DESCARTAR E REBAIXAR SÃO COISAS DIFERENTES ═══
///
///  Rede, associação e concessionária saem. Pessoa física provável e ramo
///  de ticket baixo NÃO saem, descem na lista. A diferença é o custo do
///  erro: descartar uma rede por engano perde um lead que quase nunca
///  comprava. Descartar uma pessoa por engano perde, por exemplo, "Cláudia
///  Teixeira Unhas" ou "Marcelo Stefanini Acupuntura", que são
///  profissionais autônomos com nome próprio e o melhor tipo de lead.

export type Veredicto = {
  /// Motivo, em português, quando o negócio não serve. Nulo quando serve.
  descartar: string | null;
  /// O que rebaixa o lead sem tirá-lo da lista. Aparece como sinal na tela.
  rebaixar: string[];
  /// Soma nos pontos: negativo desce, positivo sobe.
  ajuste: number;
};

function palavras(nome: string): string[] {
  return nome
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/// Palavras que dizem que o nome é de uma instituição, de uma rede ou de
/// uma unidade de rede. Comparadas como palavra inteira, nunca por pedaço:
/// "clube" não pega "clubinho", e "rede" não pega "predestinada".
const INSTITUCIONAL = new Set([
  "rede",
  "associacao",
  "sindicato",
  "prefeitura",
  "camara",
  "igreja",
  "paroquia",
  "universidade",
  "faculdade",
  "clube",
  "cooperativa",
  "fundacao",
  "concessionaria",
  "franquia",
  "franqueada",
  "matriz",
  "filial",
  // Vistos no banco em 23/09/2026: "FAASC - Federação das Associações...",
  // "Ordem dos Advogados do Brasil/PR", "Centro de Atenção à Saúde 3"
  // (setor da UFPR). Nenhum compra site de um estúdio pequeno.
  "federacao",
  "confederacao",
  "conselho",
  "secretaria",
  "ministerio",
  "tribunal",
  "autarquia",
  "oab",
  "ubs",
  "caps",
  "sesc",
  "senac",
  "senai",
  "sebrae",
  "detran",
]);

/// Instituição que só se reconhece pela expressão inteira: "centro" e
/// "escola" sozinhos são nome de negócio ("Centro Automotivo", "Escola de
/// Surf"), e só deixam de ser junto das palavras seguintes.
const EXPRESSOES_INSTITUCIONAIS =
  /\b(ordem dos advogados|centro de atencao|unidade basica|unidade de saude|posto de saude|pronto atendimento municipal|escola (estadual|municipal)|hospital (municipal|estadual|universitario|de clinicas)|camara de vereadores)\b/;

/// "Grupo" é ambíguo. "Grupo Odontológico Moinhos de Vento" é uma rede de
/// clínicas, e "Labbo Grupo Digital" é uma agência pequena que usa a
/// palavra como marca. A palavra só descarta quando NÃO vem junto de um
/// destes ramos, que é onde ela costuma ser nome fantasia.
const RAMOS_ONDE_GRUPO_E_MARCA = new Set([
  "digital",
  "tech",
  "marketing",
  "design",
  "criativo",
  "criativa",
  "studio",
  "estudio",
  "agencia",
  "comunicacao",
  "software",
  "sistemas",
  "producoes",
]);

/// Palavras que dizem que o nome descreve um NEGÓCIO ou um SERVIÇO, e não
/// só uma pessoa. Se alguma aparece, o nome não é tratado como pessoa.
const RAMO = new Set([
  "odonto", "odontologia", "clinica", "studio", "estudio", "advocacia",
  "advogado", "advogada", "advogados", "contabilidade", "contador",
  "arquitetura", "arquiteto", "engenharia", "construtora", "imobiliaria",
  "salao", "barbearia", "academia", "fitness", "pet", "veterinaria",
  "restaurante", "bar", "cafe", "doceria", "padaria", "loja", "store",
  "shop", "tech", "digital", "sistemas", "consultoria", "fotografia",
  "estetica", "beauty", "hair", "fisioterapia", "psicologia", "psicologa",
  "psicologo", "nutricao", "nutricionista", "mecanica", "auto", "moda",
  "boutique", "floricultura", "lavanderia", "mercado", "banca", "brecho",
  "pizzaria", "pizza", "sorvetes", "doces", "tortas", "food", "beer",
  "pub", "ltda", "me", "eireli", "massoterapia", "massagem", "cuidadora",
  "cuidador", "designer", "estamparia", "materiais", "construcao", "tintas",
  "grafica", "oficina", "centro", "espaco", "instituto", "laboratorio",
  "iluminacao", "vinhos", "wine", "antiguidades", "bazar", "market",
  "club", "dojo", "escola", "curso", "coworking", "software", "unhas",
  "manicure", "acupuntura", "depilacao", "sobrancelha", "tatuagem",
  "producoes", "producao", "eventos", "musica", "aulas", "personal",
  "coach", "terapia", "terapeuta", "decoracao", "reformas", "pintura",
  "eletrica", "encanador", "marcenaria", "serralheria", "buffet",
  "cerimonial", "turismo", "viagens", "seguros", "corretora", "corretor",
  "assessoria", "treinamento", "pilates", "yoga", "crossfit",
]);

/// Títulos que acompanham profissional autônomo. "Dr. Fulano" é um
/// consultório, que é lead bom, e não uma pessoa qualquer.
const TITULOS = new Set(["dr", "dra", "adv", "eng", "arq", "prof", "profa"]);

/// Primeiros nomes brasileiros comuns. Não é para identificar toda pessoa
/// do país: é para reconhecer o padrão "Nome Sobrenome" sem ramo nenhum, que
/// é o que quase nunca é um negócio com dono acessível para venda de site.
const PRIMEIROS_NOMES = new Set(
  (
    "joao jose maria ana antonio francisco carlos paulo pedro lucas luiz luis " +
    "marcos gabriel rafael daniel marcelo bruno eduardo felipe filipe rodrigo " +
    "fernando fabio leandro gustavo andre thiago tiago juliano julio julia " +
    "juliana mariana fernanda patricia camila amanda bruna aline jessica " +
    "leticia larissa beatriz carolina vanessa renata sandra simone cristina " +
    "claudia adriana luciana roberto ricardo alexandre sergio marcio mauricio " +
    "vinicius diego guilherme henrique leonardo matheus mateus vitor victor " +
    "arthur artur miguel davi igor ivan jorge junior mario mel nelson otavio " +
    "ronaldo samuel wagner william yuri derickson terence thais rosane " +
    "rosangela elisa eliane elaine debora denise edson emerson flavio " +
    "gilberto giovana giovanna helena ingrid joana karina katia kelly laura " +
    "livia lorena luana lucia marcia marta michele monica natalia paula " +
    "priscila rafaela raquel regina rita roberta rosana sabrina sara silvia " +
    "sonia tatiane tereza valeria viviane"
  ).split(" "),
);

/// O nome parece o de uma pessoa, sem nenhuma palavra de ramo?
export function pareceNomeDePessoa(nome: string): boolean {
  const p = palavras(nome);
  if (p.length === 0 || p.length > 4) return false;
  if (!PRIMEIROS_NOMES.has(p[0])) return false;
  if (p.some((w) => RAMO.has(w) || TITULOS.has(w))) return false;
  // Número no nome ("Studio 11", "Loja 2") é marca, não pessoa.
  if (/\d/.test(nome)) return false;
  return true;
}

/// Ramos de ticket baixo: comércio de giro rápido, que vende por vitrine e
/// não por site. Decisão dele em 11/09/2026 ("lugares que vão botar dinheiro
/// no meu bolso"). O restaurante fica de fora de propósito: ele pediu
/// restaurante de forma explícita, então rebaixar seria contrariar a busca.
const TICKET_BAIXO = new Set([
  "pub", "bar", "fast_food", "cafe", "coffee", "ice_cream", "convenience",
  "newsagent", "second_hand", "antiques", "kiosk", "tobacco", "butcher",
  "greengrocer", "bakery", "pastry", "confectionery", "charity",
]);

/// Categorias que não dizem o que o negócio faz. Sem ramo, a mensagem sai
/// genérica, que é justamente o que ele quer evitar.
const CATEGORIA_FRACA = new Set(["", "yes", "general", "company", "car_pooling"]);

/// Os ramos que costumam ter verba, na forma em que a categoria chega
/// gravada no banco: só o valor da etiqueta, sem a chave.
const RAMOS_QUE_PAGAM = new Set(
  [...ETIQUETAS_QUE_PAGAM].map((e) => e.split("=")[1]).filter(Boolean),
);

export function avaliarIcp(negocio: Negocio): Veredicto {
  const rebaixar: string[] = [];
  let ajuste = 0;
  const p = palavras(negocio.nome);

  // ═══ O QUE SAI ═══
  if (nomeDeRede(negocio.nome)) {
    return { descartar: "rede ou marca conhecida", rebaixar, ajuste };
  }
  if (p.some((w) => INSTITUCIONAL.has(w))) {
    return {
      descartar: "instituição, rede ou unidade de rede",
      rebaixar,
      ajuste,
    };
  }
  if (EXPRESSOES_INSTITUCIONAIS.test(p.join(" "))) {
    return { descartar: "instituição pública ou entidade", rebaixar, ajuste };
  }
  if (p.includes("grupo") && !p.some((w) => RAMOS_ONDE_GRUPO_E_MARCA.has(w))) {
    return { descartar: "grupo grande", rebaixar, ajuste };
  }

  // O endereço do site denuncia o que o nome esconde: ".gov.br", ".edu.br",
  // ".org.br", universidade federal, ou a página da unidade dentro do site
  // da rede ("crossfit.com/gym/..."). Ver `endereco-site.ts`.
  const endereco = classificarEnderecoSite(negocio.site);
  if (endereco?.tipo === "institucional") {
    return {
      descartar: "instituição (endereço do site é de órgão ou entidade)",
      rebaixar,
      ajuste,
    };
  }
  if (endereco?.tipo === "franquia") {
    return {
      descartar: "unidade de rede (o site é uma página dentro do site da rede)",
      rebaixar,
      ajuste,
    };
  }

  // ═══ O QUE DESCE ═══
  const categoria = (negocio.categoria ?? "").toLowerCase();

  if (pareceNomeDePessoa(negocio.nome)) {
    rebaixar.push("nome de pessoa, sem ramo");
    ajuste -= 30;
  }
  if (TICKET_BAIXO.has(categoria)) {
    rebaixar.push("ramo de ticket baixo");
    ajuste -= 15;
  }
  // "Humana Odontologia" chega com a categoria "yes", mas o nome diz o
  // ramo. Só rebaixa quando nem o nome diz (ver `ramoDoNegocio`).
  if (CATEGORIA_FRACA.has(categoria) && !ramoDoNegocio(negocio)) {
    rebaixar.push("ramo não identificado");
    ajuste -= 5;
  }

  // ═══ O QUE SOBE ═══
  // A categoria chega de dois jeitos: o valor da etiqueta do mapa
  // ("dentist") ou o texto que ele digitou na busca ("consultório
  // odontológico"), gravado assim quando a fonte é textual. O catálogo
  // resolve o segundo para o primeiro, senão "Mais Sorrir Odontologia"
  // ficava sem o bônus só por ter sido achada pela frase.
  const doCatalogo = segmentoDoLead(negocio.categoria);
  const ramoPaga =
    RAMOS_QUE_PAGAM.has(categoria) ||
    Boolean(
      doCatalogo?.etiquetas.some((e) => RAMOS_QUE_PAGAM.has(e.split("=")[1])),
    );
  if (ramoPaga) {
    ajuste += 15;
  }
  // O número que a própria empresa publicou vale mais que o cadastrado por
  // terceiro. 77% dos telefones do banco dele eram só do mapa.
  if (telefoneConfirmado(negocio.telefoneOrigem)) {
    ajuste += 15;
  } else if (negocio.telefoneOrigem === "site") {
    ajuste += 8;
  }

  return { descartar: null, rebaixar, ajuste };
}
