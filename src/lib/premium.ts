/// Regras puras da aba Leads Premium, separadas do componente para terem teste.

/// A mensagem tem o lugar do vídeo marcado com [vídeo]: o texto de antes vai
/// primeiro, o vídeo no meio e o fechamento depois, na ordem em que ele manda.
/// Sem a marca, tudo é "antes" e não há fechamento.
export function partesDaMensagem(mensagem: string | null) {
  const [antes, depois = ""] = String(mensagem ?? "").split(/\s*\[vídeo\]\s*/);
  return { antes: antes.trim(), depois: depois.trim() };
}

/// Link que abre o WhatsApp do Pietro já na conversa, com o texto escrito.
/// Só dígitos no número: "(51) 99592-3078" ou "+55 51..." viram o mesmo link.
export function linkWhatsPremium(numero: string | null, texto: string) {
  const n = String(numero ?? "").replace(/\D/g, "");
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}
