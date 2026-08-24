import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/// Cliente para Server Components e Route Handlers.
///
/// O `try/catch` no `setAll` não é preguiça: Server Components não podem
/// escrever cookies. Quando a chamada vem de um deles, a gravação falha e é
/// ignorada — quem renova a sessão de verdade é o `src/proxy.ts`, que roda
/// antes e tem permissão para escrever.
export async function clienteServidor() {
  const armazem = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return armazem.getAll();
        },
        setAll(aDefinir) {
          try {
            for (const { name, value, options } of aDefinir) {
              armazem.set(name, value, options);
            }
          } catch {
            // Server Component: o proxy já cuidou disso.
          }
        },
      },
    },
  );
}

/// Quem está logado, segundo o servidor.
///
/// Sempre `getUser()`, nunca `getSession()`: a sessão vem do cookie, que o
/// navegador controla e pode ser forjado. `getUser()` valida o token contra
/// o Supabase antes de responder.
export async function usuarioAtual() {
  const supabase = await clienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
