/**
 * Geometria oficial do símbolo VOULT — copiada de voult/src/components/brand/VoultMark.tsx
 * para os dois projetos desenharem exatamente a mesma marca.
 * Duas lâminas espelhadas, corte diagonal no topo, entalhe central e ponta partida na base.
 */
export const MARK_LEFT = "4,3 45,33 47,107 4,40";
export const MARK_RIGHT = "96,3 55,33 53,107 96,40";
export const MARK_VIEWBOX = "0 0 100 110";

/// As mesmas duas lâminas, agora como traçado em vez de área preenchida.
/// É o que permite desenhar o contorno progressivamente, que é a abertura
/// do site (voult/src/components/sections/Hero.tsx): o contorno é riscado
/// e o preenchimento chega depois. Copiado de lá para as duas telas
/// desenharem a mesma marca do mesmo jeito.
export const MARK_LEFT_PATH = "M4 3 L45 33 L47 107 L4 40 Z";
export const MARK_RIGHT_PATH = "M96 3 L55 33 L53 107 L96 40 Z";

export function VoultMark({
  className,
  title,
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      className={`w-auto ${className ?? ""}`}
      fill="currentColor"
      role={title ? "img" : "presentation"}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      shapeRendering="geometricPrecision"
    >
      <polygon points={MARK_LEFT} />
      <polygon points={MARK_RIGHT} />
    </svg>
  );
}
