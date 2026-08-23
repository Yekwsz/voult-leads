/**
 * ══════════════════════════════════════════════════════════════
 *  POLÍTICA DE MOVIMENTO DO SITE
 * ══════════════════════════════════════════════════════════════
 *
 *  DECISÃO DO DONO DO PROJETO (2026-08-04): o site NÃO respeita
 *  `prefers-reduced-motion`. O movimento completo roda para todos.
 *
 *  Por que isso está num arquivo só, e não espalhado:
 *  a preferência era lida em CINCO lugares independentes — este hook,
 *  `useLenis`, `GlassField`, `Capabilities` e um bloco `@media` no
 *  `globals.css`. Mexer em um e esquecer os outros produzia estados
 *  incoerentes (foi o que aconteceu com a barra de capacidades: o CSS
 *  a deixava andando devagar e o JS a congelava com `playbackRate = 0`).
 *
 *  O CUSTO, registrado de propósito para quem vier depois:
 *  quem liga movimento reduzido normalmente tem enxaqueca, epilepsia
 *  fotossensível ou sensibilidade vestibular. Para essas pessoas o
 *  parallax, o tilt e o giro passam a rodar sem pedir licença. No
 *  Windows a preferência também liga sozinha quando Acessibilidade >
 *  Efeitos visuais > Efeitos de animação está desligado, então isso
 *  alcança mais gente do que parece.
 *
 *  PARA REVERTER: troque a constante abaixo para `true` e descomente o
 *  bloco `@media (prefers-reduced-motion: reduce)` no fim de
 *  `src/app/globals.css`. Nada mais precisa mudar.
 */
/* Anotado como `boolean` de propósito: sem isso o TypeScript infere o
   tipo literal `false` e passa a considerar inalcançável todo o código
   depois dos guards, o que atrapalha na hora de reverter. */
export const RESPEITA_MOVIMENTO_REDUZIDO: boolean = false;

/**
 * Leitura da preferência já filtrada pela política acima.
 *
 * Use SEMPRE esta função em vez de chamar `matchMedia` na mão — é o que
 * garante que os cinco pontos continuem concordando entre si.
 * Fora do navegador devolve `false`.
 */
export function prefereMovimentoReduzido(): boolean {
  if (!RESPEITA_MOVIMENTO_REDUZIDO) return false;
  if (typeof window === "undefined") return false;

  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * ══════════════════════════════════════════════════════════════
 *  MODO LEVE — o que roda em celular
 * ══════════════════════════════════════════════════════════════
 *
 *  Existe UM caminho de movimento enxuto no site, e ele já estava
 *  escrito: era o caminho do movimento reduzido. Ele desliga
 *  exatamente o que custa caro — parallax, tilt 3D, `filter: blur()`
 *  animado, `clip-path` animado, contagem numérica — e mantém o que é
 *  de graça: opacidade e um deslocamento curto.
 *
 *  Em vez de inventar um segundo caminho "mobile" (e ter dois
 *  conjuntos de variantes para manter em sincronia, que é a receita do
 *  bug de propriedade órfã), aparelho de toque entra NESSE caminho.
 *
 *  Por que todo aparelho de toque e não só os fracos: em celular o
 *  scroll-linked animation é o pior gargalo que existe, e o iOS nem
 *  entrega evento de scroll durante o embalo do dedo. Um iPhone topo
 *  de linha aguentaria o parallax; um Android de entrada não. Como o
 *  pedido foi "fluido em QUALQUER celular", a régua é o tipo de
 *  ponteiro, que é determinístico — e não um palpite de potência.
 *
 *  `backdrop-filter` já era desligado abaixo de 768px no globals.css,
 *  então o vidro pesado nunca chegou ao celular. Isto fecha o resto.
 */
export function deveUsarMovimentoLeve(): boolean {
  if (typeof window === "undefined") return false;

  if (prefereMovimentoReduzido()) return true;

  return window.matchMedia("(pointer: coarse)").matches;
}
