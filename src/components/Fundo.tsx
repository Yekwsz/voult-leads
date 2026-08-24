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

      <div
        className="absolute -top-56 left-1/3 h-[46rem] w-[46rem] -translate-x-1/2 rounded-full opacity-[0.28] blur-[140px]"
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
