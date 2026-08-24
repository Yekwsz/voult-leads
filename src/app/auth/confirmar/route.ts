import { NextResponse } from "next/server";
import { clienteServidor } from "@/lib/supabase/servidor";

/// Retorno do link de confirmação de e-mail e do login com Google.
/// Troca o código de uso único por uma sessão e manda a pessoa para o painel.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");

  const erroProvedor =
    url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (erroProvedor) {
    return NextResponse.redirect(
      new URL(`/entrar?erro=${encodeURIComponent(erroProvedor)}`, url.origin),
    );
  }

  if (!code) {
    return NextResponse.redirect(
      new URL("/entrar?erro=Link+inválido+ou+já+utilizado.", url.origin),
    );
  }

  const supabase = await clienteServidor();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL(`/entrar?erro=${encodeURIComponent(error.message)}`, url.origin),
    );
  }

  return NextResponse.redirect(new URL("/", url.origin));
}
