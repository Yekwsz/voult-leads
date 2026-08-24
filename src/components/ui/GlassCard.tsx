"use client";

import { useRef, type ReactNode } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { useReducedMotionSafe } from "@/lib/useReducedMotionSafe";
import { cn, TILT } from "@/lib/utils";

type GlassCardProps = {
  children: ReactNode;
  className?: string;
  tone?: "dark" | "light";
  /** Inclinação 3D máxima em graus. 0 desliga. */
  tilt?: number;
  /** Reflexo especular que segue o ponteiro. */
  specular?: boolean;
};

/** Lado do quadrado que carrega o gradiente do reflexo, em px. */
const LADO_BRILHO = 360;

/**
 * Painel de vidro.
 *
 * O reflexo que segue o cursor é BRANCO e apertado, não um halo
 * colorido: luz batendo numa superfície, não degradê decorativo.
 *
 * ═══ POR QUE O BRILHO É MOVIDO POR TRANSFORM ═══
 *
 * A versão anterior montava a string do gradiente a cada quadro:
 *
 *   useMotionTemplate`radial-gradient(180px circle at ${gx} ${gy}, ...)`
 *
 * Isso reescrevia a propriedade `background` do elemento 60 vezes por
 * segundo. `background` não é composto — é PINTADO. Ou seja, o navegador
 * regenerava um gradiente radial e repintava a área inteira do card a
 * cada quadro, em cada card sob o cursor, e ainda com `mix-blend` em
 * cima. Num computador fraco é exatamente o tipo de coisa que derruba o
 * hover de 60 para 25 fps.
 *
 * Agora o gradiente é ESTÁTICO num quadrado de 360px e só a posição
 * dele muda, via `x`/`y` — que o framer-motion escreve como `transform`
 * e o compositor resolve sem repintar nada.
 */
export function GlassCard({
  children,
  className,
  tone = "dark",
  tilt = TILT,
  specular = true,
}: GlassCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionSafe();

  // Normalizados (-0.5 … 0.5), usados pela inclinação.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  // Em pixels, relativos ao card, usados pelo brilho.
  const gx = useMotionValue(0);
  const gy = useMotionValue(0);
  const active = useMotionValue(0);

  const spring = { stiffness: 170, damping: 22, mass: 0.7 };
  const rotateX = useSpring(
    useTransform(py, [-0.5, 0.5], [tilt, -tilt]),
    spring,
  );
  const rotateY = useSpring(
    useTransform(px, [-0.5, 0.5], [-tilt, tilt]),
    spring,
  );
  const glowOpacity = useSpring(active, { stiffness: 150, damping: 26 });

  const onMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduce || event.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();

    const localX = event.clientX - r.left;
    const localY = event.clientY - r.top;

    px.set(localX / r.width - 0.5);
    py.set(localY / r.height - 0.5);
    gx.set(localX - LADO_BRILHO / 2);
    gy.set(localY - LADO_BRILHO / 2);
    active.set(1);
  };

  const onLeave = () => {
    px.set(0);
    py.set(0);
    active.set(0);
  };

  const interactive = !reduce && tilt > 0;

  return (
    <motion.div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={
        interactive
          ? { rotateX, rotateY, transformPerspective: 1000 }
          : undefined
      }
      className={cn(
        // `overflow-hidden` recorta a varredura especular do hover ao
        // retângulo arredondado do card. Sem isso a faixa de luz nasce
        // em `left: -45%` e viaja até `340%`, ou seja, aparece FORA do
        // card — passando por cima do texto do card vizinho. Agora
        // também é o que segura o quadrado de 360px do brilho dentro
        // das bordas.
        "group glass glass-fringe overflow-hidden rounded-[20px]",
        tone === "dark" ? "glass-d" : "glass-l",
        className,
      )}
    >
      <span className="sheen-sweep" aria-hidden="true" />

      {specular && !reduce && (
        <motion.span
          aria-hidden="true"
          style={{
            x: gx,
            y: gy,
            width: LADO_BRILHO,
            height: LADO_BRILHO,
            opacity: glowOpacity,
            // Gradiente FIXO: montado uma vez, nunca reescrito.
            background: `radial-gradient(circle, ${
              tone === "dark"
                ? "rgba(255,255,255,.10)"
                : "rgba(255,255,255,.85)"
            }, transparent 62%)`,
          }}
          className="pointer-events-none absolute left-0 top-0 z-0 mix-blend-soft-light"
        />
      )}

      <div className="relative flex h-full flex-col">{children}</div>
    </motion.div>
  );
}
