import { NextResponse } from "next/server";
import { z } from "zod";
import { montarCanais } from "@/lib/canais";
import { negociosExemplo } from "@/lib/dados-exemplo";
import { SIGLAS } from "@/lib/estados";
import { leadParaEntrada, negocioParaEntrada } from "@/lib/mapear";
import { verificarLimite } from "@/lib/limite-taxa";
import { exigirSessao } from "@/lib/proteger-rota";
import { clienteServidor } from "@/lib/supabase/servidor";
import {
  CidadeNaoEncontrada,
  OverpassIndisponivel,
  buscarNegociosOSM,
} from "@/lib/osm";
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

/// De onde veio cada negócio, um por um. Duas fontes gratuitas rodam
/// juntas e se misturam no resultado, então a origem não é da busca: é do
/// registro. Dizer a procedência do dado é exigência da Política de
/// Privacidade, não enfeite.
function fonteDe(placeId: string): string {
  if (placeId.startsWith("osm-")) return "osm";
  if (placeId.startsWith("geoapify-")) return "geoapify";
  return "places";
}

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
    entradas: leads.map((l) =>
      negocioParaEntrada(l.negocio, fonteDe(l.negocio.placeId)),
    ),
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

/// O mesmo negócio aparece em nichos parecidos ("estética" e "clínica de
/// estética"). Deduplicar por place_id evita mandar duas mensagens pra
/// mesma pessoa.
function deduplicar(negocios: Negocio[]): Negocio[] {
  const vistos = new Map<string, Negocio>();
  for (const n of negocios)
    if (!vistos.has(n.placeId)) vistos.set(n.placeId, n);
  return [...vistos.values()];
}

export async function POST(request: Request) {
  const sessao = await exigirSessao();
  if (!sessao.ok) return sessao.resposta;

  // Teto por CONTA, não por IP: o IP vem de `x-forwarded-for`, que quem
  // chama controla. Uma pessoa não escapa do limite trocando de rede.
  const limite = verificarLimite(
    `buscar:${sessao.usuarioId}`,
    BUSCAS_POR_HORA,
    3_600_000,
  );
  if (!limite.permitido) {
    return NextResponse.json(
      {
        erro: `Limite de buscas atingido. Tente de novo em ${limite.esperarSegundos}s.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limite.esperarSegundos) },
      },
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
      const tentativas = categorias.flatMap((c) => [
        buscarNegociosOSM(c, cidade, uf),
        buscarNegociosGeoapify(c, cidade, uf),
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
