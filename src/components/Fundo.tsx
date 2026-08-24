"use client";

import { motion } from "framer-motion";
import { GlassField } from "./ui/GlassField";
import { MARK_LEFT, MARK_RIGHT, MARK_VIEWBOX } from "./VoultMark";
import { EASE_GLASS } from "@/lib/utils";

/// O que existe atrás de tudo.
///
/// Três camadas, do fundo para a frente:
///   1. campo   malha de luz do site (canvas, pintado uma vez só)
///   2. halo    brilho laranja difuso no topo
///   3. marca   o símbolo em escala grande, quase apagado, à direita
///
/// A marca fica em 3,5% de opacidade de propósito: precisa ser sentida,
/// não lida. Acima disso ela compete com o conteúdo e a tela vira pôster.
export function Fundo() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <GlassField spacing={28} cores={3} />

      <div
        className="absolute -top-56 left-1/3 h-[46rem] w-[46rem] -translate-x-1/2 rounded-full opacity-[0.16] blur-[140px]"
        style={{
          background:
            "radial-gradient(circle, var(--accent-lit), transparent 70%)",
        }}
      />

      <div
        className="absolute right-[-8%] bottom-[-12%] h-[38rem] w-[38rem] rounded-full opacity-[0.10] blur-[150px]"
        style={{
          background: "radial-gradient(circle, var(--accent), transparent 72%)",
        }}
      />

      {/* A marca entra devagar e fica. Sem loop: movimento perpétuo atrás
          de painéis com backdrop-filter obriga o navegador a refazer o
          blur a cada quadro, para sempre. */}
      <motion.svg
        viewBox={MARK_VIEWBOX}
        initial={{ opacity: 0, scale: 1.06 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.8, ease: EASE_GLASS }}
        className="absolute top-1/2 right-[-14%] hidden h-[128vh] w-auto -translate-y-1/2 text-off opacity-[0.035] lg:block"
        fill="currentColor"
      >
        <polygon points={MARK_LEFT} />
        <polygon points={MARK_RIGHT} />
      </motion.svg>

      {/* Vinheta: escurece as bordas e empurra o olho para o centro. */}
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
