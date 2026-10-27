import { clienteNavegador } from "@/lib/supabase/navegador";

/// Grava uma mudança de um lead em `leads_premium` e, se o banco recusar,
/// devolve os valores antigos só dos campos que mudaram. Quem chama aplica
/// `mudanca` na tela antes e `desfazer` se `ok` vier falso (voltar a lista
/// inteira apagaria o que mudou em outro card nesse meio tempo). É o mesmo
/// caminho da aba Leads e da aba Ligação.
export async function gravarLeadPremium<T extends { id: string }>(
  lead: T,
  mudanca: Partial<T>,
): Promise<{ ok: true } | { ok: false; desfazer: Partial<T> }> {
  const { error } = await clienteNavegador()
    .from("leads_premium")
    .update(mudanca as never)
    .eq("id", lead.id);
  if (!error) return { ok: true };
  const desfazer = Object.fromEntries(
    Object.keys(mudanca).map((k) => [k, lead[k as keyof T]]),
  ) as Partial<T>;
  return { ok: false, desfazer };
}
