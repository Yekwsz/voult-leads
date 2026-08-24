"use client";

import {
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
  type MotionValue,
} from "framer-motion";

/**
 * Inclinação a partir da VELOCIDADE do scroll.
 *
 * A página não reage só a onde você parou, reage a quão rápido você
 * rola: os painéis inclinam no sentido do movimento e voltam ao zero
 * quando você para. É o que dá peso ao scroll, e é a assinatura de
 * movimento do GSAP ScrollTrigger e do Motion.
 */
export function useScrollSkew(max = 4): MotionValue<number> {
  const { scrollY } = useScroll();
  const velocity = useVelocity(scrollY);
  const smooth = useSpring(velocity, {
    stiffness: 180,
    damping: 42,
    mass: 0.4,
  });

  return useTransform(smooth, [-2400, 0, 2400], [-max, 0, max], {
    clamp: true,
  });
}

/** Velocidade suavizada crua, para quem precisa do número. */
export function useScrollVelocity(): MotionValue<number> {
  const { scrollY } = useScroll();
  const velocity = useVelocity(scrollY);
  return useSpring(velocity, { stiffness: 180, damping: 42, mass: 0.4 });
}
