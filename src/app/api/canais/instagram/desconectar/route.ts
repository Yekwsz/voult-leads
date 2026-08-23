import { NextResponse } from "next/server";

/// Apaga o token local. Isso desliga o canal deste aplicativo, mas NÃO
/// revoga a autorização do lado da Meta — para isso o usuário precisa
/// remover o app em Instagram → Configurações → Apps e sites.
export async function POST() {
  const resposta = NextResponse.json({ ok: true });
  resposta.cookies.delete("ig_token");
  return resposta;
}
