import { NextResponse } from "next/server";
import { z } from "zod";
import { montarCanais } from "@/lib/canais";
import { diagnosticarSite } from "@/lib/diagnostico";
import { negociosExemplo } from "@/lib/dados-exemplo";
import { SIGLAS } from "@/lib/estados";
import { ipDaRequisicao, verificarLimite } from "@/lib/limite-taxa";
import {
  CidadeNaoEncontrada,
  OverpassIndisponivel,
  buscarNegociosOSM,
} from "@/lib/osm";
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
const DIAGNOSTICOS_SIMULTANEOS = 6;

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

/// O diagnóstico é também o que descobre o @ do Instagram: ele já baixa o
/// HTML do site, e é de lá que o perfil sai (ver src/lib/instagram.ts).
async function montarLeads(negocios: Negocio[]): Promise<Lead[]> {
  const leads: Lead[] = negocios.map((negocio) => ({
    negocio,
    diagnostico: null,
    canais: {},
    anotacao: "",
  }));

  const comSite = leads.filter((l) => l.negocio.site);

  for (let i = 0; i < comSite.length; i += DIAGNOSTICOS_SIMULTANEOS) {
    const lote = comSite.slice(i, i + DIAGNOSTICOS_SIMULTANEOS);
    await Promise.all(
      lote.map(async (lead) => {
        const { diagnostico, instagram } = await diagnosticarSite(
          lead.negocio.placeId,
          lead.negocio.site!,
        );
        lead.diagnostico = diagnostico;
        if (instagram) lead.negocio.instagram = instagram;
      }),
    );
  }

  for (const lead of leads) lead.canais = montarCanais(lead.negocio);
  return leads;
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
  const limite = verificarLimite(
    `buscar:${ipDaRequisicao(request)}`,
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
    return NextResponse.json({
      leads: await montarLeads(negocios),
      origem: "places",
    });
  } catch (e) {
    if (!(e instanceof PlacesSemChave)) {
      const mensagem = e instanceof Error ? e.message : "Falha na busca";
      return NextResponse.json({ erro: mensagem }, { status: 502 });
    }

    // Sem chave do Google, o OpenStreetMap devolve empresas REAIS de graça.
    // Acha bem menos — ver o comentário no topo de src/lib/osm.ts — mas é
    // dado verdadeiro, e vale mais que uma lista inventada.
    try {
      const porNicho = await Promise.all(
        categorias.map((c) => buscarNegociosOSM(c, cidade, uf)),
      );
      const negocios = deduplicar(porNicho.flat()).slice(0, quantidade);
      if (negocios.length > 0) {
        return NextResponse.json({
          leads: await montarLeads(negocios),
          origem: "osm",
        });
      }
    } catch (osmErro) {
      if (
        osmErro instanceof CidadeNaoEncontrada ||
        osmErro instanceof OverpassIndisponivel
      ) {
        return NextResponse.json({ erro: osmErro.message }, { status: 502 });
      }
    }

    // Última opção: dados de demonstração, sempre rotulados como tal.
    const exemplos = deduplicar(
      categorias.flatMap((c) => negociosExemplo(c, cidade, uf)),
    ).slice(0, quantidade);
    return NextResponse.json({
      leads: await montarLeads(exemplos),
      origem: "exemplo",
    });
  }
}
