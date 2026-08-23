import { NextResponse } from "next/server";
import { z } from "zod";
import { diagnosticarSite } from "@/lib/diagnostico";
import { negociosExemplo } from "@/lib/dados-exemplo";
import { SIGLAS } from "@/lib/estados";
import { ipDaRequisicao, verificarLimite } from "@/lib/limite-taxa";
import { PlacesSemChave, buscarNegocios } from "@/lib/places";
import type { Lead, Negocio } from "@/lib/tipos";

export const maxDuration = 60;

const Entrada = z.object({
  categorias: z.array(z.string().trim().min(2).max(80)).min(1).max(12),
  cidade: z.string().trim().min(2).max(80),
  uf: z.enum(SIGLAS as [string, ...string[]]),
});

/// Places (New) devolve no máximo 20 por página e 3 páginas por consulta.
const MAX_PAGINAS = 3;
const DIAGNOSTICOS_SIMULTANEOS = 6;

async function coletarTodasPaginas(categoria: string, cidade: string): Promise<Negocio[]> {
  const todos: Negocio[] = [];
  let token: string | undefined;

  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const { negocios, proximaPagina } = await buscarNegocios(categoria, cidade, token);
    todos.push(...negocios);
    if (!proximaPagina) break;
    token = proximaPagina;
  }
  return todos;
}

async function diagnosticarEmLotes(negocios: Negocio[]): Promise<Lead[]> {
  const leads: Lead[] = negocios.map((negocio) => ({
    negocio,
    diagnostico: null,
    status: "novo",
    anotacao: "",
    contatadoEm: null,
  }));

  const comSite = leads.filter((l) => l.negocio.site);

  for (let i = 0; i < comSite.length; i += DIAGNOSTICOS_SIMULTANEOS) {
    const lote = comSite.slice(i, i + DIAGNOSTICOS_SIMULTANEOS);
    await Promise.all(
      lote.map(async (lead) => {
        lead.diagnostico = await diagnosticarSite(lead.negocio.placeId, lead.negocio.site!);
      }),
    );
  }

  return leads;
}

/// Cada busca custa dinheiro real na Places API. Sem esse teto, quem
/// descobrir a URL consegue esvaziar a cota do Google em minutos.
const BUSCAS_POR_HORA = 20;

export async function POST(request: Request) {
  const limite = verificarLimite(`buscar:${ipDaRequisicao(request)}`, BUSCAS_POR_HORA, 3_600_000);
  if (!limite.permitido) {
    return NextResponse.json(
      { erro: `Limite de buscas atingido. Tente de novo em ${limite.esperarSegundos}s.` },
      { status: 429, headers: { "Retry-After": String(limite.esperarSegundos) } },
    );
  }

  const corpo = Entrada.safeParse(await request.json().catch(() => null));
  if (!corpo.success) {
    return NextResponse.json({ erro: "Informe nicho, cidade e estado." }, { status: 400 });
  }

  const { categorias, cidade, uf } = corpo.data;
  const local = `${cidade}, ${uf}`;

  /// O mesmo negócio aparece em nichos parecidos ("estética" e "clínica de estética").
  /// Deduplicar por place_id evita mandar duas mensagens pra mesma pessoa.
  function deduplicar(negocios: Negocio[]): Negocio[] {
    const vistos = new Map<string, Negocio>();
    for (const n of negocios) if (!vistos.has(n.placeId)) vistos.set(n.placeId, n);
    return [...vistos.values()];
  }

  try {
    const porNicho = await Promise.all(categorias.map((c) => coletarTodasPaginas(c, local)));
    const leads = await diagnosticarEmLotes(deduplicar(porNicho.flat()));
    return NextResponse.json({ leads, origem: "places" });
  } catch (e) {
    if (e instanceof PlacesSemChave) {
      const exemplos = categorias.flatMap((c) => negociosExemplo(c, cidade, uf));
      const leads = await diagnosticarEmLotes(deduplicar(exemplos));
      return NextResponse.json({ leads, origem: "exemplo" });
    }
    const mensagem = e instanceof Error ? e.message : "Falha na busca";
    return NextResponse.json({ erro: mensagem }, { status: 502 });
  }
}
