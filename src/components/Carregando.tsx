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
      <div className="relative w-full max-w-lg">
        <button
          onClick={onFechar}
          aria-label="Fechar esta tela e continuar a busca em segundo plano"
          className="absolute top-4 right-4 z-10 rounded-btn px-3 py-1.5 text-sm text-ink-3 transition hover:bg-white/10 hover:text-off"
        >
          Fechar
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
          {/* Primeiro os contornos, riscados. */}
          <path className="voult-traco" d={MARK_LEFT_PATH} />
          <path className="voult-traco voult-traco-2" d={MARK_RIGHT_PATH} />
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
