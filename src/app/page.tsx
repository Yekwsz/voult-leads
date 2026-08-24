import { redirect } from "next/navigation";
import { Painel } from "@/components/Painel";
import { carregarPainel } from "@/lib/armazenamento-servidor";
import { usuarioAtual } from "@/lib/supabase/servidor";

/// A verificação acontece no servidor, antes de qualquer HTML sair daqui.
/// Esconder o painel só no navegador seria decoração: quem abrisse as
/// ferramentas de desenvolvedor veria os dados assim mesmo.
///
/// Os leads vêm junto, na mesma passada: são desta conta e de mais
/// nenhuma, e chegam com a página em vez de depois dela.
export default async function Home() {
  const usuario = await usuarioAtual();
  if (!usuario) redirect("/entrar");

  const inicial = await carregarPainel(usuario.id);

  return (
    <Painel
      usuarioId={usuario.id}
      email={usuario.email ?? ""}
      nome={(usuario.user_metadata?.nome as string | undefined) ?? ""}
      inicial={inicial}
    />
  );
}
