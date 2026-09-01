"use client";

import { useEffect } from "react";
import Link from "next/link";
import { VoultMark } from "@/components/VoultMark";

/// ══════════════════════════════════════════════════════════════
///  QUANDO O PAINEL CAI
/// ══════════════════════════════════════════════════════════════
///
///  Sem este arquivo, uma exceção virava a tela padrão do Next: fundo
///  branco, letra preta, "Application error: a server-side exception has
///  occurred". Numa ferramenta que ele abre para trabalhar, isso não diz o
///  que houve nem o que fazer, e ainda não parece o produto dele.
///
///  Três decisões aqui:
///
///  1. `reset()` primeiro. A maioria das falhas é de rede ou de uma
///     resposta lenta do Supabase, e tentar de novo resolve sem recarregar
///     a página inteira.
///  2. O `digest` aparece. É o código que o Next põe no log do servidor, e
///     é a única ponte entre "deu erro na minha tela" e a linha do log.
///     Sem ele, o relato vira "não funcionou".
///  3. A mensagem crua NÃO aparece. Em produção o Next já a substitui, e
///     mostrar texto de exceção para quem não escreveu o código só assusta.
type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function Erro({ error, reset }: Props) {
  useEffect(() => {
    // Vai para o console do navegador, que é onde ele consegue copiar e
    // mandar. Quando houver Sentry, é aqui que entra.
    console.error("Falha no painel:", error);
  }, [error]);

  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center px-6 text-center">
      <VoultMark className="h-12 text-accent-lit" />

      <h1 className="mt-8 text-xl font-medium text-off">
        Alguma coisa quebrou aqui do nosso lado.
      </h1>

      <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-2">
        Seus leads estão salvos na sua conta e não se perderam. Tentar de novo
        costuma resolver, porque quase sempre é a conexão com o banco que
        demorou demais para responder.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={reset}
          className="rounded-btn bg-accent-cta px-6 py-3 text-sm font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
        >
          Tentar de novo
        </button>
        <Link
          href="/"
          className="rounded-btn border border-white/15 px-6 py-3 text-sm text-ink-2 transition hover:border-white/25 hover:text-off"
        >
          Voltar ao painel
        </Link>
      </div>

      {error.digest && (
        <p className="mt-8 text-xs text-ink-3">
          Se acontecer de novo, me manda este código:{" "}
          <code className="tabular text-off">{error.digest}</code>
        </p>
      )}
    </div>
  );
}
