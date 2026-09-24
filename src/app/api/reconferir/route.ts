import { NextResponse } from "next/server";
import { z } from "zod";
import { diagnosticarSite } from "@/lib/diagnostico";
import { classificarEnderecoSite } from "@/lib/endereco-site";
import { verificarLimite } from "@/lib/limite-taxa";
import { diagnosticoParaEntrada } from "@/lib/mapear";
import { exigirSessao } from "@/lib/proteger-rota";
import { situacaoDoSite } from "@/lib/retorno";
import { clienteServidor } from "@/lib/supabase/servidor";

/// ══════════════════════════════════════════════════════════════
///  CONFERIR O SITE NA HORA DO RETORNO
/// ══════════════════════════════════════════════════════════════
///
///  O retorno diz "testei de novo hoje", então o site precisa ser testado
///  hoje, e não lido de um diagnóstico de semanas atrás. Ver "TESTEI DE
///  NOVO HOJE" em `src/lib/retorno.ts`.
///
///  O navegador manda só o identificador do negócio: o endereço sai do
///  banco, para esta rota não virar um jeito de fazer o servidor abrir
///  qualquer URL. E o resultado fica gravado, o que atualiza o card.

export const maxDuration = 30;

/// Um retorno aberto por vez. Cento e vinte por hora é bem mais que uma
/// manhã de retornos, e ainda segura quem clicasse sem parar.
const CONFERENCIAS_POR_HORA = 120;

/// O modal espera por isto: site que não responde em 8 segundos conta
/// como "não abriu", e a pessoa na tela não fica esperando mais que isso.
const LIMITE_MS = 8_000;

const Entrada = z.object({ placeId: z.string().min(1).max(200) });

export async function POST(request: Request) {
  const sessao = await exigirSessao();
  if (!sessao.ok) return sessao.resposta;

  const limite = verificarLimite(
    `reconferir:${sessao.usuarioId}`,
    CONFERENCIAS_POR_HORA,
    3_600_000,
  );
  if (!limite.permitido) {
    return NextResponse.json(
      { erro: `Limite atingido. Tente de novo em ${limite.esperarSegundos}s.` },
      { status: 429, headers: { "Retry-After": String(limite.esperarSegundos) } },
    );
  }

  const corpo = Entrada.safeParse(await request.json().catch(() => null));
  if (!corpo.success) {
    return NextResponse.json({ erro: "Lead não informado." }, { status: 400 });
  }
  const { placeId } = corpo.data;

  const supabase = await clienteServidor();
  const { data: negocio } = await supabase
    .from("negocios")
    .select("site")
    .eq("place_id", placeId)
    .maybeSingle();
  const site = (negocio as { site: string | null } | null)?.site ?? null;
  if (!site) return NextResponse.json({ verificacao: null });

  const r = await diagnosticarSite(placeId, site, LIMITE_MS);

  // Só acrescenta um diagnóstico e só preenche contato que veio com valor
  // (ver `registrar_diagnosticos`). Se falhar, a conferência vale do mesmo
  // jeito para a mensagem.
  const { error } = await supabase.rpc("registrar_diagnosticos", {
    entradas: [
      diagnosticoParaEntrada(
        r.diagnostico,
        r.instagram,
        r.email,
        r.telefone,
        r.telefoneOrigem,
      ),
    ],
  });
  if (error) console.warn("Conferência não salva:", error.message);

  const situacao = situacaoDoSite(r.diagnostico);
  return NextResponse.json({
    verificacao: situacao
      ? { situacao, host: classificarEnderecoSite(site)?.host ?? null }
      : null,
    diagnostico: r.diagnostico,
  });
}
