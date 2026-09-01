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

/// Espera entre consultas. Medido: com 2 segundos apareceram 429 em
/// sequência. Cinco segundos é o preço de não ser bloqueado, e ainda cabe
/// numa rodada porque as consultas são poucas.
const RESPIRO_MS = 5_000;
const RESPIRO_APOS_RECUSA_MS = 8_000;

/// Freio das duas divisões. Filtro divide até sobrar um; o mapa divide
/// até o retângulo virar um bairro.
const NIVEL_MAXIMO_MAPA = 3;

export type Tarefa = {
  /// Filtros do Overpass já prontos, no formato `["shop"="bakery"]` ou
  /// `["name"~"barbearia",i]`.
  filtros: string[];
  caixa: Caixa;
  nivelMapa: number;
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

/// Qual servidor respondeu por último. Fica no módulo de propósito: dentro
/// da mesma instância do servidor, uma busca que já descobriu qual está de
/// pé não precisa redescobrir a cada consulta.
let servidorAtual = 0;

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
): Promise<Elemento[]> {
  const { sul, oeste, norte, leste } = tarefa.caixa;
  const bbox = `${sul},${oeste},${norte},${leste}`;
  // Os dois filtros encadeados, pelo motivo de sempre: o retângulo é
  // indexado e descarta quase tudo, a área do município faz o corte fino.
  // `area` sozinha faz o servidor testar o polígono contra o planeta.
  const dentro = local.areaId ? `(${bbox})(area.cidade)` : `(${bbox})`;
  const escopo = local.areaId ? `area(id:${local.areaId})->.cidade;` : "";
  const corpo = tarefa.filtros.map((f) => `nwr${f}${dentro};`).join("");
  const consulta = `[out:json][timeout:90];${escopo}(${corpo});out tags;`;

  // Percorre os servidores na ordem, começando pelo que funcionou por
  // último. Só um servidor fora do ar faz passar para o próximo: recusa
  // por tamanho sobe na hora, porque trocar de servidor não resolveria e
  // ainda gastaria a cota do próximo com a mesma consulta pesada.
  for (let i = 0; i < SERVIDORES.length; i++) {
    const indice = (servidorAtual + i) % SERVIDORES.length;
    try {
      const elementos = await tentarServidor(
        SERVIDORES[indice],
        consulta,
        sinal,
      );
      servidorAtual = indice;
      return elementos;
    } catch (erro) {
      if (erro instanceof ServidorFora) continue;
      throw erro;
    }
  }

  // Nenhum servidor de pé. Vira recusa para o laço tratar: a tarefa volta
  // à fila e viaja na continuação, em vez de derrubar a busca.
  throw new ServidorFora();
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
    categoria: tags.shop ?? tags.amenity ?? tags.craft ?? tags.office ?? "",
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
  const fila: Tarefa[] = [...(opcoes.tarefas ?? [])];

  const negocios: Negocio[] = [];
  let consultas = 0;
  let recusas = 0;
  let primeira = true;

  while (fila.length > 0) {
    if (negocios.length >= opcoes.meta) break;

    const restante = opcoes.prazoMs - (Date.now() - inicio);
    // Sem tempo nem para a consulta mais rápida medida: devolve a tarefa
    // intacta para a próxima chamada pegá-la do começo.
    if (restante < 8_000) break;

    // O respiro vem ANTES da consulta, e não depois, para não gastar o
    // fim do prazo esperando à toa. A primeira não espera.
    if (!primeira) await new Promise((r) => setTimeout(r, RESPIRO_MS));
    primeira = false;

    const tarefa = fila.shift()!;

    try {
      consultas++;
      const elementos = await consultar(
        tarefa,
        local,
        AbortSignal.timeout(Math.min(restante, 95_000)),
      );

      for (const e of elementos) {
        const id = `${e.type}-${e.id}`;
        if (vistos.has(id)) continue;
        vistos.add(id);
        if (!e.tags || !aceitar(e.tags)) continue;
        const negocio = paraNegocio(e, local);
        if (negocio) negocios.push(negocio);
      }
    } catch (erro) {
      recusas++;

      // ═══════════════════════════════════════════════════════
      //  QUALQUER FALHA AQUI É "TENTA DE OUTRO JEITO"
      // ═══════════════════════════════════════════════════════
      //
      //  A versão anterior relançava o que não fosse recusa explícita, e
      //  em 2026-09-01 isso derrubou uma busca inteira no meio: depois de
      //  muitas consultas seguidas o servidor parou de aceitar conexão, o
      //  `fetch` estourou com ConnectTimeoutError, e os 11 leads já
      //  achados foram junto.
      //
      //  Nenhuma falha de rede justifica perder o que já foi encontrado.
      //  Toda exceção vira recusa, e a diferença aparece no que se faz
      //  depois: recusa do servidor significa consulta grande demais, e a
      //  resposta é encolher; queda de conexão não fala nada sobre o
      //  tamanho, e encolher só multiplicaria as tentativas.
      const ehRedeCaida =
        erro instanceof ServidorFora ||
        (!(erro instanceof Recusado) &&
          erro instanceof Error &&
          erro.name !== "TimeoutError" &&
          erro.name !== "AbortError");

      if (ehRedeCaida) {
        // A mesma tarefa volta intacta para o fim da fila: se a conexão
        // se recuperar, ela ainda será tentada; se não, o prazo acaba e
        // ela viaja no bilhete de continuação.
        fila.push(tarefa);
        await new Promise((r) => setTimeout(r, RESPIRO_APOS_RECUSA_MS));
        continue;
      }

      if (tarefa.filtros.length > 1) {
        // Primeiro corta os filtros, que é a divisão barata: as duas
        // metades continuam cobrindo a cidade inteira, e somadas dão
        // exatamente o mesmo resultado.
        const meio = Math.ceil(tarefa.filtros.length / 2);
        fila.unshift(
          { ...tarefa, filtros: tarefa.filtros.slice(0, meio) },
          { ...tarefa, filtros: tarefa.filtros.slice(meio) },
        );
      } else if (tarefa.nivelMapa < NIVEL_MAXIMO_MAPA) {
        // Sobrou um filtro só e ele ainda é grande demais. É o caso de
        // `amenity` numa capital, que devolve 504 sozinho.
        fila.unshift(
          ...dividirCaixa(tarefa.caixa).map((caixa) => ({
            filtros: tarefa.filtros,
            caixa,
            nivelMapa: tarefa.nivelMapa + 1,
          })),
        );
      }
      // Fora desses dois casos a tarefa é abandonada: dividir mais não
      // ajuda, e insistir só gasta a cota do servidor.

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
