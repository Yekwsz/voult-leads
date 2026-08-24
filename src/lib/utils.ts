export type ClassValue =
  string | number | null | undefined | false | ClassValue[];

/** Concatena classes ignorando valores falsy. */
export function cn(...inputs: ClassValue[]): string {
  const out: string[] = [];

  for (const input of inputs) {
    if (!input && input !== 0) continue;
    if (Array.isArray(input)) {
      const nested = cn(...input);
      if (nested) out.push(nested);
    } else {
      out.push(String(input));
    }
  }

  return out.join(" ");
}

/**
 * ══════════════════════════════════════════════════════════════
 *  SISTEMA DE MOVIMENTO
 * ══════════════════════════════════════════════════════════════
 *
 *  Uma curva só no site inteiro, saída longa e assentamento suave.
 *  É o que faz o movimento parecer pesado e caro em vez de saltitante.
 *
 *  Distâncias curtas e IGUAIS entre elementos irmãos. Card vizinho
 *  andando em velocidade diferente quebra a grade, e o olho lê isso
 *  como inconsistência, não como sofisticação.
 *
 *  A variedade fica só na DIREÇÃO da entrada, nunca no tempo nem na
 *  distância. Alterar estes números altera o site inteiro de uma vez.
 */

/** Curva única do projeto. */
export const EASE_GLASS: [number, number, number, number] = [0.32, 0.72, 0, 1];

/** Alias histórico, mesma curva. */
export const EASE = EASE_GLASS;

/** Durações, em segundos. */
export const DUR = {
  hover: 0.25,
  state: 0.4,
  enter: 0.9,
  /** Entrada com movimento reduzido: só opacidade, mas ainda suave.
   *  Curto demais aqui vira corte seco e o site parece quebrado. */
  enterReduced: 0.6,
} as const;

/** Deslocamento de entrada. Nunca aumentar: 24px é o teto. */
export const LIFT = 24;

/** Deslocamento quando o sistema pede movimento reduzido.
 *  Curto o bastante para não incomodar, presente o bastante para o
 *  conteúdo ENTRAR em vez de piscar. */
export const LIFT_REDUCED = 10;

/** Intervalo entre irmãos numa mesma entrada. */
export const STAGGER = 0.07;

/** Inclinação 3D máxima no hover de um painel. */
export const TILT = 2;

/** Mola padrão das interações de ponteiro. */
export const SPRING = {
  type: "spring" as const,
  stiffness: 260,
  damping: 26,
  mass: 0.6,
};

/** Monta a URL do WhatsApp com mensagem pré-preenchida. */
export function whatsappUrl(phone: string, message: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}
