import { createBrowserClient } from "@supabase/ssr";

/// Cliente do lado do navegador. Usa a chave publicável, que é pública de
/// propósito: tudo que ela consegue ler ou escrever é o que as políticas de
/// Row Level Security permitirem. É por isso que RLS está ligada em toda
/// tabela com dono — sem ela, a chave publicável seria acesso irrestrito.
export function clienteNavegador() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
