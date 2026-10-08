import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/// ══════════════════════════════════════════════════════════════
///  NO NEXT 16 ISTO SE CHAMA PROXY, NÃO MIDDLEWARE
/// ══════════════════════════════════════════════════════════════
///
///  A documentação do Supabase manda criar `middleware.ts`. A partir do
///  Next 16 o arquivo passou a se chamar `proxy.ts` — mesma função, nome
///  novo. Um `middleware.ts` aqui seria simplesmente ignorado, em silêncio,
///  e a sessão expiraria sem renovar. O sintoma seria o usuário caindo para
///  a tela de login sozinho, sem erro nenhum no console.
///
///  O que este arquivo faz: renova o token de acesso antes de a página
///  renderizar. Server Components não podem escrever cookies, então sem
///  isto o token nunca se renovaria.
export async function proxy(request: NextRequest) {
  // A prévia com dados fictícios (src/app/previa) só existe em desenvolvimento.
  // A página já chama notFound(), mas o loading.tsx faz a resposta sair com
  // status 200 antes disso; aqui o 404 é de verdade e a página nem roda.
  if (request.nextUrl.pathname.startsWith("/previa") && process.env.NODE_ENV !== "development") {
    return new NextResponse(null, { status: 404 });
  }

  let resposta = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(aDefinir) {
          for (const { name, value } of aDefinir) {
            request.cookies.set(name, value);
          }
          resposta = NextResponse.next({ request });
          for (const { name, value, options } of aDefinir) {
            resposta.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Não remover: é esta chamada que dispara a renovação do token.
  // Também não colocar nada entre ela e o `return` — código no meio pode
  // fazer a sessão renovada não chegar ao navegador.
  await supabase.auth.getUser();

  return resposta;
}

export const config = {
  matcher: [
    /// Tudo, menos arquivos estáticos e imagens. O `_next/static` e afins
    /// não têm sessão para renovar e cada passagem custa latência.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)",
  ],
};
