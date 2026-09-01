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
  /// dentro de um painel que já existe.
  formato?: "tela" | "bloco";
};

/// ══════════════════════════════════════════════════════════════
///  A SOBREPOSIÇÃO, NO MEIO E FECHÁVEL
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele: no meio da tela, com o resto desfocado atrás, e um jeito
///  de fechar.
///
///  ═══ FECHAR NÃO CANCELA ═══
///
///  O X esconde a sobreposição; a busca continua rodando por trás, e os
///  leads continuam entrando na lista. É a diferença entre "não quero
///  olhar isto agora" e "para de procurar", e confundir as duas seria
///  jogar fora minutos de varredura por um clique.
///
///  Por isso também não há botão de cancelar aqui: quem quiser parar
///  recarrega a página, e é raro querer.
export function SobreposicaoCarregando({
  titulo,
  detalhe,
  onFechar,
}: {
  titulo?: string;
  detalhe?: string;
  onFechar: () => void;
}) {
  return (
    <div
      // `backdrop-blur` no fundo inteiro: é o que separa a espera do resto
      // sem apagar a tela. A lista continua lá atrás, desfocada, então
      // quem fecha sabe para onde está voltando.
      className="voult-sobreposicao fixed inset-0 z-40 flex items-center justify-center bg-graphite/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-label="Buscando leads"
    >
      {/* O X estava saindo do vidro porque estava ancorado NESTE container,
          e o `Carregando` tem espaçamento próprio em volta: o canto daqui
          fica bem acima e à direita do canto do painel. O deslocamento
          abaixo compensa exatamente esse espaçamento. */}
      <div className="relative w-full max-w-lg">
        {/* Um X, e não a palavra: o painel já tem duas linhas de texto, e
            uma terceira competiria com elas. Laranja no hover porque é a
            cor de ação da marca em todo o resto da ferramenta. */}
        <button
          onClick={onFechar}
          aria-label="Fechar esta tela e continuar a busca em segundo plano"
          title="Fechar. A busca continua rodando."
          className="absolute top-9 right-8 z-10 flex h-9 w-9 items-center justify-center rounded-full text-ink-3 transition-colors duration-[240ms] hover:bg-white/8 hover:text-accent-lit focus-visible:text-accent-lit"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6 L18 18 M18 6 L6 18" />
          </svg>
        </button>
        <Carregando titulo={titulo} detalhe={detalhe} formato="bloco" />
        <p className="mt-3 text-center text-xs text-ink-3">
          Pode fechar. A busca continua rodando e os leads vão aparecendo na
          lista.
        </p>
      </div>
    </div>
  );
}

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
          ? "flex min-h-[85vh] w-full flex-col items-center justify-center px-4 py-6 sm:px-8"
          : "flex w-full flex-col items-center px-4 py-6 sm:px-8"
      }
    >
      {/* ═══════════════════════════════════════════════════════
          O PAINEL, GRANDE
          ═══════════════════════════════════════════════════════

          Ele pediu que ocupasse a tela, e é a decisão certa mesmo fora do
          gosto: a busca leva mais de um minuto, e um cartãozinho no meio
          do vazio faz parecer que travou. Ocupando a área toda, a espera
          vira uma etapa do produto em vez de um buraco nele.

          `glass-d` e não `.painel`: aqui o vidro cabe. O motivo de os
          CARDS não usarem vidro é volume, sessenta `backdrop-filter` na
          mesma tela derrubavam o quadro. Aqui há um só. */}
      <div className="glass-d relative flex w-full flex-col items-center justify-center overflow-hidden rounded-panel px-8 py-14 text-center">
        {/* Um brilho lento por trás da marca, que dá profundidade sem
            mexer em nada: só a luz respira. */}
        <span
          aria-hidden="true"
          className="voult-halo pointer-events-none absolute h-[26rem] w-[26rem] rounded-full"
        />

        <svg
          viewBox={MARK_VIEWBOX}
          className="voult-construindo relative h-28 w-auto sm:h-36"
          fill="none"
          role="presentation"
          aria-hidden="true"
        >
          {/* ═══════════════════════════════════════════════════════
              pathLength="1" É O QUE DESTRAVOU A ANIMAÇÃO
              ═══════════════════════════════════════════════════════

              O contorno de cada lâmina mede 241,4 unidades. Eu tinha
              chutado `stroke-dasharray: 300`, e a conta explica o que ele
              viu: 58,6 unidades de traço vazio, ou seja, um quinto do
              ciclo com a marca parada antes de qualquer coisa aparecer.

              `pathLength="1"` diz ao navegador para tratar o caminho como
              se medisse exatamente 1, seja qual for a geometria. O
              dasharray passa a ser 1, o offset vai de 1 a 0, e o desenho
              começa no primeiro quadro. Some o chute e some a pausa. */}
          <path className="voult-traco" d={MARK_LEFT_PATH} pathLength={1} />
          <path
            className="voult-traco voult-traco-2"
            d={MARK_RIGHT_PATH}
            pathLength={1}
          />
          {/* Depois o preenchimento, que fecha a marca. */}
          <g className="voult-preenchimento">
            <polygon points={MARK_LEFT} />
            <polygon points={MARK_RIGHT} />
          </g>
        </svg>

        <p className="relative mt-10 text-lg font-medium text-off">
          {titulo}
          <span aria-hidden="true" className="voult-reticencias" />
        </p>

        {detalhe && (
          <p className="relative mt-3 max-w-md text-sm leading-relaxed text-ink-2">
            {detalhe}
          </p>
        )}
      </div>
    </div>
  );
}
