import { NextResponse } from "next/server";
import { z } from "zod";
import { diagnosticarSite } from "@/lib/diagnostico";
import type { Diagnostico } from "@/lib/tipos";

export const maxDuration = 60;

const Entrada = z.object({
  negocios: z
    .array(z.object({ placeId: z.string().min(1), site: z.string().min(3) }))
    .min(1)
    .max(60),
});

const SIMULTANEOS = 6;

export async function POST(request: Request) {
  const corpo = Entrada.safeParse(await request.json());
  if (!corpo.success) {
    return NextResponse.json({ erro: "Nada para diagnosticar." }, { status: 400 });
  }

  const { negocios } = corpo.data;
  const diagnosticos: Diagnostico[] = [];

  for (let i = 0; i < negocios.length; i += SIMULTANEOS) {
    const lote = negocios.slice(i, i + SIMULTANEOS);
    diagnosticos.push(...(await Promise.all(lote.map((n) => diagnosticarSite(n.placeId, n.site)))));
  }

  return NextResponse.json({ diagnosticos });
}
