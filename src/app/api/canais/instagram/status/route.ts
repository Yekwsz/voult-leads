import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { lerConta, lerCredenciais } from "@/lib/instagram-oauth";

/// Diz se a integração está CONFIGURÁVEL (credenciais no ambiente) e, quando
/// há sessão, quem está conectado. O token nunca sai do cookie httpOnly —
/// o navegador recebe só o @ e o nome.
export async function GET() {
  const configurado = lerCredenciais() !== null;
  const token = (await cookies()).get("ig_token")?.value;

  if (!token) return NextResponse.json({ configurado, conta: null });

  try {
    const conta = await lerConta(token);
    return NextResponse.json({ configurado, conta });
  } catch {
    // Token expirado ou revogado do lado da Meta.
    return NextResponse.json({ configurado, conta: null });
  }
}
