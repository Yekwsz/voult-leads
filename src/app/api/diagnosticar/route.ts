import { NextResponse } from "next/server";
import { z } from "zod";
import { diagnosticarSite } from "@/lib/diagnostico";
import { verificarLimite } from "@/lib/limite-taxa";
import { exigirSessao } from "@/lib/proteger-rota";
import type { Diagnostico } from "@/lib/tipos";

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
};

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
  const itens: ItemDiagnostico[] = [];

  for (let i = 0; i < negocios.length; i += SIMULTANEOS) {
    const lote = negocios.slice(i, i + SIMULTANEOS);
    itens.push(
      ...(await Promise.all(
        lote.map((n) => diagnosticarSite(n.placeId, n.site)),
      )),
    );
  }

  return NextResponse.json({ itens });
}
