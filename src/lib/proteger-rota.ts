import { NextResponse } from "next/server";
import { usuarioAtual } from "./supabase/servidor";

/// ══════════════════════════════════════════════════════════════
///  TODA ROTA DE API PRECISA DISTO
/// ══════════════════════════════════════════════════════════════
///
///  Proteger a PÁGINA não protege a API. `src/app/page.tsx` redireciona
///  quem não tem sessão para /entrar, mas isso vale só para o HTML: as
///  rotas em /api continuam alcançáveis por qualquer um que saiba a URL.
///
///  O que ficou aberto até isto existir:
///  - /api/buscar        consumia a cota da Geoapify (3.000/dia) e, quando
///                       o Google Places estiver pago, o dinheiro do dono
///  - /api/diagnosticar  fazia o servidor buscar URLs escolhidas por quem
///                       chamasse; mesmo com a proteção anti-SSRF, servia
///                       de varredor para terceiros usando o IP daqui
///
///  Limitar por IP não substitui isto: `x-forwarded-for` é forjável, e o
///  teto por IP só atrasa quem troca de IP.
export async function exigirSessao(): Promise<
  { ok: true; usuarioId: string } | { ok: false; resposta: NextResponse }
> {
  const usuario = await usuarioAtual();

  if (!usuario) {
    return {
      ok: false,
      resposta: NextResponse.json(
        { erro: "Faça login para usar esta função." },
        { status: 401 },
      ),
    };
  }

  return { ok: true, usuarioId: usuario.id };
}
