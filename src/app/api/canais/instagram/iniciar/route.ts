import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { lerCredenciais, urlDeAutorizacao } from "@/lib/instagram-oauth";

/// Manda o usuário para a tela de autorização da Meta.
///
/// O `state` aleatório vai junto e fica guardado num cookie httpOnly. No
/// retorno os dois precisam bater — é o que impede alguém de forjar um
/// callback e ligar a SUA sessão a uma conta de Instagram que não é sua.
export async function GET(request: Request) {
  const origem = new URL(request.url).origin;
  const cred = lerCredenciais();

  if (!cred) {
    const motivo = encodeURIComponent(
      "Integração não configurada: faltam INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET e INSTAGRAM_REDIRECT_URI.",
    );
    return NextResponse.redirect(
      new URL(`/?instagram=erro&motivo=${motivo}`, origem),
    );
  }

  const state = randomBytes(32).toString("base64url");
  const resposta = NextResponse.redirect(urlDeAutorizacao(cred, state));

  resposta.cookies.set("ig_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  return resposta;
}
