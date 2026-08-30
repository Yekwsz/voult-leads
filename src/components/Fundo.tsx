"use client";

import { GlassField } from "./ui/GlassField";

/// O que existe atrás de tudo.
///
/// Três camadas, do fundo para a frente:
///   1. campo    malha de luz do site (canvas, pintado uma vez só)
///   2. halos    dois brilhos laranja difusos, um em cima e um embaixo
///   3. vinheta  escurece as bordas e empurra o olho para o centro
///
/// Aqui havia também o símbolo VOULT em escala gigante à direita. Saiu por
/// decisão do dono: numa tela de trabalho ele lia como pôster, não como
/// fundo. A marca segue presente onde importa, no cabeçalho e no painel de
/// vidro do topo.
export function Fundo() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <GlassField spacing={28} cores={3} />

      {/* ═══ MALHA, EM CSS E NÃO EM CANVAS ═══
          O GlassField pinta num canvas, e canvas pode não pintar: aba em
          segundo plano, aceleração desligada, navegador economizando
          bateria. Quando isso acontece o fundo some por inteiro e a tela
          fica chapada, que foi a reclamação.

          Esta grade é gradiente puro. Não depende de script, não custa
          quadro de animação, e garante que sempre exista alguma matéria
          atrás do conteúdo. Fica em 3% de branco: some quando você olha
          para o texto e aparece quando você olha para o vazio. */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
          backgroundSize: "72px 72px",
          maskImage:
            "radial-gradient(120% 90% at 50% 0%, black 20%, transparent 75%)",
          WebkitMaskImage:
            "radial-gradient(120% 90% at 50% 0%, black 20%, transparent 75%)",
        }}
      />

      <div
        className="absolute -top-56 left-1/3 h-[46rem] w-[46rem] -translate-x-1/2 rounded-full opacity-[0.42] blur-[140px]"
        style={{
          background:
            "radial-gradient(circle, var(--accent-lit), transparent 70%)",
        }}
      />

      {/* Terceiro halo, à esquerda e na altura do conteúdo. Os outros dois
          ficam no topo e no rodapé, então o meio da página, que é onde a
          lista de leads vive, não tinha cor nenhuma. */}
      <div
        className="absolute top-1/3 left-[-12%] h-[34rem] w-[34rem] rounded-full opacity-[0.10] blur-[160px]"
        style={{
          background:
            "radial-gradient(circle, var(--accent-lit), transparent 70%)",
        }}
      />

      <div
        className="absolute right-[-10%] bottom-[-14%] h-[40rem] w-[40rem] rounded-full opacity-[0.14] blur-[150px]"
        style={{
          background: "radial-gradient(circle, var(--accent), transparent 72%)",
        }}
      />

      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 80% at 50% 0%, transparent 40%, rgba(0,0,0,0.45) 100%)",
        }}
      />
    </div>
  );
}
