import {
  MARK_LEFT,
  MARK_LEFT_PATH,
  MARK_RIGHT,
  MARK_RIGHT_PATH,
  MARK_VIEWBOX,
} from "./VoultMark";

/// ══════════════════════════════════════════════════════════════
///  A MESMA ABERTURA DO SITE, EM LAÇO
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele em 2026-09-01, com a referência na mão: a marca sendo
///  construída, como acontece ao abrir voult.net.br, repetindo enquanto a
///  busca roda, dentro de um painel no meio da tela.
///
///  A abertura do site está em `voult/src/components/sections/Hero.tsx`, e
///  é em dois tempos: o contorno das duas lâminas é riscado
///  progressivamente (`pathLength` de 0 a 1, a segunda com atraso), e só
///  então o preenchimento aparece. Aqui é o mesmo desenho e a mesma ordem,
///  em CSS puro e em laço.
///
///  ═══ POR QUE CSS E NÃO FRAMER-MOTION ═══
///
///  Esta tela precisa funcionar em `app/loading.tsx`, que é componente de
///  servidor: ele aparece ANTES de o JavaScript da página carregar, que é
///  justamente o momento em que a espera acontece. Animação em CSS roda
///  ali; animação em biblioteca não.
///
///  ═══ MOVIMENTO REDUZIDO ═══
///
///  `globals.css` corta animação infinita quando a conta pede movimento
///  reduzido. Por isso o texto abaixo diz em palavras o que está
///  acontecendo, e a marca fica parada e inteira. O movimento é reforço,
///  nunca o único aviso.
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
          ? "flex min-h-[70vh] flex-col items-center justify-center px-6"
          : "flex flex-col items-center px-6 py-8"
      }
    >
      {/* O quadrado no meio da tela. `.painel` é a mesma superfície dos
          cards, então a espera não parece de outro produto. */}
      <div className="painel flex w-full max-w-sm flex-col items-center px-8 py-10 text-center">
        <svg
          viewBox={MARK_VIEWBOX}
          className="voult-construindo h-16 w-auto"
          fill="none"
          role="presentation"
          aria-hidden="true"
        >
          {/* Primeiro os contornos, riscados. */}
          <path className="voult-traco" d={MARK_LEFT_PATH} />
          <path className="voult-traco voult-traco-2" d={MARK_RIGHT_PATH} />
          {/* Depois o preenchimento, que fecha a marca. */}
          <g className="voult-preenchimento">
            <polygon points={MARK_LEFT} />
            <polygon points={MARK_RIGHT} />
          </g>
        </svg>

        <p className="mt-6 text-sm text-off">
          {titulo}
          <span aria-hidden="true" className="voult-reticencias" />
        </p>

        {detalhe && (
          <p className="mt-2 text-xs leading-relaxed text-ink-3">{detalhe}</p>
        )}
      </div>
    </div>
  );
}
