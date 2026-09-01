"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  animate,
  motion,
  useInView,
  type TargetAndTransition,
  type Variants,
} from "framer-motion";
import { useReducedMotionSafe } from "@/lib/useReducedMotionSafe";
import { cn, DUR, EASE_GLASS, LIFT, LIFT_REDUCED, STAGGER } from "@/lib/utils";

/**
 * Variantes de entrada. Repetir o mesmo fade em tudo é o que faz uma
 * página parecer gerada. Cada tipo de conteúdo entra de um jeito.
 *
 * lift     sobe saindo de desfoque. Texto corrido.
 * wipe     cortina lateral em clip-path. Labels e fios.
 * curtain  cortina de baixo para cima com escala. Painéis e cards.
 * blade    entra na diagonal. Itens de lista.
 */
export type RevealVariant = "lift" | "wipe" | "curtain" | "blade";

type RevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  variant?: RevealVariant;
  y?: number;
  blur?: number;
};

const states: Record<
  RevealVariant,
  { hidden: TargetAndTransition; shown: TargetAndTransition }
> = {
  lift: {
    hidden: { opacity: 0, y: LIFT, filter: "blur(6px)" },
    shown: { opacity: 1, y: 0, filter: "blur(0px)" },
  },
  wipe: {
    hidden: { opacity: 0, clipPath: "inset(0 100% 0 0)" },
    shown: { opacity: 1, clipPath: "inset(0 0% 0 0)" },
  },
  curtain: {
    hidden: { opacity: 0, clipPath: "inset(10% 0 0 0)", y: LIFT },
    shown: { opacity: 1, clipPath: "inset(0% 0 0 0)", y: 0 },
  },
  blade: {
    hidden: { opacity: 0, x: -LIFT * 0.7, filter: "blur(6px)" },
    shown: { opacity: 1, x: 0, filter: "blur(0px)" },
  },
};

export function Reveal({
  children,
  className,
  delay = 0,
  variant = "lift",
  y,
  blur,
}: RevealProps) {
  const reduce = useReducedMotionSafe();
  const preset = states[variant];
  const [done, setDone] = useState(false);

  const useCustom =
    variant === "lift" && (y !== undefined || blur !== undefined);

  // ═══ MOVIMENTO REDUZIDO: reduzir, não remover ═══
  //
  // A preferência do sistema se chama `reduce`. Zerar todo o
  // deslocamento faz o conteúdo piscar na tela em vez de entrar, e
  // isso lê como defeito, não como cuidado.
  //
  // O que causa desconforto vestibular é deslocamento grande,
  // parallax e giro. Um texto que sobe LIFT_REDUCED px não causa.
  // Então aqui o movimento encolhe; nas camadas que realmente
  // sacodem (parallax, tilt, magnetismo) ele continua desligado.
  //
  // Rótulos de variante em vez de objetos inline: passar os objetos
  // direto em `initial`/`whileInView` estoura o limite de união do TS.
  //
  // ═══ NEUTRALIZAR O QUE O HTML ESTÁTICO JÁ ESCREVEU ═══
  //
  // `useReducedMotionSafe` só reporta `reduce` DEPOIS de montar, de
  // propósito, para o HTML do servidor bater com o do cliente. A
  // consequência é que o export estático sai sempre com o `hidden` da
  // variante RICA — `filter: blur(6px)`, `clip-path: inset(...)`,
  // deslocamento em `x` — e a preferência real só entra depois.
  //
  // O framer-motion NÃO devolve ao normal uma propriedade que o alvo não
  // menciona. Um `shown` reduzido com apenas opacity/y deixava blur,
  // recorte e offset colados para sempre: texto borrado, card com o topo
  // cortado, item de lista torto. Parecia layout quebrado, mas era só
  // propriedade órfã.
  //
  // Então o caminho reduzido declara essas três em NEUTRO nos dois
  // estados: constantes, nunca animadas, mas presentes — o que garante
  // que o valor herdado do HTML seja sobrescrito.
  const NEUTRO: TargetAndTransition = {
    filter: "blur(0px)",
    clipPath: "inset(0% 0% 0% 0%)",
    x: 0,
  };

  const variants: Variants = {
    hidden: reduce
      ? { ...NEUTRO, opacity: 0, y: LIFT_REDUCED }
      : useCustom
        ? { opacity: 0, y: y ?? LIFT, filter: `blur(${blur ?? 6}px)` }
        : preset.hidden,
    shown: reduce ? { ...NEUTRO, opacity: 1, y: 0 } : preset.shown,
  };

  return (
    <motion.div
      // Antes da entrada terminar o elemento precisa de camada própria:
      // sem `will-change` o navegador repinta o blur na main thread a
      // cada quadro, e é isso que se sente como engasgo. Depois o
      // `reveal-done` devolve `will-change: auto` e o antialiasing
      // subpixel — manter a dica para sempre custaria memória de graça.
      className={cn(
        className,
        done ? "reveal-done" : "will-change-[filter,transform]",
      )}
      variants={variants}
      initial="hidden"
      whileInView="shown"
      // ═══ REENTRADA: O EFEITO TAMBÉM NA VOLTA ═══
      //
      // Com `once: false` a entrada roda de novo cada vez que o elemento
      // volta para a tela — desce, sobe, desce e o conteúdo entra outra
      // vez, em vez de aparecer pronto.
      //
      // O `reveal-done` PRECISA voltar atrás quando o elemento sai: ele
      // remove o `will-change`, e sem essa camada de composição a segunda
      // entrada roda no fio, que é justamente o que se lê como engasgo.
      viewport={{ once: false, margin: "-70px" }}
      onAnimationComplete={() => setDone(true)}
      onViewportLeave={() => setDone(false)}
      // Mesma duração para todas as variantes. A diferença é a direção.
      transition={{
        duration: reduce ? DUR.enterReduced : DUR.enter,
        delay: reduce ? 0 : delay,
        ease: EASE_GLASS,
      }}
    >
      {children}
    </motion.div>
  );
}

type TextRevealProps = {
  /** Uma entrada por linha visual. Stagger por linha, nunca por letra. */
  lines: ReactNode[];
  className?: string;
  lineClassName?: string;
  delay?: number;
  stagger?: number;
  onLoad?: boolean;
};

/**
 * Headline linha a linha: cada linha sobe de dentro de um recorte,
 * saindo de desfoque para foco.
 */
export function TextReveal({
  lines,
  className,
  lineClassName,
  delay = 0,
  stagger = STAGGER,
  onLoad = false,
}: TextRevealProps) {
  const reduce = useReducedMotionSafe();
  const [doneLines, setDoneLines] = useState<Record<number, boolean>>({});

  // Mesmo cuidado do `Reveal` acima: o HTML estático sai com blur(6px) na
  // linha, então o caminho reduzido tem que declarar o filtro em neutro.
  // Sem isso a headline — a primeira coisa que se lê no site — fica
  // borrada permanentemente em qualquer máquina com movimento reduzido.
  const lineVariants: Variants = {
    hidden: reduce
      ? { opacity: 0, y: "0.22em", filter: "blur(0px)" }
      : { opacity: 0, y: "0.5em", filter: "blur(6px)" },
    shown: reduce
      ? { opacity: 1, y: "0em", filter: "blur(0px)" }
      : { opacity: 1, y: "0em", filter: "blur(0px)" },
  };

  return (
    <span className={cn("block", className)}>
      {lines.map((line, index) => (
        <span
          key={index}
          className={cn("block overflow-hidden pb-[0.06em]", lineClassName)}
        >
          <motion.span
            // `reveal-done` devolve o texto à camada normal e recupera
            // o antialiasing subpixel. Sem isso a headline fica macia.
            className={cn(
              "block",
              doneLines[index] ? "reveal-done" : "will-change-transform",
            )}
            variants={lineVariants}
            initial="hidden"
            {...(onLoad
              ? { animate: "shown" }
              : {
                  whileInView: "shown",
                  viewport: { once: false, margin: "-70px" },
                  onViewportLeave: () =>
                    setDoneLines((prev) => ({ ...prev, [index]: false })),
                })}
            onAnimationComplete={() =>
              setDoneLines((prev) => ({ ...prev, [index]: true }))
            }
            transition={{
              duration: reduce ? DUR.enterReduced : DUR.enter,
              delay: reduce ? 0 : delay + index * stagger,
              ease: EASE_GLASS,
            }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

type CountUpProps = {
  value: string;
  className?: string;
  delay?: number;
};

/**
 * Números que contam ao entrar na tela. Aceita "60", "100%", "1 a 5":
 * só os dígitos do começo animam, o resto do texto entra junto.
 */
export function CountUp({ value, className, delay = 0 }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  // `once: false`: a contagem recomeça sempre que o número volta à tela,
  // igual às entradas do resto da página.
  const inView = useInView(ref, { once: false, margin: "-70px" });
  const reduce = useReducedMotionSafe();
  // ═══ POR QUE ISTO PRECISA SER MEMOIZADO ═══
  //
  // `exec` devolve um ARRAY NOVO a cada render. Esse array estava na
  // lista de dependências do efeito abaixo, e o resultado era um laço
  // fechado:
  //
  //   efeito roda → `animate` dispara `onUpdate` → `setShown` →
  //   novo render → novo array → dependência "mudou" → cleanup chama
  //   `controls.stop()` → efeito roda de novo do ZERO
  //
  // A cada quadro. O número nunca saía de 0 (era isso que aparecia na
  // seção de compromissos: "0 rodadas", "0 dias", "0%") e a main thread
  // ficava presa nesse ciclo para sempre, derrubando o fps da página
  // inteira — não só desta seção.
  //
  // O bug existia desde antes, escondido: com movimento reduzido o
  // efeito saía na primeira linha e nunca chegava aqui.
  //
  // Só conta valores puramente numéricos ("60", "100%").
  // Coisas como "1 a 5" entram inteiras, sem contagem.
  const { conta, target, rest } = useMemo(() => {
    const m = /^(\d+)(%?)$/.exec(value);
    return {
      conta: m !== null,
      target: m ? Number(m[1]) : 0,
      rest: m?.[2] ?? "",
    };
  }, [value]);

  const [shown, setShown] = useState(0);

  /// `comecou` era um estado escrito com `setComecou(true)` dentro do
  /// corpo do efeito, junto com `setShown(0)`. Dois `setState` síncronos
  /// ali rendem renders extras a cada entrada na tela, e o valor é
  /// inteiramente derivável do que já se sabe. Derivado não dessincroniza
  /// e não custa render.
  ///
  /// O `setShown(0)` também saiu: `animate(0, ...)` emite 0 no primeiro
  /// quadro, então zerar à mão só antecipava o mesmo valor.
  const comecou = inView && conta && !reduce;

  useEffect(() => {
    if (!comecou) return;

    const controls = animate(0, target, {
      duration: 1.5,
      delay,
      ease: EASE_GLASS,
      onUpdate: (latest) => setShown(Math.round(latest)),
    });

    return () => controls.stop();
  }, [comecou, target, delay]);

  // Antes de começar mostra o valor final. Assim o HTML estático já sai
  // com "60" em vez de "0", que é o que o Google lê e o que aparece se
  // o JavaScript não rodar.
  if (!conta || reduce || !comecou) {
    return (
      <span ref={ref} className={className}>
        {value}
      </span>
    );
  }

  return (
    <span ref={ref} className={className}>
      {shown}
      {rest}
    </span>
  );
}
