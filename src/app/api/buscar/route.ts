import { NextResponse } from "next/server";
import { z } from "zod";
import { montarCanais } from "@/lib/canais";
import { negociosExemplo } from "@/lib/dados-exemplo";
import { SIGLAS } from "@/lib/estados";
import { leadParaEntrada, negocioParaEntrada } from "@/lib/mapear";
import { exigirSessao } from "@/lib/proteger-rota";
import { clienteServidor } from "@/lib/supabase/servidor";
import { traduzirNicho } from "@/lib/traduzir-nicho";
import { normalizarTelefone } from "@/lib/whatsapp";
import { CidadeNaoEncontrada, buscarNegociosOSM } from "@/lib/osm";
import { buscarNegociosGeoapify } from "@/lib/geoapify";
import { PlacesSemChave, buscarNegocios } from "@/lib/places";
import type { Lead, Negocio } from "@/lib/tipos";

export const maxDuration = 60;

const Entrada = z.object({
  categorias: z.array(z.string().trim().min(2).max(80)).min(1).max(12),
  cidade: z.string().trim().min(2).max(80),
  uf: z.enum(SIGLAS as [string, ...string[]]),
  quantidade: z.number().int().min(1).max(180).default(20),
});

/// Places (New) devolve no máximo 20 por página e 3 páginas por consulta.
const MAX_PAGINAS = 3;

/// Cada busca custa dinheiro real na Places API. Sem esse teto, quem
/// descobrir a URL consegue esvaziar a cota do Google em minutos.
const BUSCAS_POR_HORA = 20;

async function coletarTodasPaginas(
  categoria: string,
  local: string,
): Promise<Negocio[]> {
  const todos: Negocio[] = [];
  let token: string | undefined;

  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const { negocios, proximaPagina } = await buscarNegocios(
      categoria,
      local,
      token,
    );
    todos.push(...negocios);
    if (!proximaPagina) break;
    token = proximaPagina;
  }
  return todos;
}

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

  // Uma linha por nicho: buscar cinco nichos de uma vez custa cinco
  // consultas às fontes, então conta como cinco.
  await supabase.from("buscas").insert(
    busca.categorias.map((categoria) => ({
      usuario_id: usuarioId,
      categoria,
      cidade: busca.cidade,
      uf: busca.uf,
      fonte: origem,
      resultados: leads.length,
    })),
  );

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
) {
  const leads = montarLeads(negocios);

  // Dado de demonstração é inventado e some ao recarregar a página, que é
  // o comportamento certo para dado que não é de ninguém. Ele existe só
  // para a tela não ficar muda quando nenhuma fonte devolve nada.
  if (origem === "exemplo") {
    return NextResponse.json({ leads, origem, gravado: false });
  }

  try {
    const gravados = await gravarLeads(leads, usuarioId, origem, busca);
    return NextResponse.json({ leads: gravados, origem, gravado: true });
  } catch (e) {
    // A busca já custou tempo e cota. Devolver a lista sem gravar é
    // melhor do que perder tudo porque o banco tropeçou.
    console.warn("Não consegui gravar os leads:", e);
    return NextResponse.json({ leads, origem, gravado: false });
  }
}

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
    telefone: a.telefone ?? b.telefone,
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
    return NextResponse.json(
      { erro: "Informe nicho, cidade e estado." },
      { status: 400 },
    );
  }

  const { categorias, cidade, uf, quantidade } = corpo.data;
  const local = `${cidade}, ${uf}`;

  try {
    const porNicho = await Promise.all(
      categorias.map((c) => coletarTodasPaginas(c, local)),
    );
    const negocios = deduplicar(porNicho.flat()).slice(0, quantidade);
    return responder(negocios, "places", sessao.usuarioId, {
      categorias,
      cidade,
      uf,
    });
  } catch (e) {
    // QUALQUER falha do Google cai para o OpenStreetMap, não só a chave
    // ausente. A versão anterior só tratava `PlacesSemChave`, então quando
    // o Google passou a recusar a chave com 403 (faturamento em modo teste
    // não libera o Maps Platform) TODA busca virava erro 502 e o sistema
    // ficava inutilizável, mesmo com uma fonte gratuita funcionando ao lado.
    //
    // Fonte paga indisponível não pode derrubar o produto quando existe
    // alternativa gratuita.
    if (!(e instanceof PlacesSemChave)) {
      console.warn("Places API indisponível, usando OpenStreetMap:", e);
    }

    // ═══ DUAS FONTES GRATUITAS, EM PARALELO ═══
    //
    // Mesmo dado do OpenStreetMap por dois caminhos:
    //   Overpass   acha mais (etiqueta + nome), mas é mantido por doação e
    //              recusa quem consulta demais
    //   Geoapify   acha menos (categoria mais estreita), mas é serviço
    //              gerenciado com 3.000 requisições por dia
    //
    // `allSettled` e não `all`: se uma cair, a outra sustenta a busca. Com
    // `all`, uma recusa do Overpass zeraria um resultado que a Geoapify já
    // tinha entregue.
    try {
      // ═══════════════════════════════════════════════════════
      //  A IA PERGUNTA CERTO, E É ISSO QUE MUDA O NÚMERO
      // ═══════════════════════════════════════════════════════
      //
      //  O OpenStreetMap não conhece "consultório odontológico", conhece
      //  `amenity=dentist`. Essa tradução era uma lista fixa de 12 nichos
      //  escrita à mão, e tudo fora dela virava busca por nome, que rende
      //  quase nada. Foi o que devolveu DOIS dentistas em Canoas.
      //
      //  Agora a IA traduz qualquer nicho, e devolve junto as etiquetas
      //  dos nichos vizinhos: "salão de beleza" passa a cobrir barbearia,
      //  estética e manicure na MESMA consulta, sem multiplicar
      //  requisição, porque o Overpass aceita todos os filtros de uma vez.
      //
      //  Falha da IA não trava nada: `traduzirNicho` devolve null e a
      //  lista fixa assume, que é como funcionava antes.
      //  Em sequência e não em paralelo: a camada gratuita do Google AI
      //  limita requisições por minuto, e quatro traduções simultâneas
      //  levaram 429 no teste. O nicho que falha cai na lista fixa, então
      //  o prejuízo é local, mas evitar já é melhor. Tradução fica em
      //  memória, então a segunda busca do mesmo nicho não chama de novo.
      const traduzidos: {
        categoria: string;
        traducao: Awaited<ReturnType<typeof traduzirNicho>>;
      }[] = [];
      for (const c of categorias) {
        traduzidos.push({ categoria: c, traducao: await traduzirNicho(c) });
      }

      const tentativas = traduzidos.flatMap(({ categoria, traducao }) => [
        buscarNegociosOSM(categoria, cidade, uf, traducao?.etiquetasOSM),
        buscarNegociosGeoapify(
          categoria,
          cidade,
          uf,
          traducao?.categoriasGeoapify,
        ),
      ]);

      const resultados = await Promise.allSettled(tentativas);
      const encontrados = resultados
        .filter((r) => r.status === "fulfilled")
        .flatMap((r) => r.value);

      for (const r of resultados) {
        if (r.status === "rejected")
          console.warn("Uma fonte falhou:", r.reason);
      }

      const negocios = deduplicar(encontrados).slice(0, quantidade);
      if (negocios.length > 0) {
        return responder(negocios, "osm", sessao.usuarioId, {
          categorias,
          cidade,
          uf,
        });
      }

      // ═══════════════════════════════════════════════════════
      //  CIDADE QUE NÃO EXISTE NÃO É FONTE FORA DO AR
      // ═══════════════════════════════════════════════════════
      //
      //  `CidadeNaoEncontrada` nasce dentro das funções que rodam sob o
      //  `allSettled` acima, e allSettled NÃO propaga: a exceção vira uma
      //  entrada `rejected` e morre ali. O `catch` lá embaixo que trata
      //  esse caso nunca era alcançado.
      //
      //  Medido em 2026-09-01, buscando "barbearia" em "Xxqzptr, RS": as
      //  duas fontes rejeitaram com CidadeNaoEncontrada e a resposta que
      //  saía era 503 "as fontes não responderam, tente em alguns
      //  minutos". Ou seja, um erro de digitação mandava ele esperar e
      //  tentar de novo, para sempre.
      //
      //  Por isso a checagem é feita aqui, olhando o motivo de cada
      //  rejeição, e vem ANTES da checagem de "todas falharam".
      const cidadeNegada = resultados.find(
        (r) =>
          r.status === "rejected" && r.reason instanceof CidadeNaoEncontrada,
      );
      if (cidadeNegada?.status === "rejected") {
        return NextResponse.json(
          { erro: (cidadeNegada.reason as CidadeNaoEncontrada).message },
          { status: 404 },
        );
      }

      // ═══════════════════════════════════════════════════════
      //  FONTE MUDA NÃO É CIDADE VAZIA
      // ═══════════════════════════════════════════════════════
      //
      //  Se TODAS as tentativas falharam, não se sabe nada sobre esta
      //  cidade: pode estar cheia de empresas. Mostrar dados de
      //  demonstração aqui seria responder uma pergunta que ninguém
      //  conseguiu fazer, e foi assim que lead inventado apareceu no
      //  lugar de lead que não deu para buscar.
      if (resultados.every((r) => r.status === "rejected")) {
        return NextResponse.json(
          {
            erro: "As fontes de busca não responderam agora. Tente de novo em alguns minutos.",
          },
          { status: 503 },
        );
      }
    } catch (osmErro) {
      if (osmErro instanceof CidadeNaoEncontrada) {
        return NextResponse.json({ erro: osmErro.message }, { status: 502 });
      }
      console.warn("Falha nas fontes gratuitas:", osmErro);
    }

    // Última opção: dados de demonstração, sempre rotulados como tal.
    const exemplos = deduplicar(
      categorias.flatMap((c) => negociosExemplo(c, cidade, uf)),
    ).slice(0, quantidade);
    return responder(exemplos, "exemplo", sessao.usuarioId, {
      categorias,
      cidade,
      uf,
    });
  }
}
