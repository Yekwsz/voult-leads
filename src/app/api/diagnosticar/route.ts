import { NextResponse } from "next/server";
import { z } from "zod";
import { diagnosticarSite } from "@/lib/diagnostico";
import { verificarLimite } from "@/lib/limite-taxa";
import { diagnosticoParaEntrada, paraDiagnostico } from "@/lib/mapear";
import { ERRO_DOMINIO } from "@/lib/motivo";
import type { LinhaDiagnostico } from "@/lib/mapear";
import { exigirSessao } from "@/lib/proteger-rota";
import { clienteServidor } from "@/lib/supabase/servidor";
import type { Diagnostico, OrigemTelefone } from "@/lib/tipos";

export const maxDuration = 60;

const Entrada = z.object({
  negocios: z
    .array(z.object({ placeId: z.string().min(1), site: z.string().min(3) }))
    .min(1)
    .max(60),
});

const SIMULTANEOS = 6;

/// Esta rota faz o servidor buscar URLs escolhidas por quem chama. Mesmo com a
/// proteção anti-SSRF, sem teto ela vira ferramenta de varredura para terceiros.
const LOTES_POR_HORA = 30;

export type ItemDiagnostico = {
  diagnostico: Diagnostico;
  instagram: string | null;
  /// O endereço que a empresa publicou no site dela. Ver src/lib/email.ts
  /// para o que é aceito e o que é descartado.
  email: string | null;
  /// O telefone publicado no site, para os leads que a fonte da busca
  /// trouxe sem número. Ver `extrairTelefone` em src/lib/whatsapp.ts.
  telefone: string | null;
  telefoneOrigem: OrigemTelefone | null;
};

/// Trinta dias é o prazo do brief. Site de negócio local muda pouco, e
/// medição de duas semanas atrás continua servindo de gancho de venda.
const VALIDADE_DIAS = 30;

/// ═══════════════════════════════════════════════════════════════
///  FALHA GUARDADA VALE UM DIA, NÃO TRINTA
/// ═══════════════════════════════════════════════════════════════
///
///  Em 24/09/2026 a Banana Verde, que abre em 2,2 s, estourou o prazo
///  duas vezes em umas cinquenta leituras: a rede sumiu por alguns
///  segundos. Guardada por 30 dias, uma trava dessas vira "site fora do
///  ar" no card e na mensagem durante um mês. Das 17 falhas guardadas
///  naquele dia, uma (oirs.com.br) já abria normalmente.
///
///  Site que abriu continua valendo 30 dias. Falha vale um dia e depois é
///  medida de novo. Domínio que não existe é resposta do DNS, não da
///  rede, e vale os 30 dias.
const VALIDADE_FALHA_MS = 24 * 60 * 60 * 1000;

function aindaVale(d: LinhaDiagnostico): boolean {
  if (d.alcancavel || d.erro === ERRO_DOMINIO) return true;
  return Date.now() - Date.parse(d.rodado_em) < VALIDADE_FALHA_MS;
}

/// Busca no cache global o que já foi medido e ainda vale, devolvido no
/// mesmo formato que `diagnosticarSite` produz.
///
/// Falha aqui não é erro: significa medir de novo, que é o comportamento
/// de antes. Por isso o catch devolve um mapa vazio em vez de propagar.
async function lerDiagnosticosRecentes(
  placeIds: string[],
): Promise<Map<string, ItemDiagnostico>> {
  const guardados = new Map<string, ItemDiagnostico>();
  if (placeIds.length === 0) return guardados;

  try {
    const supabase = await clienteServidor();

    const { data: negocios } = await supabase
      .from("negocios")
      .select("id, place_id, instagram, email, telefone, telefone_origem")
      .in("place_id", placeIds);

    const linhas = (negocios ?? []) as {
      id: string;
      place_id: string;
      instagram: string | null;
      email: string | null;
      telefone: string | null;
      telefone_origem: OrigemTelefone | null;
    }[];
    if (linhas.length === 0) return guardados;

    const limite = new Date(
      Date.now() - VALIDADE_DIAS * 24 * 60 * 60 * 1000,
    ).toISOString();

    const { data: diagnosticos } = await supabase
      .from("diagnosticos_recentes")
      .select(
        `negocio_id, alcancavel, tempo_carregamento_ms, tem_viewport,
         tem_whatsapp, tem_title, tem_meta_description, tem_https, erro,
         rodado_em`,
      )
      .in(
        "negocio_id",
        linhas.map((l) => l.id),
      )
      .gte("rodado_em", limite);

    const porNegocio = new Map(linhas.map((l) => [l.id, l]));

    for (const d of (diagnosticos ?? []) as unknown as LinhaDiagnostico[]) {
      const negocio = porNegocio.get(d.negocio_id);
      if (!negocio || !aindaVale(d)) continue;

      guardados.set(negocio.place_id, {
        diagnostico: paraDiagnostico(d, negocio.place_id),
        instagram: negocio.instagram,
        email: negocio.email,
        telefone: negocio.telefone,
        telefoneOrigem: negocio.telefone_origem,
      });
    }
  } catch (e) {
    console.warn("Não consegui ler o cache de diagnóstico:", e);
  }

  return guardados;
}

export async function POST(request: Request) {
  const sessao = await exigirSessao();
  if (!sessao.ok) return sessao.resposta;

  // Teto por CONTA. Esta rota faz o servidor buscar URLs escolhidas por
  // quem chama: sem sessão, era varredor de terceiros usando o IP daqui.
  const limite = verificarLimite(
    `diagnosticar:${sessao.usuarioId}`,
    LOTES_POR_HORA,
    3_600_000,
  );
  if (!limite.permitido) {
    return NextResponse.json(
      {
        erro: `Limite de diagnósticos atingido. Tente de novo em ${limite.esperarSegundos}s.`,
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
      { erro: "Nada para diagnosticar." },
      { status: 400 },
    );
  }

  const { negocios } = corpo.data;

  // ═══════════════════════════════════════════════════════════
  //  MEDIÇÃO DE MENOS DE 30 DIAS NÃO SE REFAZ
  // ═══════════════════════════════════════════════════════════
  //
  //  Site não muda de um dia para o outro. Reabrir o mesmo site a cada
  //  busca custa três coisas: segundos de espera para quem está olhando a
  //  tela, banda de quem hospeda o site do lead, e, quando a Places API
  //  estiver ligada, a franquia mensal.
  //
  //  O diagnóstico é cache GLOBAL: se outro usuário já mediu aquele site
  //  esta semana, esta busca aproveita. É isso que faz o custo por cliente
  //  cair conforme a base cresce, em vez de subir.
  const guardados = await lerDiagnosticosRecentes(
    negocios.map((n) => n.placeId),
  );

  const aMedir = negocios.filter((n) => !guardados.has(n.placeId));
  const itens: ItemDiagnostico[] = [...guardados.values()];

  for (let i = 0; i < aMedir.length; i += SIMULTANEOS) {
    const lote = aMedir.slice(i, i + SIMULTANEOS);
    itens.push(
      ...(await Promise.all(
        lote.map((n) => diagnosticarSite(n.placeId, n.site)),
      )),
    );
  }

  // ═══════════════════════════════════════════════════════════
  //  O DIAGNÓSTICO É DO NEGÓCIO, NÃO DO USUÁRIO
  // ═══════════════════════════════════════════════════════════
  //
  //  Abrir o site de uma empresa custa segundos e banda. Guardado no
  //  cache global, esse custo é pago uma vez para todo mundo. O @ do
  //  Instagram vai junto porque quem o encontra é justamente esta rota,
  //  lendo o site que a empresa publicou.
  //
  //  Falha aqui não derruba a resposta: o diagnóstico já está pronto, e a
  //  tela precisa dele mais do que o banco.
  try {
    const supabase = await clienteServidor();
    const { error } = await supabase.rpc("registrar_diagnosticos", {
      entradas: itens
        .filter((item) => !guardados.has(item.diagnostico.placeId))
        .map((item) =>
        diagnosticoParaEntrada(
          item.diagnostico,
          item.instagram,
          item.email,
          item.telefone,
          item.telefoneOrigem,
        ),
      ),
    });
    if (error) {
      console.warn("Não consegui gravar o diagnóstico:", error.message);
    }
  } catch (e) {
    console.warn("Não consegui gravar o diagnóstico:", e);
  }

  return NextResponse.json({ itens });
}
