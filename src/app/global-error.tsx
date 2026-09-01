"use client";

import "./globals.css";

/// A rede de segurança da rede de segurança.
///
/// `error.tsx` vive DENTRO do layout raiz, então ele não trata uma falha
/// do próprio layout: se `layout.tsx` quebra, não há onde montar aquela
/// tela. Este arquivo substitui o documento inteiro, e por isso precisa
/// trazer as próprias tags `html` e `body`.
///
/// Aqui não há `VoultMark` nem `Fundo`, de propósito: se o layout falhou,
/// a causa pode estar justamente num componente, e importar mais um daria
/// à tela de erro a chance de quebrar também. O símbolo vai desenhado
/// inline.
export default function ErroGlobal({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body className="flex min-h-screen flex-col items-center justify-center bg-graphite px-6 text-center text-off">
        <svg viewBox="0 0 100 110" className="h-12 w-auto fill-accent-lit">
          <polygon points="4,3 45,33 47,107 4,40" />
          <polygon points="96,3 55,33 53,107 96,40" />
        </svg>

        <h1 className="mt-8 text-xl font-medium">
          O painel não conseguiu abrir.
        </h1>

        <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-2">
          A falha foi na base da página, então nem a tela de erro comum
          carregou. Seus dados estão na sua conta e não dependem desta tela.
        </p>

        <button
          onClick={reset}
          className="mt-8 rounded-btn bg-accent-cta px-6 py-3 text-sm font-medium text-white"
        >
          Recarregar
        </button>

        {error.digest && (
          <p className="mt-8 text-xs text-ink-3">
            Código para eu procurar no log:{" "}
            <code className="text-off">{error.digest}</code>
          </p>
        )}
      </body>
    </html>
  );
}
