"use client";

import type { MouseEventHandler, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "glassDark" | "glassLight";
type Size = "md" | "lg";

const base =
  "group relative inline-flex select-none items-center justify-center gap-2 overflow-hidden rounded-btn font-medium " +
  "transition-[background-color,color,border-color,box-shadow] duration-[280ms] ease-glass " +
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-lit";

const variants: Record<Variant, string> = {
  primary:
    "bg-accent-cta text-white shadow-[0_10px_30px_-14px_rgba(193,95,60,.9)] hover:bg-accent-deep hover:shadow-glow",
  glassDark: "glass-d text-white/90 hover:text-white hover:border-white/25",
  glassLight: "glass-l text-ink hover:border-white",
};

const sizes: Record<Size, string> = {
  md: "h-11 px-5 text-[0.9375rem]",
  lg: "h-[54px] px-7 text-base",
};

type ButtonProps = {
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  className?: string;
  href?: string;
  external?: boolean;
  onClick?: MouseEventHandler<HTMLElement>;
  "aria-label"?: string;
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  className,
  href,
  external,
  onClick,
  "aria-label": ariaLabel,
}: ButtonProps) {
  const classes = cn(base, variants[variant], sizes[size], className);

  const inner = (
    <>
      {/* varredura especular no hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-white/20 opacity-0 transition-all duration-500 ease-glass group-hover:left-[110%] group-hover:opacity-100"
      />
      <span className="relative z-[1] inline-flex items-center gap-2">
        {children}
      </span>
    </>
  );

  const element = href ? (
    <a
      href={href}
      className={classes}
      onClick={onClick}
      aria-label={ariaLabel}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {inner}
    </a>
  ) : (
    <button
      type="button"
      className={classes}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {inner}
    </button>
  );

  // ═══ O BOTÃO NÃO PERSEGUE MAIS O CURSOR ═══
  //
  // Aqui havia um <Magnetic>, que deslocava o botão na direção do
  // ponteiro. Decisão do dono: botão é alvo de clique, e alvo que se
  // move do lugar quando você aponta para ele é hostil — além de ser
  // um deslocamento constante em cima de um elemento que também tem
  // varredura especular e transição de cor no hover.
  //
  // As animações do botão continuam todas: cor, varredura, foco.
  // O que saiu foi só o deslocamento.
  return element;
}
