import { redirect } from "next/navigation";
import { Painel } from "@/components/Painel";
import { usuarioAtual } from "@/lib/supabase/servidor";

/// A verificação acontece no servidor, antes de qualquer HTML sair daqui.
/// Esconder o painel só no navegador seria decoração: quem abrisse as
/// ferramentas de desenvolvedor veria os dados assim mesmo.
export default async function Home() {
  const usuario = await usuarioAtual();
  if (!usuario) redirect("/entrar");

  return (
    <Painel
      email={usuario.email ?? ""}
      nome={(usuario.user_metadata?.nome as string | undefined) ?? ""}
    />
  );
}
