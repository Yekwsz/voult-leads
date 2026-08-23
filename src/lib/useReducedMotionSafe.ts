"use client";

import { useEffect, useState } from "react";
import { deveUsarMovimentoLeve } from "@/lib/motionPolicy";

/**
 * ═══ POR QUE ESTE HOOK EXISTE ═══
 *
 * Ele responde uma pergunta só: **este aparelho deve rodar o movimento
 * enxuto?** Hoje isso acontece em duas situações, definidas em
 * `motionPolicy.ts`: aparelho de toque (qualquer celular ou tablet) e,
 * se a política voltar a respeitá-la, a preferência de movimento
 * reduzido do sistema.
 *
 * O nome ficou histórico — quando nasceu, só tratava
 * `prefers-reduced-motion`. Os treze pontos de chamada leem o resultado
 * como `reduce`, e o significado prático é o mesmo: sem parallax, sem
 * tilt 3D, sem `filter: blur()` animado, sem `clip-path` animado.
 *
 * ═══ POR QUE COMEÇA `false`, SEMPRE ═══
 *
 * O valor decide o `initial` das animações, e `initial` virava atributo
 * `style` no HTML estático. Ramificar já na primeira renderização fazia
 * o servidor mandar
 *   style="opacity:0; transform:translateY(24px); filter:blur(6px)"
 * e o cliente esperar
 *   style="opacity:0; transform:translateY(10px)"
 * O React descartava TODO o HTML recebido e redesenhava a página no
 * cliente — erros #418 e #423, tela branca no meio.
 *
 * Então o valor real só entra depois de montar. Consequência que já
 * cobrou caro duas vezes: as variantes DEVEM declarar o mesmo conjunto
 * de propriedades nos dois caminhos, senão `filter`, `clip-path` e `x`
 * escritos no HTML ficam órfãos quando o valor vira `true`. Ver o
 * `NEUTRO` no `Reveal.tsx`.
 *
 * Regra: dentro de componente, nunca chame `matchMedia` na mão. Use
 * este hook, ou `prefereMovimentoReduzido`/`deveUsarMovimentoLeve` fora
 * do React.
 */
export function useReducedMotionSafe(): boolean {
  const [leve, setLeve] = useState(false);

  useEffect(() => {
    const avaliar = () => setLeve(deveUsarMovimentoLeve());
    avaliar();

    // Reavalia quando o ponteiro muda de natureza (tablet que ganha
    // mouse, DevTools entrando em modo dispositivo) ou quando a
    // preferência do sistema é alterada com a página aberta.
    const consultas = [
      window.matchMedia("(pointer: coarse)"),
      window.matchMedia("(prefers-reduced-motion: reduce)"),
    ];

    for (const q of consultas) q.addEventListener("change", avaliar);
    return () => {
      for (const q of consultas) q.removeEventListener("change", avaliar);
    };
  }, []);

  return leve;
}
