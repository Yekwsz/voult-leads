import { Carregando } from "@/components/Carregando";
import { Fundo } from "@/components/Fundo";

/// O que aparece enquanto o servidor monta o painel.
///
/// Não é enfeite: `page.tsx` só devolve HTML depois de conferir a sessão e
/// ler os leads da conta no Supabase. Sem esta tela, esse intervalo é
/// branco, e tela branca em ferramenta de trabalho lê como "quebrou".
///
/// O `Fundo` vem junto de propósito. Sem ele, o carregamento apareceria
/// sobre nada e o painel entraria depois com o fundo todo, fazendo a tela
/// piscar. Com ele, o que muda é só o conteúdo do meio.
export default function Carregamento() {
  return (
    <>
      <Fundo />
      <Carregando
        titulo="Abrindo o painel"
        detalhe="Buscando os leads da sua conta e as suas preferências."
      />
    </>
  );
}
