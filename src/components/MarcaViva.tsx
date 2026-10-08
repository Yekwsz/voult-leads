import { MARK_LEFT, MARK_LEFT_PATH, MARK_RIGHT, MARK_RIGHT_PATH, MARK_VIEWBOX } from "./VoultMark";

/// ══════════════════════════════════════════════════════════════
///  A MARCA DA BARRA LATERAL, VIVA
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele em 08/10/2026: "o logo da VOULT solto, não tem animação".
///  O V entra como no site: o contorno é riscado, as duas lâminas se
///  encaixam e o laranja preenche. Isso acontece uma vez, ao abrir o app.
///  Depois a marca fica parada (ela não pulsa, ver .voult-traco no CSS) e
///  quem respira é o halo atrás dela, devagar: o app parece ligado sem
///  chamar o olho a cada segundo.
export function MarcaViva({ className = "" }: { className?: string }) {
  return (
    <span className={`relative inline-grid place-items-center ${className}`}>
      <span aria-hidden className="marca-halo absolute -inset-3 rounded-full" />
      <svg viewBox={MARK_VIEWBOX} className="relative h-full w-auto overflow-visible" role="img" aria-label="VOULT">
        <polygon className="marca-preenche" points={MARK_LEFT} />
        <polygon className="marca-preenche marca-preenche-2" points={MARK_RIGHT} />
        <path className="marca-risca" d={MARK_LEFT_PATH} pathLength={1} />
        <path className="marca-risca marca-risca-2" d={MARK_RIGHT_PATH} pathLength={1} />
      </svg>
    </span>
  );
}
