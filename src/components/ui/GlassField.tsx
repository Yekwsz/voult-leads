"use client";

import { useEffect, useRef } from "react";
import { deveUsarMovimentoLeve } from "@/lib/motionPolicy";
import { cn } from "@/lib/utils";

type GlassFieldProps = {
  className?: string;
  /** Densidade da malha em px. Menor deixa o campo mais fino. */
  spacing?: number;
  /** Quantos núcleos de luz existem no campo. */
  cores?: number;
};

/**
 * O que existe atrás do vidro.
 *
 * ═══ POR QUE ISTO É DESENHADO UMA VEZ SÓ ═══
 *
 * A primeira versão redesenhava ~2.750 células por quadro, em quatro
 * telas ao mesmo tempo, inclusive fora da viewport. Medido: 25 fps,
 * 62 de 87 quadros perdidos no scroll.
 *
 * Agora a textura é pintada UMA vez e o movimento vem de transform
 * CSS, que roda no compositor e não repinta nada.
 *
 * Regra para quem for mexer aqui: nada de `requestAnimationFrame`
 * redesenhando o canvas. Movimento neste componente é só transform.
 *
 * ═══ O BRILHO QUE SEGUIA O CURSOR FOI REMOVIDO ═══
 *
 * Era um círculo de 600px com gradiente radial, movido por transform,
 * ancorado no ponteiro. Barato de rodar, mas visualmente ele lia como
 * uma mancha clara solta atrás do painel em vez de luz.
 *
 * Nada substituiu: o cursor voltou a ser o nativo. A presença do
 * ponteiro sobre os painéis agora é só o reflexo especular do
 * `GlassCard`, que é local ao card e não uma mancha solta no fundo.
 */
export function GlassField({
  className,
  spacing = 26,
  cores = 3,
}: GlassFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    // Em aparelho de toque o teto do dpr cai para 1.5: um celular com
    // dpr 3 pintaria um canvas com 4x a área de pixels de um dpr 1.5,
    // e esta é uma textura de fundo de baixo contraste onde a diferença
    // não se vê. Economiza memória de GPU, que é o recurso escasso ali.
    const teto = deveUsarMovimentoLeve() ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, teto);

    const desenhar = () => {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (!width || !height) return;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // núcleos fixos, distribuídos de forma estável
      const nucleos = Array.from({ length: cores }, (_, i) => ({
        x: width * (0.2 + 0.3 * ((i * 7) % 3)),
        y: height * (0.15 + 0.28 * ((i * 5) % 3)),
        r: 320 + i * 90,
      }));

      const colunas = Math.ceil(width / spacing) + 1;
      const linhas = Math.ceil(height / spacing) + 1;

      for (let i = 0; i < colunas; i += 1) {
        for (let j = 0; j < linhas; j += 1) {
          const x = i * spacing;
          const y = j * spacing;

          let calor = 0;
          for (const n of nucleos) {
            const dx = x - n.x;
            const dy = y - n.y;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < n.r) calor = Math.max(calor, 1 - d / n.r);
          }

          const suave = calor * calor;

          // Intensidade acima da do site: lá o campo aparece atrás de
          // seções com muito conteúdo, aqui ele é o fundo de uma tela de
          // trabalho e precisa ser percebido sem competir com a leitura.
          if (suave > 0.04) {
            const len = 2 + suave * 5;
            ctx.strokeStyle = `rgba(255,255,255,${0.08 + suave * 0.4})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x - len / 2, y);
            ctx.lineTo(x + len / 2, y);
            ctx.stroke();
          } else {
            ctx.fillStyle = "rgba(255,255,255,0.075)";
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }

      ctx.strokeStyle = "rgba(255,255,255,0.028)";
      ctx.lineWidth = 1;
      const maior = spacing * 8;
      for (let x = 0; x < width; x += maior) {
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, 0);
        ctx.lineTo(Math.round(x) + 0.5, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += maior) {
        ctx.beginPath();
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(width, Math.round(y) + 0.5);
        ctx.stroke();
      }
    };

    desenhar();

    const observer = new ResizeObserver(() => desenhar());
    observer.observe(canvas);

    return () => observer.disconnect();
  }, [spacing, cores]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className,
      )}
    >
      {/* ═══ O DRIFT INFINITO FOI REMOVIDO ═══
       *
       * Aqui havia `animate-field-drift`: 40s em loop, transform, quatro
       * seções ao mesmo tempo. "Transform é composto, logo é barato" vale
       * para um elemento isolado — mas este canvas fica ATRÁS dos painéis
       * com `backdrop-filter: blur(10px)`.
       *
       * Backdrop-filter amostra o que está atrás. Se o que está atrás se
       * move, cada painel tem que refazer o blur. Naquele arranjo o site
       * pagava re-blur de todos os painéis de vidro, 60 vezes por segundo,
       * PARA SEMPRE — inclusive com a página parada e ninguém olhando.
       * Num computador fraco isso sozinho come o orçamento de quadro.
       *
       * O movimento que valia a pena (o parallax do campo conforme o
       * scroll) continua, e esse só roda quando há scroll de verdade.
       */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
