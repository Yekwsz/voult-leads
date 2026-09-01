import Link from "next/link";
import { Fundo } from "@/components/Fundo";
import { VoultMark } from "@/components/VoultMark";

/// Endereço que não existe. Até aqui isto caía na página em branco padrão
/// do Next, com "404 | This page could not be found", em inglês.
///
/// Acontece mais do que parece: link velho salvo nos favoritos, endereço
/// digitado à mão, e o retorno da Meta quando a URL de callback está
/// cadastrada errada. Nos três casos a saída útil é a mesma, voltar ao
/// painel, então a tela oferece isso em vez de só informar o número.
export default function NaoEncontrada() {
  return (
    <>
      <Fundo />
      <div className="flex min-h-[80vh] flex-col items-center justify-center px-6 text-center">
        <VoultMark className="h-12 text-ink-3" />

        <p className="text-label mt-8 text-ink-3 uppercase">Erro 404</p>

        <h1 className="mt-3 text-xl font-medium text-off">
          Esta página não existe.
        </h1>

        <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-2">
          O endereço pode ter sido digitado errado ou ser um link antigo. O
          painel continua no mesmo lugar.
        </p>

        <Link
          href="/"
          className="mt-8 rounded-btn bg-accent-cta px-6 py-3 text-sm font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
        >
          Ir para o painel
        </Link>
      </div>
    </>
  );
}
