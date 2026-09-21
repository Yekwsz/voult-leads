import { emailDe } from "./email";
import {
  enderecoDe,
  instagramDe,
  mesmoNome,
  siteDe,
  telefoneDe,
} from "./osm";
import type { Caixa, Local } from "./osm";
import type { Negocio } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  POUCAS CONSULTAS LARGAS, NÃO MUITAS PEQUENAS
/// ══════════════════════════════════════════════════════════════
///
///  A primeira versão deste arquivo fatiava a cidade em retângulos e
///  varria tudo. A ideia parecia certa e a medição enterrou:
///
///    varredura fatiada, Porto Alegre     22 leads em 283s, 3 de 5
///                                        consultas recusadas
///    UMA consulta filtrada, mesma cidade 143 leads em 13,6s
///
///  O motivo é o servidor. O Overpass público é mantido por doação e
///  limita quem consulta muito: cada consulta a mais aumenta a chance de
///  429, e a divisão em retângulos multiplica consultas justamente onde
///  há mais coisa para achar. Consulta filtrada por etiqueta é indexada e
///  atravessa a cidade inteira em segundos.
///
///  Então o desenho é o contrário do que parecia: pedir o máximo possível
///  de uma vez, e dividir só quando o servidor recusa.
///
///  ═══ E QUANDO RECUSA, DIVIDE O QUE ═══
///
///  Duas dimensões podem encolher, e a ordem importa:
///
///    1. os filtros   nove etiquetas viram duas consultas de quatro e
///                    cinco. Cada uma continua cobrindo a cidade toda, e
///                    o resultado somado é idêntico
///    2. o mapa       só quando sobrou um filtro só e ele ainda é grande
///                    demais, como `amenity` numa capital, que devolve
///                    504 sozinho
///
///  Dividir filtro primeiro é o que mantém a contagem de consultas baixa:
///  ninguém precisa de dezesseis retângulos para achar barbearia.
/// ══════════════════════════════════════════════════════════════
///  MAIS DE UM SERVIDOR, PORQUE UM SÓ É BLOQUEÁVEL
/// ══════════════════════════════════════════════════════════════
///
///  O Overpass público é mantido por doação e limita por IP. Em
///  2026-09-01, depois de uma tarde de medições, o `overpass-api.de`
///  parou de aceitar conexão desta máquina: nem o endpoint de status
///  respondia, enquanto Nominatim e Geoapify continuavam normais. Ou
///  seja, não era queda do serviço nem da rede, era bloqueio.
///
///  Com um servidor só, isso significa produto parado até o bloqueio
///  passar. E na Vercel é pior: o IP é compartilhado com muita gente, e o
///  bloqueio pode chegar sem ninguém ter exagerado.
///
///  A ordem é a medida: o `.de` é o que tem dados do Brasil e responde
///  rápido, os outros entram quando ele não atende. O `.ch` fica de fora
///  de propósito: responde em meio segundo e devolve zero para o Brasil,
///  que é pior que erro, porque parece resposta.
const SERVIDORES = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

const AGENTE = "voult-leads/1.0 (prospeccao local; contato@voult.net.br)";

/// ══════════════════════════════════════════════════════════════
///  ESPERAR O SUFICIENTE, E NÃO MAIS
/// ══════════════════════════════════════════════════════════════
///
///  Estes cinco segundos vieram de uma medição feita quando o servidor era
///  o `overpass-api.de`, que limita por IP com rigor. Só que a espera
///  ficou paga por toda consulta, inclusive nos servidores que não
///  reclamam, e numa rodada de 25 segundos ela sozinha comia um quinto do
///  tempo útil.
///
///  Um segundo e meio continua sendo respiro, e não rajada. Se o servidor
///  reclamar, a espera depois da recusa é que aumenta, e ela só acontece
///  quando há motivo.
const RESPIRO_MS = 1_500;
const RESPIRO_APOS_RECUSA_MS = 5_000;

/// Freio das duas divisões. Filtro divide até sobrar um; o mapa divide
/// até o retângulo virar um bairro.
const NIVEL_MAXIMO_MAPA = 3;

export type Tarefa = {
  /// Filtros do Overpass já prontos, no formato `["shop"="bakery"]` ou
  /// `["name"~"barbearia",i]`.
  filtros: string[];
  caixa: Caixa;
  nivelMapa: number;
  /// ══════════════════════════════════════════════════════════════
  ///  QUANTO TEMPO ESTA CONSULTA PRECISA PARA EXISTIR
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  Medido em Canoas, 20/09/2026, contra o Overpass:
  ///
  ///    2 filtros de ETIQUETA                    2,6s
  ///    1 filtro  de NOME                       19,0s
  ///    3 filtros de NOME                       19,5s
  ///    4 filtros de NOME                       30,5s
  ///
  ///  A etiqueta é indexada. O `["name"~"...",i]` é varredura de texto
  ///  sobre tudo que existe no retângulo, e custa uma ordem de grandeza
  ///  a mais.
  ///
  ///  O teto de tempo era 12 segundos para as duas, e esse número não
  ///  saiu de medição nenhuma: ele garantia que TODA consulta de nome
  ///  fosse abortada antes de responder. Gastava os 12 segundos e
  ///  voltava vazia, sempre. Com dez nichos são catorze tarefas assim,
  ///  quase três minutos por busca gastos em nada, e era ao mesmo tempo
  ///  a causa da lentidão e a causa dos poucos leads.
  ///
  ///  Agora cada tarefa diz o que é e recebe o tempo que a medição
  ///  mostrou que ela precisa. Sem o campo vale "barata", que é o
  ///  comportamento antigo e o mais conservador.
  custo?: "barata" | "cara";
};

export type Varredura = {
  negocios: Negocio[];
  /// O que ficou para a próxima chamada. É isto que permite continuar de
  /// onde parou: uma busca ampla não cabe nos 60 segundos que a Vercel dá
  /// a uma requisição.
  pendentes: Tarefa[];
  consultas: number;
  recusas: number;
  /// Verdadeiro quando não sobrou tarefa: acabou o que havia para
  /// procurar. É a diferença entre "só tem isto aqui" e "parei no meio".
  esgotou: boolean;
};

/// ══════════════════════════════════════════════════════════════
///  O TETO DE TEMPO PRECISA SER DO CÓDIGO, NÃO DO FETCH
/// ══════════════════════════════════════════════════════════════
///
///  Medido em Porto Alegre, 21/09/2026, com dez nichos: uma rodada com
///  teto de 34 segundos levou 88. Outra, com teto de 25, levou 55. O
///  `AbortSignal.timeout` estava lá nas duas e não cortou nenhuma.
///
///  A razão é que abortar um `fetch` não é garantia de que a promessa
///  resolve na hora: a conexão pode estar presa antes da resposta, o
///  corpo pode continuar chegando, e cada servidor tentado depois soma
///  o próprio tempo. O sinal pede para parar; ele não obriga.
///
///  Numa função da Vercel que morre aos 60 segundos, isso não é um
///  detalhe de desempenho. Passar do prazo significa a requisição ser
///  cortada no meio e a resposta inteira se perder, levando junto os
///  leads que já tinham sido encontrados e o bilhete que permitiria
///  continuar.
///
///  Aqui a corrida é explícita: ou a consulta volta dentro do prazo, ou
///  o relógio vence e ela é dada como recusada. A tarefa volta para a
///  fila e a próxima rodada tenta de novo, que é barato. O `AbortSignal`
///  continua sendo passado para o fetch, porque ele ainda ajuda a
///  liberar a conexão quando funciona.
async function comTetoDuro<T>(
  ms: number,
  trabalho: (sinal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), ms);

  try {
    return await Promise.race([
      trabalho(controle.signal),
      new Promise<never>((_, rejeitar) =>
        setTimeout(() => rejeitar(new Recusado()), ms + 500),
      ),
    ]);
  } finally {
    clearTimeout(relogio);
  }
}

function dividirCaixa(caixa: Caixa): Caixa[] {
  const meioLat = (caixa.sul + caixa.norte) / 2;
  const meioLon = (caixa.oeste + caixa.leste) / 2;
  return [
    { sul: caixa.sul, oeste: caixa.oeste, norte: meioLat, leste: meioLon },
    { sul: caixa.sul, oeste: meioLon, norte: meioLat, leste: caixa.leste },
    { sul: meioLat, oeste: caixa.oeste, norte: caixa.norte, leste: meioLon },
    { sul: meioLat, oeste: meioLon, norte: caixa.norte, leste: caixa.leste },
  ];
}

type Elemento = { type: string; id: number; tags?: Record<string, string> };

/// ══════════════════════════════════════════════════════════════
///  DESCOBRIR QUEM ESTÁ DE PÉ, UMA VEZ, EM PARALELO
/// ══════════════════════════════════════════════════════════════
///
///  A primeira versão tentava os servidores em ordem fixa, um de cada vez.
///  Medido em 2026-09-01, e é o motivo de a busca ter ficado lenta:
///
///    overpass-api.de     10,6s  falhou
///    kumi.systems        40,0s  erro 500
///    private.coffee      26,1s  erro 500
///    maps.mail.ru        11,3s  RESPONDEU
///
///  São 76 segundos de espera antes de chegar ao que funciona, e isso a
///  CADA consulta. Uma rodada de 25 segundos não cabia nem na primeira
///  tentativa: por isso uma consulta levava 33s e voltava vazia.
///
///  A correção tem duas partes. A sondagem pergunta a todos ao mesmo
///  tempo, com uma consulta minúscula, e fica com o primeiro que responder
///  direito: 76 segundos viram 11. E o resultado é lembrado, então as
///  consultas seguintes vão direto ao servidor certo.
let servidorEscolhido: string | null = null;
let escolhidoEm = 0;

/// Dez minutos. Curto o bastante para uma queda ser percebida na busca
/// seguinte, e longo o bastante para uma busca inteira não sondar duas
/// vezes.
const ESCOLHA_VALE_MS = 10 * 60_000;

/// ══════════════════════════════════════════════════════════════
///  A CORRIDA É COM A CONSULTA DE VERDADE
/// ══════════════════════════════════════════════════════════════
///
///  A primeira tentativa de conserto foi sondar os servidores com uma
///  consulta mínima e depois usar o vencedor. Medido: a sondagem levou
///  16,1 segundos, e a consulta real que veio depois levou 8,9. Ou seja, o
///  pedágio para descobrir o servidor custava o dobro do trabalho útil.
///
///  A razão é que servidor lento é lento em tudo: o mail.ru levou 16s até
///  para devolver um único id. Sondar não antecipa nada que a própria
///  consulta não revele.
///
///  Então a primeira consulta da sessão vai para TODOS ao mesmo tempo, e
///  vale a que chegar primeiro. Não há tempo jogado fora, porque a corrida
///  já é o trabalho. Quem ganhou fica anotado, e as consultas seguintes
///  vão direto para ele, sozinhas.
async function correrEntreServidores(
  consulta: string,
  sinal: AbortSignal,
  posicao = 0,
): Promise<Elemento[]> {
  const escolhidoValido =
    servidorEscolhido && Date.now() - escolhidoEm < ESCOLHA_VALE_MS;

  if (escolhidoValido) {
    // ═══════════════════════════════════════════════════════════
    //  O RODÍZIO, QUE É O QUE DESTRAVA O PARALELISMO
    // ═══════════════════════════════════════════════════════════
    //
    //  O servidor escolhido continua sendo o preferido, porque foi ele
    //  que respondeu melhor na sondagem. O que muda é que a segunda
    //  consulta simultânea vai para o seguinte da lista, a terceira para
    //  o próximo, e assim por diante.
    //
    //  Sem isto, seis consultas ao mesmo tempo iam todas para o mesmo
    //  endereço, que aceita duas: quatro esperavam na fila dele enquanto
    //  três servidores inteiros ficavam ociosos.
    //
    //  A ordem começa no escolhido, então uma busca com pouca coisa para
    //  fazer continua usando só ele, como antes.
    const inicio = SERVIDORES.indexOf(servidorEscolhido!);
    const ordem =
      inicio < 0
        ? SERVIDORES
        : [...SERVIDORES.slice(inicio), ...SERVIDORES.slice(0, inicio)];
    const daVez = ordem[posicao % ordem.length];

    try {
      return await tentarServidor(daVez, consulta, sinal);
    } catch (erro) {
      // Ele caiu. Esquece a escolha e cai na corrida, em vez de insistir
      // num servidor morto pelo resto da busca. Só zera a preferência
      // quando quem caiu foi o preferido: um servidor do rodízio estar
      // fora não diz nada sobre ele.
      if (erro instanceof ServidorFora) {
        if (daVez === servidorEscolhido) servidorEscolhido = null;
      } else throw erro;
    }
  }

  const corrida = SERVIDORES.map(async (url) => {
    const elementos = await tentarServidor(url, consulta, sinal);
    return { url, elementos };
  });

  try {
    // `any` devolve o primeiro que der CERTO, e não o primeiro que
    // terminar: servidor que falha rápido não ganha a corrida.
    const vencedor = await Promise.any(corrida);
    servidorEscolhido = vencedor.url;
    escolhidoEm = Date.now();
    return vencedor.elementos;
  } catch {
    // Todos recusaram. Vira recusa comum: a tarefa volta à fila e viaja na
    // continuação, em vez de derrubar a busca.
    servidorEscolhido = null;
    throw new ServidorFora();
  }
}

/// Recusa do Overpass, em qualquer das formas em que ela chega.
class Recusado extends Error {}

/// Servidor que não aceitou nem a conexão. Diferente de `Recusado`: aquele
/// é o servidor dizendo "consulta grande demais", este é o servidor não
/// estando lá para nós.
class ServidorFora extends Error {}

async function tentarServidor(
  url: string,
  consulta: string,
  sinal: AbortSignal,
): Promise<Elemento[]> {
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      method: "POST",
      headers: {
        "User-Agent": AGENTE,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ data: consulta }),
      signal: sinal,
    });
  } catch {
    // Conexão recusada, DNS, bloqueio de IP. Nada disso diz nada sobre o
    // tamanho da consulta, então o próximo servidor recebe a MESMA.
    throw new ServidorFora();
  }

  const texto = await resposta.text();

  // 429 é "você consultou demais", e é do servidor, não da consulta: o
  // próximo servidor pode aceitar a mesma pergunta na hora.
  if (resposta.status === 429 || resposta.status === 503) {
    throw new ServidorFora();
  }

  // Sob carga o Overpass devolve uma página de erro em XML com status 200,
  // e 504 quando a consulta é pesada. Os dois pedem consulta menor.
  if (!resposta.ok || !texto.trimStart().startsWith("{")) throw new Recusado();

  const dados = JSON.parse(texto) as {
    elements?: Elemento[];
    remark?: string;
  };

  // A recusa disfarçada: JSON válido, zero elementos e um `remark`. Sem
  // esta checagem, "estou ocupado" vira "não tem nada nesta cidade".
  if (dados.remark) throw new Recusado();

  return dados.elements ?? [];
}

async function consultar(
  tarefa: Tarefa,
  local: Local,
  sinal: AbortSignal,
  /// Posição desta consulta dentro do lote. Vira o deslocamento no
  /// rodízio de servidores, para que seis consultas simultâneas não
  /// caiam todas no mesmo endereço.
  posicao = 0,
): Promise<Elemento[]> {
  const { sul, oeste, norte, leste } = tarefa.caixa;
  const bbox = `${sul},${oeste},${norte},${leste}`;
  // Os dois filtros encadeados, pelo motivo de sempre: o retângulo é
  // indexado e descarta quase tudo, a área do município faz o corte fino.
  // `area` sozinha faz o servidor testar o polígono contra o planeta.
  const dentro = local.areaId ? `(${bbox})(area.cidade)` : `(${bbox})`;
  const escopo = local.areaId ? `area(id:${local.areaId})->.cidade;` : "";
  const corpo = tarefa.filtros.map((f) => `nwr${f}${dentro};`).join("");
  // 40s e nao 90: o teto da rodada e menor que isso, entao consulta que
  // passa de 40 nunca chegaria a ser usada.
  // O timeout que o próprio Overpass aplica do lado dele. Ficava em 25
  // para todas, o que abortava no servidor a consulta de nome que a
  // medição mostrou levar até 30 segundos: o teto local subiu e este
  // aqui continuaria cortando antes.
  const tetoServidor = tarefa.custo === "cara" ? 45 : 25;
  const consulta = `[out:json][timeout:${tetoServidor}];${escopo}(${corpo});out tags;`;

  return correrEntreServidores(consulta, sinal, posicao);
}

function paraNegocio(e: Elemento, local: Local): Negocio | null {
  const tags = e.tags;
  if (!tags?.name) return null;

  // Município sem fronteira mapeada: a busca usou só o retângulo, que
  // atravessa cidade vizinha. Aí só entra quem declara a cidade certa. É a
  // diferença entre "provavelmente" e "conferido", e foi um lead de outra
  // cidade que criou essa regra.
  if (!local.areaId) {
    const declarada = tags["addr:city"];
    if (!declarada || !mesmoNome(declarada, local.cidade)) return null;
  }

  return {
    placeId: `osm-${e.type}-${e.id}`,
    nome: tags.name,
    endereco: enderecoDe(tags, local),
    cidade: local.cidade,
    uf: local.uf,
    telefone: telefoneDe(tags),
    site: siteDe(tags),
    instagram: instagramDe(tags),
    email: emailDe(tags),
    nota: null,
    totalAvaliacoes: null,
    // ═══════════════════════════════════════════════════════
    //  A CATEGORIA PRECISA COBRIR AS MESMAS CHAVES QUE A BUSCA
    // ═══════════════════════════════════════════════════════
    //
    //  Faltavam `healthcare`, `leisure`, `tourism` e `club`, que são
    //  chaves que o modo aberto CONSULTA. O resultado é que academia,
    //  hotel e clínica voltavam com categoria vazia, e daí saía
    //  "Estava procurando negócios de  em Porto Alegre" na mensagem que
    //  chega num estranho.
    //
    //  A ordem é a mesma de `CHAVES_DE_TIPO`, do mais específico para o
    //  mais genérico: `shop=bakery` diz mais que `office=yes`.
    categoria:
      tags.shop ??
      tags.amenity ??
      tags.craft ??
      tags.healthcare ??
      tags.leisure ??
      tags.tourism ??
      tags.office ??
      tags.club ??
      "",
  };
}

export async function varrer(
  local: Local,
  opcoes: {
    /// As consultas a fazer, em ordem de prioridade. Cada uma cobre a
    /// cidade inteira; a divisão só acontece se o servidor recusar.
    tarefas?: Tarefa[];
    /// Quantos negócios ACEITOS bastam. A busca para ao alcançar.
    meta: number;
    /// Teto de tempo. A rota tem 60 segundos no total, então isto precisa
    /// deixar folga para gravar no banco e responder.
    prazoMs: number;
    /// O filtro de nicho. Recebe as etiquetas CRUAS do mapa, e não o
    /// `Negocio` montado, porque é nelas que está o que decide:
    /// `shop=hairdresser` some na conversão.
    aceitar?: (tags: Record<string, string>) => boolean;
    /// Ids que as chamadas anteriores já trouxeram, para não recontar.
    jaVistos?: Set<string>;
  },
): Promise<Varredura> {
  const inicio = Date.now();
  const aceitar = opcoes.aceitar ?? (() => true);
  const vistos = opcoes.jaVistos ?? new Set<string>();
  // ═══════════════════════════════════════════════════════════
  //  CONSULTA GRANDE JÁ NASCE PARTIDA
  // ═══════════════════════════════════════════════════════════
  //
  //  Medido em 2026-09-01: uma tarefa com 8 filtros na cidade inteira
  //  estourou 45 segundos no único servidor que estava aceitando conexão,
  //  enquanto uma consulta pequena voltava em 9. Esperar a recusa para só
  //  então dividir custa o tempo inteiro da rodada e não traz nada.
  //
  //  Quatro filtros por consulta é o ponto onde ela ainda é uma consulta
  //  só por região e já cabe nos servidores ruins. A divisão por recusa
  //  continua existindo, para quando nem isso bastar.
  const MAX_FILTROS = 4;
  const fila: Tarefa[] = (opcoes.tarefas ?? []).flatMap((t) => {
    if (t.filtros.length <= MAX_FILTROS) return [t];
    const partes: Tarefa[] = [];
    for (let i = 0; i < t.filtros.length; i += MAX_FILTROS) {
      partes.push({ ...t, filtros: t.filtros.slice(i, i + MAX_FILTROS) });
    }
    return partes;
  });

  const negocios: Negocio[] = [];
  let consultas = 0;
  let recusas = 0;
  let primeira = true;

  // ═══════════════════════════════════════════════════════════
  //  DUAS DE CADA VEZ, QUE É O QUE O SERVIDOR PERMITE
  // ═══════════════════════════════════════════════════════════
  //
  //  O Overpass anuncia a cota no endpoint de status, e a resposta desta
  //  máquina hoje foi "2 slots available". Eu estava usando um. Duas
  //  consultas ao mesmo tempo cortam pela metade o tempo de uma rodada sem
  //  passar do que ele permite, e é a diferença entre uma cidade por
  //  rodada e duas.
  //
  //  Não vai além de duas de propósito: a terceira entra na fila do
  //  servidor e não anda mais rápido, só aumenta a chance de 429.
  // ═══════════════════════════════════════════════════════════
  //  DUAS ERA A COTA DE UM SERVIDOR, NÃO A DA BUSCA
  // ═══════════════════════════════════════════════════════════
  //
  //  O "2 slots available" que o Overpass anuncia é por SERVIDOR, e a
  //  lista aqui em cima tem quatro. Só que `correrEntreServidores`
  //  escolhe um e usa ele por dez minutos, então a busca inteira ficava
  //  espremida na cota de um único servidor enquanto os outros três
  //  ficavam parados.
  //
  //  Seis é dois por servidor em três deles, com o quarto de reserva
  //  para quando um cair. Não vai a oito de propósito: a lista inteira
  //  ocupada ao mesmo tempo não deixa para onde correr numa recusa.
  const SIMULTANEAS = 6;

  while (fila.length > 0) {
    if (negocios.length >= opcoes.meta) break;

    const restante = opcoes.prazoMs - (Date.now() - inicio);
    // Sem tempo nem para a consulta mais rápida medida: devolve as tarefas
    // intactas para a próxima chamada pegá-las do começo.
    if (restante < 6_000) break;

    // O respiro vem ANTES da consulta, e não depois, para não gastar o fim
    // do prazo esperando à toa. A primeira dupla não espera.
    if (!primeira) await new Promise((r) => setTimeout(r, RESPIRO_MS));
    primeira = false;

    const lote = fila.splice(0, SIMULTANEAS);
    const resultados = await Promise.allSettled(
      lote.map((t, posicao) =>
        // O tempo que a MEDIÇÃO diz que aquele tipo de consulta precisa,
        // e não um número igual para as duas. Ver o comentário do campo
        // `custo` em `Tarefa`.
        comTetoDuro(
          Math.min(restante, t.custo === "cara" ? 32_000 : 12_000),
          (sinal) =>
            // Cada consulta do lote começa por um servidor diferente. Sem
            // isto as seis iriam todas para o mesmo, que aceita duas.
            consultar(t, local, sinal, posicao),
        ),
      ),
    );

    let recusouAlguma = false;

    for (const [i, resultado] of resultados.entries()) {
      consultas++;

      if (resultado.status === "fulfilled") {
        for (const e of resultado.value) {
          const id = `${e.type}-${e.id}`;
          if (vistos.has(id)) continue;
          vistos.add(id);
          if (!e.tags || !aceitar(e.tags)) continue;
          const negocio = paraNegocio(e, local);
          if (negocio) negocios.push(negocio);
        }
        continue;
      }

      recusas++;
      recusouAlguma = true;
      tratarRecusa(resultado.reason, lote[i], fila);
    }

    // A espera maior só acontece quando houve motivo, e uma vez por dupla,
    // não por consulta.
    if (recusouAlguma) {
      await new Promise((r) => setTimeout(r, RESPIRO_APOS_RECUSA_MS));
    }
  }

  return {
    negocios,
    pendentes: fila,
    consultas,
    recusas,
    esgotou: fila.length === 0,
  };
}


/// O que fazer com uma tarefa que o servidor não aceitou. Fica fora do
/// laço porque agora duas consultas voltam juntas, e cada uma pode falhar
/// por um motivo diferente.
function tratarRecusa(erro: unknown, tarefa: Tarefa, fila: Tarefa[]): void {
  // ═══════════════════════════════════════════════════════
  //  QUALQUER FALHA AQUI É "TENTA DE OUTRO JEITO"
  // ═══════════════════════════════════════════════════════
  //
  //  A versão anterior relançava o que não fosse recusa explícita, e em
  //  2026-09-01 isso derrubou uma busca inteira no meio: depois de muitas
  //  consultas seguidas o servidor parou de aceitar conexão, o fetch
  //  estourou com ConnectTimeoutError, e os 11 leads já achados foram
  //  junto.
  //
  //  Nenhuma falha de rede justifica perder o que já foi encontrado. Toda
  //  exceção vira recusa, e a diferença aparece no que se faz depois:
  //  recusa do servidor significa consulta grande demais, e a resposta é
  //  encolher; queda de conexão não diz nada sobre o tamanho, e encolher
  //  só multiplicaria as tentativas.
  const ehRedeCaida =
    erro instanceof ServidorFora ||
    (!(erro instanceof Recusado) &&
      erro instanceof Error &&
      erro.name !== "TimeoutError" &&
      erro.name !== "AbortError");

  if (ehRedeCaida) {
    // A tarefa volta intacta para o FIM da fila: se a conexão se
    // recuperar, ela ainda será tentada; se não, o prazo acaba e ela viaja
    // no bilhete de continuação.
    fila.push(tarefa);
    return;
  }

  if (tarefa.filtros.length > 1) {
    // Primeiro corta os filtros, que é a divisão barata: as duas metades
    // continuam cobrindo a cidade inteira, e somadas dão exatamente o
    // mesmo resultado.
    const meio = Math.ceil(tarefa.filtros.length / 2);
    fila.unshift(
      { ...tarefa, filtros: tarefa.filtros.slice(0, meio) },
      { ...tarefa, filtros: tarefa.filtros.slice(meio) },
    );
  } else if (tarefa.nivelMapa < NIVEL_MAXIMO_MAPA) {
    // Sobrou um filtro só e ele ainda é grande demais. É o caso de
    // amenity numa capital, que devolve 504 sozinho.
    fila.unshift(
      ...dividirCaixa(tarefa.caixa).map((caixa) => ({
        filtros: tarefa.filtros,
        caixa,
        nivelMapa: tarefa.nivelMapa + 1,
      })),
    );
  }
  // Fora desses dois casos a tarefa é abandonada: dividir mais não ajuda,
  // e insistir só gasta a cota do servidor.
}
