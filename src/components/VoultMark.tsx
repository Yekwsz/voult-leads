/**
 * Geometria oficial do símbolo VOULT — copiada de voult/src/components/brand/VoultMark.tsx
 * para os dois projetos desenharem exatamente a mesma marca.
 * Duas lâminas espelhadas, corte diagonal no topo, entalhe central e ponta partida na base.
 */
export const MARK_LEFT = "4,3 45,33 47,107 4,40";
export const MARK_RIGHT = "96,3 55,33 53,107 96,40";
export const MARK_VIEWBOX = "0 0 100 110";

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
