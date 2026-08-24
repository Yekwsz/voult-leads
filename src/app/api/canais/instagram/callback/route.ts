import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  lerConta,
  lerCredenciais,
  trocarCodigoPorToken,
} from "@/lib/instagram-oauth";

function iguais(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function voltarComErro(origem: string, motivo: string) {
  return NextResponse.redirect(
    new URL(`/?instagram=erro&motivo=${encodeURIComponent(motivo)}`, origem),
  );
}

/// Retorno da Meta. Valida o `state`, troca o código por token e guarda o
/// token num cookie httpOnly — ele nunca chega ao JavaScript da página.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origem = url.origin;

  const erroMeta =
    url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (erroMeta) return voltarComErro(origem, erroMeta);

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state)
    return voltarComErro(origem, "A Meta não devolveu código de autorização.");

  const guardado = (await cookies()).get("ig_state")?.value;
  if (!guardado || !iguais(guardado, state)) {
    return voltarComErro(
      origem,
      "Verificação de segurança falhou. Tente conectar de novo.",
    );
  }

  const cred = lerCredenciais();
  if (!cred)
    return voltarComErro(origem, "Integração não configurada no servidor.");

  try {
    const token = await trocarCodigoPorToken(cred, code);
    // Confirma que o token serve antes de gravar: token que não lê a conta
    // deixaria a interface dizendo "conectado" sobre nada.
    await lerConta(token);

    const resposta = NextResponse.redirect(
      new URL("/?instagram=conectado", origem),
    );
    resposta.cookies.set("ig_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 60,
    });
    resposta.cookies.delete("ig_state");
    return resposta;
  } catch (e) {
    return voltarComErro(
      origem,
      e instanceof Error ? e.message : "Falha ao conectar.",
    );
  }
}
