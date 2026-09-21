import { NextResponse } from "next/server";
import { z } from "zod";
import { montarCanais } from "@/lib/canais";
import {
  atendeAlvoNaFonte,
  ehDescartavel,
  julgadorAberto,
  julgadorDeNicho,
  tarefasAbertas,
  tarefasDoNicho,
} from "@/lib/classificar";
import {
  filaDeEstadoInteiro,
  filaDoEstado,
  filaNacional,
} from "@/lib/cidades-br";
import { SIGLAS } from "@/lib/estados";
import { leadParaEntrada, negocioParaEntrada } from "@/lib/mapear";
import { exigirSessao } from "@/lib/proteger-rota";
import { clienteServidor } from "@/lib/supabase/servidor";
import {
  classificarTelefone,
  melhorTelefone,
  normalizarTelefone,
  ufDoTelefone,
} from "@/lib/whatsapp";
import { diagnosticarSite } from "@/lib/diagnostico";
import {
  CidadeNaoEncontrada,
  cidadesVizinhas,
  localizarCidade,
} from "@/lib/osm";
import type { Local } from "@/lib/osm";
import { buscarNegociosGeoapify } from "@/lib/geoapify";
import { buscarNegocios as buscarNegociosPlaces } from "@/lib/places";
import { selecionar } from "@/lib/qualidade";
import { varrer } from "@/lib/varredura";
import type { Tarefa } from "@/lib/varredura";
import type { Lead, Negocio, OrigemTelefone } from "@/lib/tipos";

export const maxDuration = 60;

/// O bilhete que a tela devolve para continuar de onde a busca parou.
/// Ele sai daqui na resposta anterior, mas volta pela rede como qualquer
/// outra entrada, então é conferido igual: retângulo inválido ou lista
/// gigante de ids é recusada antes de virar consulta.
const Continuacao = z.object({
  tarefas: z
    .array(
      z.object({
        filtros: z.array(z.string().max(120)).min(1).max(40),
        caixa: z.object({
          sul: z.number(),
          oeste: z.number(),
          norte: z.number(),
          leste: z.number(),
        }),
        nivelMapa: z.number().int().min(0).max(6),
      }),
    )
    // 400 pelo mesmo motivo da lista de vistos: no modo aberto uma cidade
    // grande gera muita tarefa ao dividir, e recusar o bilhete mata a
    // busca inteira em vez de só atrasá-la.
    .max(400),
  /// ═══════════════════════════════════════════════════════════
  ///  ESTE LIMITE MATOU UMA BUSCA DE 82 LEADS
  /// ═══════════════════════════════════════════════════════════
  ///
  ///  Era 4.000. Medido em 2026-09-01, buscando 100 leads em Porto
  ///  Alegre: a busca foi bem por cinco rodadas, chegou a 82 leads, e a
  ///  sexta morreu com "Informe nicho, cidade e estado", que é a mensagem
  ///  de entrada inválida e não tinha nada a ver com o que aconteceu.
  ///
  ///  No modo aberto a varredura passa por TUDO que existe na cidade, e
  ///  Porto Alegre sozinha tem mais de 1.600 lugares só em shop. A lista
  ///  de já vistos passa de 4.000 em poucas rodadas, o Zod recusava o
  ///  bilhete inteiro, e a busca morria carregando os leads que já tinha.
  ///
  ///  Vinte mil cobre uma região metropolitana inteira. Acima disso a
  ///  rota corta os mais antigos em vez de recusar: repetir um lead é
  ///  irrelevante, porque a peneira deduplica no fim de qualquer jeito.
  vistos: z.array(z.string().max(60)).max(20000),
  /// ══════════════════════════════════════════════════════════════
  ///  OS TRÊS DEGRAUS ATÉ OS 100
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  Medido: 3,5% a 6% das empresas do OpenStreetMap têm celular. Cem
  ///  leads com WhatsApp exigem por volta de duas mil empresas varridas, e
  ///  um nicho só numa cidade só nunca tem duas mil. Recife inteira tem
  ///  doze salões com contato.
  ///
  ///  Então a busca sobe degraus, do mais fiel ao pedido para o mais
  ///  amplo, e só sobe quando o degrau anterior acabou:
  ///
  ///    1. o nicho pedido, na cidade pedida
  ///    2. o nicho pedido, nas cidades da região
  ///    3. TODO o comércio, na região inteira
  ///
  ///  O terceiro degrau é o que faz o número acontecer, e é também o que
  ///  traz lead de outro ramo. Por isso a resposta diz em que degrau
  ///  parou, e a tela avisa quando ampliou. Decisão dele, tomada em
  ///  2026-09-01: prefere cem leads abordáveis com o aviso a trinta leads
  ///  do nicho exato.
  escopo: z.enum(["nicho", "aberto"]).optional(),
  /// A região inteira, na ordem de visita, com a cidade pedida na frente.
  /// Fica no bilhete para o degrau 3 poder revisitar as mesmas cidades sem
  /// perguntar as fronteiras de novo.
  cidades: z.array(z.string().max(84)).max(400).optional(),
  /// Qual cidade da lista está sendo varrida agora.
  indice: z.number().int().min(0).max(400).optional(),
  /// Já perguntamos ao mapa quem são as vizinhas? Sem isto, cada rodada
  /// repetiria a consulta de fronteiras.
  vizinhasBuscadas: z.boolean().optional(),
  /// Quantas rodadas seguidas esta cidade rendeu zero.
  ///
  /// Existe por causa de um travamento medido em 2026-09-01: a busca ficou
  /// SETE rodadas em Sirinhaém sem sair do lugar. A cidade nunca "esgotava"
  /// porque o servidor recusava as consultas, e tarefa recusada volta para
  /// a fila. Sem resultado e sem fim, a busca não avançava nem terminava.
  vazias: z.number().int().min(0).max(10).optional(),
  /// ═══════════════════════════════════════════════════════════
  ///  DE QUAL CIDADE O CACHE JÁ FOI LIDO
  /// ═══════════════════════════════════════════════════════════
  ///
  ///  Existe porque a pergunta "esta é a primeira rodada nesta cidade?"
  ///  não tinha resposta. O código perguntava `continuacao.indice !==
  ///  indice`, e `indice` é definido como `continuacao?.indice ?? 0`:
  ///  são a mesma variável comparada consigo mesma, e a resposta era
  ///  sempre "não".
  ///
  ///  O efeito era grande e silencioso. A Geoapify, que é o plano B para
  ///  quando o Overpass bloqueia por IP, só rodava na primeiríssima
  ///  rodada da busca inteira: em toda cidade nova ela ficava de fora,
  ///  justamente quando o Overpass já vinha de muitas consultas seguidas
  ///  e é mais provável que recuse.
  ///
  ///  Aqui a resposta é explícita: o índice da cidade cujo cache e cuja
  ///  Geoapify já foram consultados. Diferente do índice atual significa
  ///  cidade nova, e cidade nova consulta as duas.
  cacheDaCidade: z.number().int().min(0).max(400).optional(),
});

const Entrada = z.object({
  /// Vazio significa "me mostra tudo que existe aí", que é o modo aberto.
  categorias: z.array(z.string().trim().min(2).max(80)).max(12).default([]),
  // ═══════════════════════════════════════════════════════════
  //  CIDADE VAZIA E UF CURINGA SÃO PEDIDOS, NÃO ERROS
  // ═══════════════════════════════════════════════════════════
  //
  //  Pedido dele em 21/09/2026, e muda o alcance do produto:
  //
  //    estado + cidade     busca naquela cidade, como sempre foi
  //    estado + vazio      o estado inteiro, pela tabela de cidades
  //    "*"   + vazio       o Brasil, em rodízio entre os 27 estados
  //
  //  A cidade deixa de ter mínimo de 2 caracteres porque vazio passou a
  //  significar alguma coisa. Quem digitar uma letra só continua sendo
  //  barrado pelo `localizarCidade`, que confere o nome no mapa.
  cidade: z.string().trim().max(80).default(""),
  uf: z.union([z.enum(SIGLAS as [string, ...string[]]), z.literal("*")]),
  /// Meta, não corte. Ver o comentário no handler.
  quantidade: z.number().int().min(1).max(500).default(20),
  /// Por onde ele pretende abordar. Entra na META: pedir 100 com WhatsApp
  /// faz a busca continuar até achar 100 com WhatsApp, em vez de parar em
  /// 100 nomes dos quais 7 dão para contatar.
  alvo: z
    .enum(["whatsapp", "instagram", "ambos", "qualquer"])
    .default("qualquer"),
  continuacao: Continuacao.optional(),
});

/// Teto por conta e por hora. Uma busca que continua em várias rodadas
/// conta uma vez só: quem gasta a cota é a primeira chamada, e as
/// continuações são a mesma busca terminando.
const BUSCAS_POR_HORA = 20;

/// ══════════════════════════════════════════════════════════════
///  A BUSCA NÃO ESPERA O DIAGNÓSTICO
/// ══════════════════════════════════════════════════════════════
///
///  Antes, esta função abria o site de CADA lead antes de devolver
///  qualquer coisa: em lotes de 6, com até 12s de espera por site. Dez
///  sites davam 24 segundos de tela parada, e sessenta estouravam o
///  `maxDuration` de 60s — a requisição morria no meio e a pessoa não
///  recebia nada, nem os leads que já estavam prontos.
///
///  Agora a lista volta imediatamente com `diagnostico: null`, e o
///  navegador pede o diagnóstico depois, em segundo plano, atualizando
///  card por card. Os dados que importam para decidir contato (nome,
///  telefone, se tem site) já vêm na primeira resposta.
function montarLeads(negocios: Negocio[]): Lead[] {
  return negocios.map((negocio) => ({
    // Sem id enquanto não passou pelo banco. Quem grava é `gravarLeads`.
    id: null,
    negocio,
    diagnostico: null,
    canais: montarCanais(negocio),
    anotacao: "",
  }));
}

type Origem = "places" | "osm" | "exemplo";

/// A procedência do dado, que a Política de Privacidade obriga a dizer.
///
/// Depois da deduplicação, um registro pode ter vindo das duas fontes
/// gratuitas ao mesmo tempo, e não dá para escolher uma. Chamar as duas de
/// "osm" é o certo, e não um arredondamento: a Geoapify é alimentada pelo
/// OpenStreetMap, então o dado nasce no mesmo lugar nos dois caminhos.

/// ══════════════════════════════════════════════════════════════
///  A LISTA É DA CONTA, E FICA NO BANCO
/// ══════════════════════════════════════════════════════════════
///
///  Três gravações, nesta ordem, porque cada uma depende da anterior:
///
///    negocios      cache global, sem dono. Escrito pela função elevada,
///                  que é a única porta de escrita ali.
///    leads         o vínculo entre esta conta e aqueles negócios, sob
///                  RLS: o banco recusa gravar na lista de outro.
///    buscas        o registro do que foi procurado. É o que vai contar
///                  contra o plano quando existir plano, e é o log de
///                  auditoria de quem procurou o quê.
async function gravarLeads(
  leads: Lead[],
  usuarioId: string,
  origem: Origem,
  busca: { categorias: string[]; cidade: string; uf: string },
  primeiraRodada: boolean,
): Promise<Lead[]> {
  const supabase = await clienteServidor();

  const { error: erroNegocios } = await supabase.rpc("registrar_negocios", {
    entradas: leads.map((l) => negocioParaEntrada(l.negocio, origem)),
  });
  if (erroNegocios) throw new Error(erroNegocios.message);

  const { data: vinculos, error: erroLeads } = await supabase.rpc(
    "sincronizar_leads",
    { entradas: leads.map(leadParaEntrada) },
  );
  if (erroLeads) throw new Error(erroLeads.message);

  const idPorPlace = new Map<string, string>(
    ((vinculos ?? []) as { chave: string; id_lead: string }[]).map((v) => [
      v.chave,
      v.id_lead,
    ]),
  );

  // ═══════════════════════════════════════════════════════════
  //  UMA LINHA POR BUSCA. UMA.
  // ═══════════════════════════════════════════════════════════
  //
  //  Esta tabela não é só histórico: é ela que impõe o teto de 20 buscas
  //  por hora. E até 2026-09-02 ela ganhava uma linha por NICHO a cada
  //  RODADA.
  //
  //  A conta que isso dá, medida no banco depois de uma busca de 100
  //  leads em Porto Alegre: 11 rodadas vezes 2 nichos, 25 linhas. Contra
  //  um teto de 20. Ou seja, UMA busca deixava a conta bloqueada por uma
  //  hora, e o dono descobria isso ao tentar a segunda.
  //
  //  No dia em que houver cliente pagando, ele faz a primeira busca da
  //  vida e trava. Este é o tipo de erro que não aparece em teste curto,
  //  porque busca de 20 leads acaba em uma rodada.
  //
  //  Agora é uma linha por busca, gravada só na primeira rodada. As
  //  continuações são a mesma busca terminando, e cobrar por elas seria
  //  cobrar duas vezes pelo mesmo trabalho.
  if (primeiraRodada) {
    await supabase.from("buscas").insert({
      usuario_id: usuarioId,
      // Os nichos juntos numa linha só. O campo continua servindo ao
      // histórico, e o custo real da busca está em `resultados`.
      categoria: busca.categorias.join(", ").slice(0, 200) || "todos",
      cidade: busca.cidade,
      uf: busca.uf,
      fonte: origem,
      resultados: leads.length,
    });
  }

  return leads.map((lead) => ({
    ...lead,
    id: idPorPlace.get(lead.negocio.placeId) ?? null,
  }));
}

async function responder(
  negocios: Negocio[],
  origem: Origem,
  usuarioId: string,
  busca: { categorias: string[]; cidade: string; uf: string },
  primeiraRodada: boolean,
) {
  const leads = montarLeads(negocios);

  // Dado de demonstração é inventado e some ao recarregar a página, que é
  // o comportamento certo para dado que não é de ninguém. Ele existe só
  // para a tela não ficar muda quando nenhuma fonte devolve nada.
  if (origem === "exemplo") {
    return NextResponse.json({ leads, origem, gravado: false });
  }

  try {
    const gravados = await gravarLeads(
      leads,
      usuarioId,
      origem,
      busca,
      primeiraRodada,
    );
    return NextResponse.json({ leads: gravados, origem, gravado: true });
  } catch (e) {
    // A busca já custou tempo e cota. Devolver a lista sem gravar é
    // melhor do que perder tudo porque o banco tropeçou.
    console.warn("Não consegui gravar os leads:", e);
    return NextResponse.json({ leads, origem, gravado: false });
  }
}

/// ══════════════════════════════════════════════════════════════
///  O QUE JÁ FOI ACHADO UMA VEZ NÃO PRECISA SER ACHADO DE NOVO
/// ══════════════════════════════════════════════════════════════
///
///  A tabela `negocios` é cache GLOBAL, sem dono: qualquer conta que
///  busque em Canoas alimenta a mesma tabela que a próxima vai usar. Ela
///  existia desde o começo e era só escrita. Consultada em 2026-09-02: 306
///  negócios guardados, 263 deles com telefone, e a busca ignorando todos
///  para ir perguntar ao Overpass de novo.
///
///  Isso é desperdício hoje e é ruptura amanhã. O Overpass público limita
///  por IP, e na Vercel todos os clientes saem pelo mesmo punhado de IPs:
///  o cliente A buscando bloqueia o cliente B, sem ninguém ter exagerado.
///  Cada busca que o cache atende é uma que não chega lá.
///
///  E tem o efeito que faz o negócio fechar: quanto mais gente usa, mais
///  o cache cobre, e mais barata fica a busca seguinte. É o contrário de
///  uma conta que cresce com o número de clientes.
///
///  ═══ O QUE O CACHE NÃO FAZ ═══
///
///  Ele não substitui a varredura, complementa. O que vem daqui entra
///  primeiro, e a varredura continua para buscar o que falta até a meta.
///  Um cache que "resolve" a busca com dados de três meses atrás seria
///  pior que consulta lenta.
async function lerDoCache(
  cidade: string,
  uf: string,
  limite: number,
): Promise<Negocio[]> {
  try {
    const supabase = await clienteServidor();
    const { data, error } = await supabase
      .from("negocios")
      .select(
        "place_id, nome, endereco, cidade, uf, telefone, telefone_origem, site, instagram, email, categoria",
      )
      .eq("uf", uf)
      .eq("cidade", cidade)
      .limit(limite);

    if (error || !data) return [];

    return (data as LinhaCacheNegocio[]).map((n) => ({
      placeId: n.place_id,
      nome: n.nome,
      endereco: n.endereco ?? "",
      cidade: n.cidade,
      uf: n.uf,
      telefone: n.telefone,
      telefoneOrigem: n.telefone_origem,
      site: n.site,
      instagram: n.instagram,
      email: n.email,
      nota: null,
      totalAvaliacoes: null,
      categoria: n.categoria ?? "",
    }));
  } catch {
    // Cache é atalho, nunca requisito: falha aqui só significa que a
    // busca vai pelo caminho longo, como ia antes de ele existir.
    return [];
  }
}

type LinhaCacheNegocio = {
  place_id: string;
  nome: string;
  endereco: string | null;
  cidade: string;
  uf: string;
  telefone: string | null;
  telefone_origem: OrigemTelefone | null;
  site: string | null;
  instagram: string | null;
  email: string | null;
  categoria: string | null;
};

/// ══════════════════════════════════════════════════════════════
///  ABRIR O SITE PARA ACHAR O WHATSAPP
/// ══════════════════════════════════════════════════════════════
///
///  Só entra aqui quem tem site e ainda não tem celular: abrir o site de
///  quem já tem WhatsApp seria gastar segundos para confirmar o que já se
///  sabe.
///
///  Seis de cada vez, que é o mesmo número da rota de diagnóstico, e com
///  um prazo por cima de tudo: site de negócio local costuma responder em
///  segundos, mas basta um servidor mudo para segurar a fila inteira, e o
///  teto da requisição é de 60 segundos.
const SITES_SIMULTANEOS = 6;

async function resgatarContatoNoSite(
  negocios: Negocio[],
  alvo: "whatsapp" | "instagram" | "ambos" | "qualquer",
  prazoMs: number,
): Promise<Negocio[]> {
  // No modo "qualquer" ele não pediu canal nenhum, então abrir site não
  // muda quem entra na lista, e o diagnóstico em segundo plano dá conta.
  if (alvo === "qualquer" || prazoMs < 5_000) return negocios;

  const precisa = (n: Negocio) =>
    Boolean(n.site) && !filtrarUm(n, alvo) && Boolean(n.site);

  const fila = negocios.filter(precisa);
  if (fila.length === 0) return negocios;

  const inicio = Date.now();
  const porPlaceId = new Map(negocios.map((n) => [n.placeId, n]));

  for (let i = 0; i < fila.length; i += SITES_SIMULTANEOS) {
    if (Date.now() - inicio > prazoMs) break;

    const lote = fila.slice(i, i + SITES_SIMULTANEOS);
    const itens = await Promise.all(
      lote.map((n) =>
        diagnosticarSite(n.placeId, n.site!).catch(() => null),
      ),
    );

    for (const item of itens) {
      if (!item) continue;
      const atual = porPlaceId.get(item.diagnostico.placeId);
      if (!atual) continue;

      // ═══════════════════════════════════════════════════════
      //  O TELEFONE DO SITE PRECISA SER DAQUELE ESTADO
      // ═══════════════════════════════════════════════════════
      //
      //  Medido em Recife, 2026-09-01: "Não+Pelo" e "Reparu's Express"
      //  saíram os dois com o número 11 91213-0760. É central de
      //  franquia, publicada no site de cada unidade, e São Paulo fica a
      //  dois mil quilômetros de quem ele ia abordar.
      //
      //  Telefone que a FONTE trouxe fica mesmo com DDD de fora, porque
      //  ali alguém catalogou aquele número naquele endereço, e o card
      //  avisa. O do site é palpite nosso, e palpite com DDD de outro
      //  estado é quase sempre o número errado.
      const telefoneDoSite =
        item.telefone && ufDoTelefone(item.telefone) === atual.uf
          ? item.telefone
          : null;

      porPlaceId.set(item.diagnostico.placeId, {
        ...atual,
        // O link de WhatsApp da própria empresa substitui o número do mapa.
        ...melhorTelefone(atual, {
          telefone: telefoneDoSite,
          telefoneOrigem: telefoneDoSite ? item.telefoneOrigem : null,
        }),
        instagram: atual.instagram ?? item.instagram,
        email: atual.email ?? item.email,
      });
    }
  }

  return [...porPlaceId.values()];
}

/// O lead está pronto para receber mensagem por este canal?
///
/// Diferente de `atendeAlvoNaFonte`, que aceita quem TEM SITE como
/// promessa de contato. Aqui a promessa já foi cobrada: o site foi aberto,
/// e o que valia foi extraído. Quem continua sem telefone não entra.
function filtrarUm(negocio: Negocio, alvo: string): boolean {
  const celular = classificarTelefone(negocio.telefone) === "celular";
  switch (alvo) {
    case "whatsapp":
      return celular;
    case "instagram":
      return Boolean(negocio.instagram);
    case "ambos":
      return celular && Boolean(negocio.instagram);
    default:
      return true;
  }
}

// A antiga `filtrar` saiu daqui: quem decide o que entra na lista final é
// `selecionar`, em qualidade.ts, junto com a validação de local, a
// deduplicação e a pontuação. `filtrarUm` continua, porque o resgate no
// site precisa saber quem ainda não tem contato para aquele canal.

/// ══════════════════════════════════════════════════════════════
///  A MESMA EMPRESA, ENCONTRADA DE QUATRO JEITOS
/// ══════════════════════════════════════════════════════════════
///
///  Deduplicar por id não funciona, e a medição mostra o tamanho do
///  estrago. Três nichos em Canoas: 27 resultados brutos, 25 depois do
///  dedup por id, 11 empresas de verdade. Mais da metade da lista era a
///  mesma pessoa aparecendo de novo.
///
///  São três origens de repetição, e id nenhum resolve:
///
///    fontes diferentes   `osm-node-3515200892` e `geoapify-511744ff...`
///                        são o mesmo salão com dois ids
///    a mesma fonte       a Geoapify devolve o mesmo negócio duas vezes
///                        quando ele está mapeado como dois objetos
///    nichos parecidos    "salão de beleza" e "clínica de estética" acham
///                        o mesmo lugar, e a categoria vem diferente
///
///  O que identifica um negócio é o CONTATO dele, não o id de quem o
///  catalogou. Telefone primeiro, porque duas empresas não dividem número.
///  Sem telefone, nome mais cidade.
function normalizarChave(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function chaveIdentidade(negocio: Negocio): string {
  const telefone = normalizarTelefone(negocio.telefone);
  if (telefone) return `tel-${telefone}`;
  return `lugar-${normalizarChave(negocio.cidade)}-${normalizarChave(negocio.nome)}`;
}

/// Cada fonte enxerga um pedaço do mesmo negócio: uma traz o telefone, a
/// outra o @. Juntar é melhor que escolher, porque o lead sai mais completo
/// do que estava em qualquer uma das duas.
function juntar(a: Negocio, b: Negocio): Negocio {
  return {
    ...a,
    ...melhorTelefone(a, b),
    site: a.site ?? b.site,
    instagram: a.instagram ?? b.instagram,
    email: a.email ?? b.email,
    nota: a.nota ?? b.nota,
    totalAvaliacoes: a.totalAvaliacoes ?? b.totalAvaliacoes,
    endereco: a.endereco.length >= b.endereco.length ? a.endereco : b.endereco,
  };
}

function deduplicar(negocios: Negocio[]): Negocio[] {
  const porIdentidade = new Map<string, Negocio>();

  for (const negocio of negocios) {
    const chave = chaveIdentidade(negocio);
    const anterior = porIdentidade.get(chave);
    porIdentidade.set(
      chave,
      anterior
        ? juntar(anterior, negocio)
        : // O id passa a ser a identidade, e não o número que a fonte deu.
          // É isso que faz a mesma empresa cair sempre na MESMA linha do
          // banco, mesmo que amanhã ela seja encontrada por outra fonte, e
          // é o que garante que ela não volte para a lista como nova.
          { ...negocio, placeId: chave },
    );
  }

  return [...porIdentidade.values()];
}

export async function POST(request: Request) {
  const sessao = await exigirSessao();
  if (!sessao.ok) return sessao.resposta;

  // ═══════════════════════════════════════════════════════════
  //  O TETO É POR CONTA, E MORA NO BANCO
  // ═══════════════════════════════════════════════════════════
  //
  //  Por CONTA e não por IP, porque `x-forwarded-for` é forjável e trocar
  //  de rede não pode dar cota nova.
  //
  //  E no BANCO, não na memória do processo, que era como estava. Na
  //  memória, um deploy devolvia a cota cheia para todo mundo, e duas
  //  instâncias na Vercel tinham cada uma o próprio contador, dobrando o
  //  teto real. Nenhum dos dois aparece enquanto for só o dono usando, e
  //  os dois aparecem no dia em que houver cliente.
  //
  //  A tabela `buscas` já registrava tudo; agora ela também decide.
  const supabaseLimite = await clienteServidor();
  const { data: jaFeitas, error: erroLimite } = await supabaseLimite.rpc(
    "buscas_na_ultima_hora",
  );

  if (erroLimite) {
    // Banco fora do ar não pode virar porta aberta: sem saber o consumo, a
    // resposta é recusar, não liberar.
    console.warn("Não consegui ler o limite de buscas:", erroLimite.message);
    return NextResponse.json(
      { erro: "Não consegui verificar seu limite agora. Tente em instantes." },
      { status: 503 },
    );
  }

  if ((jaFeitas ?? 0) >= BUSCAS_POR_HORA) {
    return NextResponse.json(
      {
        erro: `Você já fez ${jaFeitas} buscas nesta hora, que é o limite. Tente de novo mais tarde.`,
      },
      { status: 429, headers: { "Retry-After": "600" } },
    );
  }

  const corpo = Entrada.safeParse(await request.json().catch(() => null));
  if (!corpo.success) {
    // A mensagem agora depende de QUAL campo caiu. Antes era sempre
    // "informe nicho, cidade e estado", o que mandou procurar o problema
    // no lugar errado quando quem falhou foi o bilhete de continuação.
    const onde = corpo.error.issues[0]?.path.join(".") ?? "entrada";
    console.warn("Entrada recusada em:", onde, corpo.error.issues[0]?.message);
    return NextResponse.json(
      {
        erro: onde.startsWith("continuacao")
          ? "A busca ficou grande demais para continuar de onde parou. Os leads encontrados até aqui estão salvos na sua conta."
          : "Informe nicho, cidade e estado.",
      },
      { status: 400 },
    );
  }

  const { categorias, cidade, uf, quantidade, alvo, continuacao } = corpo.data;

  // ═══════════════════════════════════════════════════════════
  //  A CIDADE É CONFERIDA ANTES DE QUALQUER BUSCA
  // ═══════════════════════════════════════════════════════════
  //
  //  Cidade que não existe precisa dizer isso, e não "as fontes não
  //  responderam". Aqui em cima a resposta é imediata e clara, em vez de
  //  vir depois de meio minuto de tentativa.
  // Onde a busca está agora: em que cidade da região, e em que degrau.
  const escopo = continuacao?.escopo ?? "nicho";

  // ═══════════════════════════════════════════════════════════
  //  A FILA JÁ NASCE DO TAMANHO DO PEDIDO
  // ═══════════════════════════════════════════════════════════
  //
  //  Antes a fila começava com uma cidade só, a que ele digitou, e as
  //  outras entravam depois, quando aquela esgotava. Com estado inteiro
  //  e com busca nacional isso não serve: não há cidade digitada para
  //  começar.
  //
  //  Cada item pode carregar a UF depois de uma barra vertical, porque
  //  numa busca nacional cada cidade está num estado diferente. Item sem
  //  barra usa a UF do pedido, que é como os bilhetes antigos vêm, e por
  //  isso eles continuam funcionando.
  const filaInicial: string[] =
    uf === "*"
      ? filaNacional().map((c) => `${c.cidade}|${c.uf}`)
      : cidade
        ? [cidade]
        : filaDeEstadoInteiro(uf);

  const cidades = continuacao?.cidades ?? filaInicial;
  const indice = continuacao?.indice ?? 0;
  const itemDaRodada = cidades[indice] ?? filaInicial[0] ?? cidade;

  /// "Porto Alegre|RS" vira as duas partes. Sem a barra, a UF é a do
  /// pedido, e numa busca nacional ela é o curinga, que não localiza
  /// nada: aí vale a primeira da fila.
  const separar = (item: string): { cidade: string; uf: string } => {
    const corte = item.lastIndexOf("|");
    if (corte < 0) return { cidade: item, uf: uf === "*" ? "SP" : uf };
    return { cidade: item.slice(0, corte), uf: item.slice(corte + 1) };
  };

  const alvoDaRodada = separar(itemDaRodada);
  const cidadeDaRodada = alvoDaRodada.cidade;
  // A UF de trabalho desta rodada. Numa busca nacional ela muda a cada
  // cidade, e é ela que precisa chegar ao banco e à conferência de DDD,
  // nunca o curinga.
  const ufDaRodada = alvoDaRodada.uf;

  let local: Local;
  try {
    local = await localizarCidade(cidadeDaRodada, ufDaRodada);
  } catch (e) {
    if (e instanceof CidadeNaoEncontrada) {
      return NextResponse.json({ erro: e.message }, { status: 404 });
    }
    return NextResponse.json(
      { erro: "Não consegui confirmar essa cidade agora. Tente em instantes." },
      { status: 503 },
    );
  }

  // ═══════════════════════════════════════════════════════════
  //  A QUANTIDADE PEDIDA É UMA META, NÃO UM CORTE
  // ═══════════════════════════════════════════════════════════
  //
  //  Antes, `quantidade` cortava a lista no fim: pedir 100 e receber 34
  //  era normal. Agora ela é meta, e a busca continua enquanto não
  //  alcançar: mais consultas, e quando a cidade esgota, as vizinhas.
  //
  //  O que impede isso de virar uma requisição eterna é o prazo. A Vercel
  //  corta em 60 segundos, então cada chamada trabalha por 40 e devolve o
  //  que tem junto com um bilhete de continuação. A tela chama de novo
  //  até a meta ou até acabar o mapa, mostrando a lista crescer.
  const comecouEm = Date.now();
  // ═══════════════════════════════════════════════════════════
  //  O PRAZO PRECISA CABER A CONSULTA MAIS CARA
  // ═══════════════════════════════════════════════════════════
  //
  //  Eram 25 segundos, e a consulta por nome leva de 19 a 30 medidos.
  //  Com o teto antigo, a tarefa mais cara ou era abortada no meio ou
  //  nem chegava a começar, e ela é justamente a que encontra quem está
  //  etiquetado errado no mapa, que no Brasil é a maioria.
  //
  //  A conta dentro dos 60 segundos da função: 34 para varrer, 12 para
  //  abrir os sites e resgatar contato, e sobram 14 para gravar no banco
  //  e responder. A folga é de propósito: estourar os 60 significa
  //  perder a resposta inteira, e com ela os leads já achados.
  const PRAZO_MS = 34_000;

  // No degrau 3 o nicho sai de cena: o que vale é ser comércio e ter como
  // ser contatado.
  const porNicho = categorias.length > 0 && escopo === "nicho";

  const julgador = porNicho
    ? await julgadorDeNicho(categorias, alvo)
    : julgadorAberto(alvo);

  const tarefas: Tarefa[] =
    continuacao?.tarefas && continuacao.tarefas.length > 0
      ? continuacao.tarefas
      : porNicho
        ? tarefasDoNicho(julgador, local.caixa)
        : tarefasAbertas(local.caixa);

  const jaVistos = new Set(continuacao?.vistos ?? []);

  // Onde a requisição terminou de verdade. Pode diferir de onde começou:
  // a busca anda por várias cidades dentro da mesma chamada quando as
  // primeiras não rendem.
  let escopoFinal = escopo;
  let indiceFinal = indice;
  let cidadesFinal = cidades;

  try {
    // ═══════════════════════════════════════════════════════════
    //  CIDADE VAZIA NÃO GASTA UMA RODADA INTEIRA
    // ═══════════════════════════════════════════════════════════
    //
    //  Medido em 2026-09-01, buscando 100 leads em Porto Alegre: 6 das 11
    //  rodadas voltaram ZERO, cada uma levando uns 40 segundos. São 4 dos
    //  6 minutos gastos para dizer "não tem nada aqui".
    //
    //  A causa era o desenho: a rota varria UMA cidade, e se ela não
    //  rendesse, devolvia uma resposta vazia e esperava o navegador
    //  chamar de novo. Cada "nada aqui" custava uma viagem completa.
    //
    //  Agora, enquanto sobrar tempo, a própria requisição segue para a
    //  cidade seguinte. O prazo continua sendo o mesmo e o teto de 60
    //  segundos do servidor continua respeitado: o que muda é que o tempo
    //  vai para procurar, e não para ir e voltar.
    // O cache entra ANTES da varredura, e o que ele traz já conta para a
    // meta: se a cidade já foi varrida por alguém, a busca começa com a
    // lista quase pronta e o Overpass só é chamado para o que falta.
    // ═══════════════════════════════════════════════════════════
    //  O CACHE É LIDO UMA VEZ POR CIDADE, NÃO UMA VEZ POR RODADA
    // ═══════════════════════════════════════════════════════════
    //
    //  Ele estava sendo lido em TODAS as rodadas, e devolvia sempre as
    //  mesmas linhas da mesma cidade. Três estragos, e o terceiro é o que
    //  aparece na tela dele:
    //
    //    1. até 400 linhas do banco lidas por rodada, para nada
    //    2. os mesmos negócios reentravam na peneira toda vez
    //    3. `negocios.length` nunca dava zero, então o freio de cidade
    //       vazia (`vazias >= 2`) não disparava, e a busca podia ficar
    //       presa numa cidade repetindo o que já tinha
    //
    //  Agora só na primeira rodada de cada cidade, que é quando ele de
    //  fato traz coisa nova. Nas continuações a varredura já sabe o que
    //  falta, e é ela que precisa do tempo.
    const primeiraDaCidade = continuacao?.cacheDaCidade !== indice;
    const doCache = primeiraDaCidade
      ? await lerDoCache(local.cidade, ufDaRodada, quantidade * 4)
      : [];
    // ═══════════════════════════════════════════════════════════
    //  O ID DO CACHE PRECISA FALAR A LÍNGUA DA VARREDURA
    // ═══════════════════════════════════════════════════════════
    //
    //  `jaVistos` é comparado dentro de `varrer` contra `${type}-${id}`,
    //  ou seja "node-3515200892". O cache guarda "osm-node-3515200892".
    //  Nenhum dos dois casava com o outro, então marcar o cache como
    //  visto não evitava nada: o Overpass devolvia os mesmos negócios de
    //  novo, e a lista de vistos inchava em direção ao teto de 20.000
    //  carregando strings que nunca serviriam para comparar.
    for (const n of doCache) {
      jaVistos.add(n.placeId.replace(/^osm-/, ""));
    }

    let varredura = await varrer(local, {
      tarefas,
      // Colhe mais do que a meta quando há canal exigido, porque só uma
      // parte vira lead pronto: quem entra aqui pode ter só um site, e o
      // site pode não ter WhatsApp nenhum. Medido: de 9 sites abertos, 4
      // renderam contato. Três por um é a margem que evita rodada
      // desperdiçada sem colher demais.
      meta: alvo === "qualquer" ? quantidade : quantidade * 3,
      prazoMs: PRAZO_MS,
      aceitar: julgador.aceita,
      jaVistos,
    });

    // A fila de cidades desta requisição. Começa onde o bilhete parou.
    let cidadesLocais = continuacao?.cidades ?? [];
    let indiceLocal = indice;
    // Estes dois não mudam dentro do laço, e o `let` escondia isso: a
    // ampliação de nicho acontece entre requisições, no bilhete de
    // continuação, e não no meio de uma.
    const escopoLocal = escopo;
    let localAtual = local;
    const julgadorAtual = julgador;

    // Enquanto a cidade não rendeu nada, o mapa dela acabou, e ainda há
    // tempo para outra tentativa, anda para a próxima em vez de devolver
    // uma resposta vazia.
    while (
      varredura.negocios.length === 0 &&
      varredura.esgotou &&
      Date.now() - comecouEm < PRAZO_MS + 12_000
    ) {
      // Descobre a região na primeira vez que precisa dela.
      if (cidadesLocais.length === 0) {
        const doEstado = filaDoEstado(cidade, uf);
        const vizinhas = await cidadesVizinhas(localAtual);
        const jaTem = new Set(doEstado.map((c) => c.toLowerCase()));
        cidadesLocais = [
          ...doEstado,
          ...vizinhas.filter((v) => !jaTem.has(v.toLowerCase())),
        ];
      }

      // Ampliar o nicho antes de trocar de cidade, pela mesma medição de
      // sempre: a cidade grande no modo aberto rende mais que a vizinha
      // pequena no nicho exato.
      // ═══════════════════════════════════════════════════════
      //  A CIDADE MUDA ANTES DO NICHO. INVERTIDO EM 11/09/2026
      // ═══════════════════════════════════════════════════════
      //
      //  Era o contrário, e a razão estava medida: todo o comércio de
      //  Recife rendia 148 candidatos numa rodada, enquanto a vizinha
      //  pequena no nicho exato rendia zero. Ampliar o nicho primeiro
      //  dava mais leads.
      //
      //  Só que eu estava otimizando o número errado. Ele disse a frase
      //  que decide isto: "quando eu pedir 100 dentistas, eu quero 100
      //  dentistas". Trinta dentistas mais setenta de outro ramo cumpre
      //  a contagem e não cumpre o pedido, e ele gasta o mesmo tempo
      //  mandando mensagem para os setenta que não queria.
      //
      //  Agora o nicho pedido é esgotado na REGIÃO INTEIRA antes de
      //  qualquer ampliação. Cem dentistas de Porto Alegre, Canoas,
      //  Gravataí e Viamão valem mais que cem de tudo em Porto Alegre.
      if (indiceLocal + 1 < cidadesLocais.length) {
        indiceLocal += 1;
        try {
          const alvo = separar(cidadesLocais[indiceLocal]);
          localAtual = await localizarCidade(alvo.cidade, alvo.uf);
        } catch {
          // Cidade da tabela que o mapa não conhece: pula, não trava.
          continue;
        }
      } else {
        break;
      }

      // ═══════════════════════════════════════════════════════
      //  NÃO INVENTAR TEMPO QUE NÃO EXISTE
      // ═══════════════════════════════════════════════════════
      //
      //  Aqui estava `Math.max(8_000, prazo - decorrido)`, e o piso de 8
      //  segundos era uma armadilha: quando o prazo JÁ tinha acabado, a
      //  subtração dava negativo e o `max` concedia 8 segundos que não
      //  existiam. Cada volta do laço podia repetir isso.
      //
      //  O risco não é a busca ficar lenta: é a requisição passar dos 60
      //  segundos que a Vercel permite e ser cortada no meio. Aí não volta
      //  resposta nenhuma, e os leads já achados nesta chamada se perdem
      //  junto com o bilhete que permitiria continuar.
      //
      //  Agora, sem tempo para uma varredura inteira, o laço para e
      //  devolve o que tem. A tela chama de novo, que é barato.
      const sobrando = PRAZO_MS + 12_000 - (Date.now() - comecouEm);
      if (sobrando < 8_000) break;

      varredura = await varrer(localAtual, {
        tarefas:
          escopoLocal === "nicho"
            ? tarefasDoNicho(julgadorAtual, localAtual.caixa)
            : tarefasAbertas(localAtual.caixa),
        meta: alvo === "qualquer" ? quantidade : quantidade * 3,
        prazoMs: sobrando,
        aceitar: julgadorAtual.aceita,
        jaVistos,
      });
    }

    // A cidade e o degrau em que a requisição realmente terminou.
    local = localAtual;
    escopoFinal = escopoLocal;
    indiceFinal = indiceLocal;
    cidadesFinal = cidadesLocais;

    // O que veio do cache entra junto com o que a varredura achou. A
    // peneira lá embaixo deduplica e ordena os dois como se fossem um só,
    // então um negócio que estava no cache E foi reencontrado agora
    // aparece uma vez, com os dois lados somados.
    const encontrados = [
      ...doCache.filter((n) => {
        const tags: Record<string, string> = {
          name: n.nome,
          shop: n.categoria,
          amenity: n.categoria,
          craft: n.categoria,
          ...(n.telefone ? { phone: n.telefone } : {}),
          ...(n.site ? { website: n.site } : {}),
          ...(n.instagram ? { "contact:instagram": n.instagram } : {}),
          ...(n.email ? { email: n.email } : {}),
        };
        return julgador.aceita(tags);
      }),
      ...varredura.negocios,
    ];

    // ═══════════════════════════════════════════════════════════
    //  A GEOAPIFY NÃO É ENFEITE: É O PLANO B DE VERDADE
    // ═══════════════════════════════════════════════════════════
    //
    //  O Overpass bloqueia por IP, e quando bloqueia bloqueia inteiro:
    //  medido em 2026-09-01, ele parou de aceitar conexão desta máquina
    //  enquanto Nominatim e Geoapify seguiam normais. Com a Geoapify como
    //  apoio de uma linha só, a busca inteira ia a zero nesses momentos.
    //
    //  Agora ela cobre todos os nichos, em paralelo, e na primeira rodada
    //  de cada cidade. É serviço gerenciado com 3.000 requisições por dia,
    //  então o custo disso é folgado, e é o que mantém a ferramenta de pé
    //  quando o Overpass some.
    // Cidade nova, ou primeira rodada da busca. A comparação antiga
    // (`continuacao.indice !== indice`) era a variável contra ela mesma e
    // nunca dava verdadeiro depois da primeira rodada, então a Geoapify
    // simplesmente não existia nas cidades seguintes.
    if (primeiraDaCidade || indiceFinal !== indice) {
      const consultas =
        categorias.length > 0
          ? categorias.map((c) =>
              buscarNegociosGeoapify(c, local.cidade, ufDaRodada, undefined),
            )
          : [buscarNegociosGeoapify("", local.cidade, ufDaRodada, undefined)];

      const vindos = await Promise.allSettled(consultas);
      for (const v of vindos) {
        if (v.status !== "fulfilled") continue;
        // O mesmo julgamento de nicho e de canal que a varredura usa. Sem
        // isto, a Geoapify entraria por uma porta sem porteiro e traria
        // igreja e escola de volta para a lista.
        for (const n of v.value) {
          const tags: Record<string, string> = {
            name: n.nome,
            ...(n.telefone ? { phone: n.telefone } : {}),
            ...(n.site ? { website: n.site } : {}),
            ...(n.instagram ? { "contact:instagram": n.instagram } : {}),
            ...(n.email ? { email: n.email } : {}),
          };
          // Aqui NÃO se julga o nicho de novo, e a diferença é grande:
          // medido em Recife, o julgamento completo aprovava 14 de 58
          // leads legítimos. O motivo é que a Geoapify já consultou POR
          // categoria, então o que ela devolve é do nicho por construção;
          // o que falta nela são as etiquetas do OSM, e sem etiqueta a
          // decisão caía no nome, que é a camada mais fraca.
          //
          // O que continua valendo é o descarte de quem nunca é lead e o
          // canal de contato, porque esses dois não dependem do nicho.
          if (ehDescartavel(tags)) continue;
          if (!atendeAlvoNaFonte(tags, alvo)) continue;
          encontrados.push(n);
        }
      }

      // ═══════════════════════════════════════════════════════════
      //  O GOOGLE PLACES ESTAVA ESCRITO E DESLIGADO
      // ═══════════════════════════════════════════════════════════
      //
      //  `src/lib/places.ts` existe completo desde o começo do projeto e
      //  NINGUÉM o importava. Conferido em 20/09/2026 com grep em todo o
      //  src: zero importadores. Ou seja, pôr o cartão no Google não ia
      //  mudar nada, porque a busca nunca perguntava a ele.
      //
      //  Isso importa porque o teto está medido e é do mapa, não da
      //  busca: Canoas inteira tem 3 escritórios de advocacia no
      //  OpenStreetMap, e Porto Alegre tem 35. O Google conhece todo
      //  negócio que abriu perfil, que é quase todos.
      //
      //  ═══ O CUSTO, QUE É DELE E PRECISA ESTAR À VISTA ═══
      //
      //  A faixa Pro dá 5.000 buscas grátis por mês e cobra US$32 por
      //  mil depois disso. Cada FRASE é uma busca. Por isso três freios:
      //
      //    1. só quando a chave existe. Sem chave, nada muda e nada custa
      //    2. só na primeira rodada de cada cidade, igual à Geoapify
      //    3. teto de frases por rodada, configurável, padrão 3
      //
      //  Com 3 frases e 10 cidades por busca, são 30 chamadas. Cabem
      //  umas 160 buscas dele por mês dentro da cota gratuita.
      if (process.env.GOOGLE_PLACES_API_KEY) {
        const TETO_FRASES = Number(process.env.PLACES_FRASES_POR_RODADA || 3);

        // As frases do catálogo. É aqui que a variação por segmento vira
        // volume: o Overpass só entende etiqueta, e o Places entende
        // "escritório de advocacia" e "assessoria jurídica" como duas
        // perguntas diferentes, que trazem listas diferentes.
        const frases = (
          julgador.buscas.length > 0 ? julgador.buscas : categorias
        ).slice(0, TETO_FRASES);

        const doGoogle = await Promise.allSettled(
          frases.map((frase) =>
            buscarNegociosPlaces(frase, `${local.cidade}, ${ufDaRodada}`),
          ),
        );

        for (const r of doGoogle) {
          if (r.status !== "fulfilled") {
            console.warn("Places falhou numa frase:", r.reason);
            continue;
          }
          for (const n of r.value.negocios) {
            // O Places responde por texto, então ele já filtrou o nicho
            // melhor do que qualquer etiqueta faria. O que falta é o que
            // ele não sabe: quem nunca é lead, e o canal de contato.
            const tags: Record<string, string> = {
              name: n.nome,
              ...(n.telefone ? { phone: n.telefone } : {}),
              ...(n.site ? { website: n.site } : {}),
            };
            if (ehDescartavel(tags)) continue;
            if (!atendeAlvoNaFonte(tags, alvo)) continue;

            // Estado conferido contra a resposta, e não contra o que foi
            // digitado: o Places busca por texto e atravessa fronteira
            // com facilidade. É o mesmo erro que a Geoapify já cometeu
            // com o raio de 40 km.
            if (n.uf && n.uf !== ufDaRodada) continue;

            encontrados.push({
              ...n,
              // O número vem do perfil do Google, que nem sempre é
              // reivindicado pela empresa. É cadastro de terceiro, então
              // entra com peso de cadastro, não de confirmado.
              telefoneOrigem:
                classificarTelefone(n.telefone) === "celular"
                  ? "celular_mapa"
                  : "mapa",
            });
          }
        }
      }
    }

    // ═══════════════════════════════════════════════════════════
    //  O SITE DELES É ONDE O WHATSAPP ESTÁ
    // ═══════════════════════════════════════════════════════════
    //
    //  Este é o passo que faltava, e é o que separa "lista de empresas" de
    //  "lista de gente para abordar".
    //
    //  O OpenStreetMap quase não tem celular: medido, de 3,5% a 6% dos
    //  registros. Mas o site que a empresa publicou tem, quase sempre com
    //  um botão de WhatsApp no canto. Medido em 9 sites de Porto Alegre: 4
    //  renderam canal de contato que a fonte não tinha, e os contatáveis
    //  dobraram, de 5 para 10.
    //
    //  Isso já era feito, só que DEPOIS, em segundo plano, e por isso não
    //  contava para a meta: a busca parava em 100 nomes e o WhatsApp
    //  aparecia num punhado deles minutos depois. Agora acontece dentro da
    //  busca, e quem ganha telefone aqui entra na conta dos 100.
    const brutos = deduplicar(encontrados);
    const resgatados = await resgatarContatoNoSite(
      brutos,
      alvo,
      // Doze e não quinze: o prazo da varredura subiu de 25 para 34, e
      // manter os quinze aqui levaria o total a 49 segundos antes de
      // gravar qualquer coisa. Estourar os 60 da função custa a resposta
      // inteira, com os leads já encontrados dentro dela.
      PRAZO_MS + 12_000 - (Date.now() - comecouEm),
    );
    // ═══════════════════════════════════════════════════════════
    //  A PENEIRA, DEPOIS DE TUDO QUE DAVA PARA DESCOBRIR
    // ═══════════════════════════════════════════════════════════
    //
    //  Descobrir, validar, filtrar, deduplicar, ordenar. Acontece aqui, no
    //  fim, e não no meio da varredura, porque cada etapa anterior ainda
    //  podia acrescentar informação: o site abre e traz um telefone, a
    //  Geoapify traz um @. Peneirar antes disso descartaria lead que ia
    //  ficar bom uma linha depois.
    //
    //  `selecionar` tira telefone de outro estado, exige contato de
    //  verdade para o canal escolhido, junta o mesmo negócio achado por
    //  caminhos diferentes e ordena pelo que vale mais.
    const avaliados = selecionar(resgatados, alvo);
    const negocios = avaliados.map((a) => a.negocio);

    // ═══════════════════════════════════════════════════════════
    //  A CIDADE ACABOU E A META NÃO: VAI PARA A VIZINHA
    // ═══════════════════════════════════════════════════════════
    //
    //  Recife inteira tem 12 salões com caminho de contato. Parar aí seria
    //  a resposta certa para a pergunta errada: ele não quer "tudo de
    //  Recife", quer 100 leads para trabalhar, e quem atende Recife atende
    //  Olinda e Jaboatão.
    //
    //  A lista de vizinhas é pedida uma vez só, na primeira vez que uma
    //  cidade esgota, e viaja no bilhete de continuação daí em diante.
    // A partir de onde a requisição realmente parou, e não de onde ela
    // começou: o laço acima pode ter andado várias cidades.
    let listaCidades =
      cidadesFinal.length > 0 ? [...cidadesFinal] : [...cidades];
    // ═══════════════════════════════════════════════════════
    //  FILA COMPLETA NÃO PRECISA PERGUNTAR VIZINHAS
    // ═══════════════════════════════════════════════════════
    //
    //  A consulta de fronteiras existe para descobrir o que fica ao lado
    //  da cidade pedida. Numa busca de estado inteiro ou nacional a fila
    //  já é a região toda, então perguntar isso seria uma chamada ao
    //  mapa para receber cidades que já estão na lista.
    let vizinhasBuscadas =
      (continuacao?.vizinhasBuscadas ?? false) ||
      cidadesFinal.length > 0 ||
      uf === "*" ||
      cidade === "";
    let proximoIndice = indiceFinal;
    let proximoEscopo: "nicho" | "aberto" = escopoFinal;
    let acabou = false;

    // Duas rodadas seguidas sem nada nesta cidade valem como esgotada.
    // Pode ser cidade pequena mesmo, ou o servidor recusando: nos dois
    // casos insistir aqui não leva a lead nenhum, e o que resolve é
    // andar. Sem este freio a busca ficava presa até o teto de rodadas.
    const vazias = negocios.length === 0 ? (continuacao?.vazias ?? 0) + 1 : 0;
    const desistirDaCidade = varredura.esgotou || vazias >= 2;

    if (desistirDaCidade) {
      // ═══════════════════════════════════════════════════════
      //  PARA ONDE IR QUANDO A CIDADE ACABA
      // ═══════════════════════════════════════════════════════
      //
      //  Primeiro as maiores do estado, e só depois as vizinhas de mapa.
      //  A ordem inversa foi medida e é ruim: saindo de Recife, as
      //  vizinhas geográficas eram Ipojuca, Sirinhaém e Nazaré da Mata,
      //  todas com zero comércio mapeado, enquanto Jaboatão e Olinda, que
      //  são grandes e ficam coladas, nem entravam na fila.
      //
      //  As vizinhas continuam entrando, no fim: elas pegam o município
      //  pequeno que fica ao lado e que a tabela não lista, e é de graça
      //  porque a consulta de fronteiras só acontece uma vez.
      if (!vizinhasBuscadas) {
        const doEstado = filaDoEstado(cidade, uf);
        const vizinhas = await cidadesVizinhas(local);
        const jaTem = new Set(doEstado.map((c) => c.toLowerCase()));
        listaCidades = [
          ...doEstado,
          ...vizinhas.filter((v) => !jaTem.has(v.toLowerCase())),
        ];
        vizinhasBuscadas = true;
      }

      // ═══════════════════════════════════════════════════════
      //  AMPLIAR O NICHO ANTES DE TROCAR DE CIDADE
      // ═══════════════════════════════════════════════════════
      //
      //  A ordem inversa foi medida e é ruim: partindo de Recife, a busca
      //  gastou oito rodadas em Ipojuca, Sirinhaém, Limoeiro e Escada,
      //  cada uma devolvendo ZERO, e nem chegou a ampliar o nicho. As
      //  cidades pequenas mal têm comércio mapeado.
      //
      //  Todo o comércio de Recife, por outro lado, rendeu 148 candidatos
      //  e 35 leads prontos numa rodada. A densidade está na cidade
      //  grande, e é lá que vale insistir antes de sair viajando.
      // ═══════════════════════════════════════════════════════
      //  PRIMEIRO A REGIÃO TODA NO NICHO, DEPOIS AMPLIA
      // ═══════════════════════════════════════════════════════
      //
      //  Invertido em 11/09/2026, mesma razão do laço acima: "quando eu
      //  pedir 100 dentistas, eu quero 100 dentistas".
      //
      //  A ordem antiga ampliava o nicho na primeira cidade que acabava,
      //  e a lista virava um apanhado de ramos. Agora o nicho pedido
      //  atravessa todas as cidades da região antes de qualquer
      //  ampliação, e a ampliação só acontece quando o mapa inteiro
      //  acabou.
      if (proximoIndice + 1 < listaCidades.length) {
        proximoIndice += 1;
      } else if (proximoEscopo === "nicho" && categorias.length > 0) {
        // Acabaram as cidades e ainda falta lead. Só aqui o nicho cede,
        // e a ampliação agora vai para ramos que pagam, nunca para todo
        // o comércio. Ver NICHOS_QUE_PAGAM em classificar.ts.
        proximoEscopo = "aberto";
        proximoIndice = 0;
      } else {
        acabou = true;
      }
    }

    // O bilhete da próxima rodada, montado uma vez e usado nas duas
    // saídas abaixo. Vazio quando não há mais nada a fazer.
    const seguir = acabou
      ? null
      : {
          // Cidade ou degrau novo recomeça com a lista de tarefas vazia:
          // as caixas da cidade anterior não servem para outro município,
          // e as do nicho não servem para o modo aberto.
          tarefas: desistirDaCidade ? [] : varredura.pendentes,
          // Os 20.000 mais recentes. Cortar os antigos e melhor que
          // recusar o bilhete: um lead repetido cai na deduplicacao, um
          // bilhete recusado mata a busca inteira.
          vistos: [...jaVistos].slice(-20000),
          escopo: proximoEscopo,
          cidades: listaCidades,
          indice: proximoIndice,
          vizinhasBuscadas,
          // Zera ao trocar de cidade: a contagem de vazias é da cidade
          // atual, não da busca inteira.
          vazias: desistirDaCidade ? 0 : vazias,
          // A cidade cujo cache e cuja Geoapify já foram consultados
          // nesta requisição. Quando a próxima rodada continuar na mesma
          // cidade, isto bate com o `indice` dela e as duas consultas são
          // puladas; quando trocar de cidade, não bate, e a cidade nova
          // ganha as duas de novo.
          cacheDaCidade: indiceFinal,
        };

    // Nada nesta cidade: é resposta legítima, e é diferente de erro. Se há
    // vizinha para tentar, a busca continua; senão termina dizendo que o
    // mapa acabou. Dado de demonstração não entra aqui, porque é inventado.
    if (negocios.length === 0) {
      return NextResponse.json({
        leads: [],
        origem: "osm",
        gravado: false,
        esgotou: seguir === null,
        continuacao: seguir,
        cidadeVarrida: local.cidade,
      escopoUsado: escopoFinal,
        diagnosticoDaBusca: {
          consultas: varredura.consultas,
          recusas: varredura.recusas,
          viaIA: julgador.viaIA,
          etiquetas: julgador.etiquetas.length,
        },
      });
    }

    const resposta = await responder(
      negocios,
      "osm",
      sessao.usuarioId,
      { categorias, cidade: local.cidade, uf: ufDaRodada },
      !continuacao,
    );

    // `vistos` volta no bilhete para a próxima chamada não recontar o que
    // já veio: é isso que faz a meta ser cumulativa entre as rodadas em
    // vez de reiniciar a cada uma.
    const dados = await resposta.json();
    return NextResponse.json({
      ...dados,
      esgotou: seguir === null,
      continuacao: seguir,
      cidadeVarrida: local.cidade,
      escopoUsado: escopoFinal,
      diagnosticoDaBusca: {
        consultas: varredura.consultas,
        recusas: varredura.recusas,
        viaIA: julgador.viaIA,
        etiquetas: julgador.etiquetas.length,
      },
    });
  } catch (e) {
    console.warn("Falha na busca:", e);
    return NextResponse.json(
      {
        erro: "Não consegui completar a busca agora. Tente de novo em alguns instantes.",
      },
      { status: 503 },
    );
  }
}
