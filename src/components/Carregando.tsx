import { VoultMark } from "./VoultMark";

/// ══════════════════════════════════════════════════════════════
///  A ESPERA TAMBÉM É A MARCA
/// ══════════════════════════════════════════════════════════════
///
///  A busca leva de 3 a 10 segundos, e antes disto a tela só trocava o
///  texto do botão para "Buscando…". Dez segundos sem nada acontecendo
///  parecem travamento, e quem espera clica de novo.
///
///  As duas lâminas do símbolo pulsam alternadas, uma atrás da outra, e a
///  luz atravessa a marca. É o mesmo símbolo do cabeçalho, não um spinner
///  genérico: a espera passa a ser um momento da marca em vez de um
///  buraco.
///
///  ═══ MOVIMENTO REDUZIDO ═══
///
///  `globals.css` corta animação infinita quando a conta pede movimento
///  reduzido. Se a informação morasse só no movimento, essa pessoa veria
///  uma marca parada e nada mais. Por isso o texto abaixo diz em palavras
///  o que está acontecendo. O movimento é reforço, nunca o único aviso.
type Props = {
  /// O que está acontecendo agora, em uma linha.
  titulo?: string;
  /// Por que demora. Aparece menor, embaixo.
  detalhe?: string;
  /// `tela` ocupa a altura toda, para a página inteira. `bloco` fica
  /// dentro de um painel que já existe, como na tela de busca.
  formato?: "tela" | "bloco";
};

export function Carregando({
  titulo = "Carregando",
  detalhe,
  formato = "tela",
}: Props) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        formato === "tela"
          ? "flex min-h-[70vh] flex-col items-center justify-center px-6 text-center"
          : "flex flex-col items-center px-6 py-10 text-center"
      }
    >
      <div className="voult-carregando relative">
        <VoultMark className="h-14 text-accent-lit" />
        {/* A luz que atravessa. `aria-hidden` porque é decoração pura: o
            que a leitora de tela precisa dizer está no texto abaixo. */}
        <span aria-hidden="true" className="voult-carregando-luz" />
      </div>

      <p className="mt-6 text-sm text-off">
        {titulo}
        <span aria-hidden="true" className="voult-reticencias" />
      </p>

      {detalhe && (
        <p className="mt-2 max-w-sm text-xs leading-relaxed text-ink-3">
          {detalhe}
        </p>
      )}
    </div>
  );
}
