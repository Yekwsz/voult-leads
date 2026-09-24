"use client";

import { useMemo } from "react";
import { AtSign, Mail, MessageCircle, Send, Users } from "lucide-react";
import type {
  DesempenhoAbordagem,
  Lead,
  RegistroHistorico,
} from "@/lib/tipos";

/// O nome de cada tipo de abordagem, do jeito que ele fala.
const TIPO_LABEL: Record<string, string> = {
  sem_site: "Sem site",
  instagram_sem_site: "Só Instagram, sem site",
  sem_dominio: "Site sem endereço próprio",
  site_com_problema: "Site com problema",
  site_parado: "Site parado ou em construção",
  atendimento: "Contato pelo WhatsApp no site",
  google_fraco: "Como aparece no Google",
  site_a_apresentar: "Apresentação do que oferecem",
  sem_evidencia: "Sem evidência",
  sem_analise: "Mensagem antiga, sem análise",
};

/// ══════════════════════════════════════════════════════════════
///  O RESUMO PRECISA MOSTRAR, NÃO SÓ CONTAR
/// ══════════════════════════════════════════════════════════════
///
///  Antes eram quatro números soltos numa linha. Número sozinho não diz se
///  é bom nem se está melhorando: "18 com WhatsApp" só significa alguma
///  coisa ao lado de "de 94".
///
///  Então cada cartão ganhou a proporção desenhada, e o resumo ganhou o
///  ritmo dos últimos 14 dias. Isso não é enfeite: prospecção morre por
///  falta de constância, e a única forma de ver constância é no tempo.
///
///  Nada aqui é gráfico de biblioteca. São divs com altura proporcional,
///  porque trazer uma dependência inteira para desenhar catorze barras
///  seria peso sem retorno.

type Props = {
  leads: Lead[];
  historico: RegistroHistorico[];
  /// Calculado no servidor, na abertura do painel.
  desempenho: DesempenhoAbordagem[];
};

const DIAS = 14;

export function Resumo({ leads, historico, desempenho }: Props) {
  const totalRespostas = desempenho.reduce((s, d) => s + d.respostas, 0);
  const total = leads.length;

  const comWhats = leads.filter((l) => l.canais.whatsapp).length;
  const comInsta = leads.filter((l) => l.canais.instagram).length;
  const comEmail = leads.filter((l) => l.canais.email).length;
  const tratados = leads.filter((l) =>
    Object.values(l.canais).some((c) => c.status !== "nao_contatado"),
  ).length;

  /// Contatos por dia, dos últimos 14 dias. Dia sem contato aparece como
  /// traço vazio de propósito: o buraco é a informação.
  const ritmo = useMemo(() => {
    const porDia = new Map<string, number>();
    for (const registro of historico) {
      const dia = registro.em.slice(0, 10);
      porDia.set(dia, (porDia.get(dia) ?? 0) + 1);
    }

    const hoje = new Date();
    const dias: { chave: string; rotulo: string; quantos: number }[] = [];

    for (let i = DIAS - 1; i >= 0; i--) {
      const data = new Date(hoje);
      data.setDate(hoje.getDate() - i);
      const chave = data.toISOString().slice(0, 10);
      dias.push({
        chave,
        rotulo: String(data.getDate()).padStart(2, "0"),
        quantos: porDia.get(chave) ?? 0,
      });
    }
    return dias;
  }, [historico]);

  const pico = Math.max(1, ...ritmo.map((d) => d.quantos));
  const naSemana = ritmo.slice(-7).reduce((soma, d) => soma + d.quantos, 0);

  const cartoes = [
    {
      rotulo: "Na sua lista",
      valor: total,
      de: null as number | null,
      Icone: Users,
      destaque: true,
    },
    {
      rotulo: "Com WhatsApp",
      valor: comWhats,
      de: total as number | null,
      Icone: MessageCircle,
      destaque: false,
    },
    {
      rotulo: "Com e-mail",
      valor: comEmail,
      de: total as number | null,
      Icone: Mail,
      destaque: false,
    },
    {
      rotulo: "Com Instagram",
      valor: comInsta,
      de: total as number | null,
      Icone: AtSign,
      destaque: false,
    },
  ];

  return (
    <div className="space-y-4">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cartoes.map(({ rotulo, valor, de, Icone, destaque }) => {
          const proporcao = de && de > 0 ? Math.round((valor / de) * 100) : null;

          return (
            <div
              key={rotulo}
              className={`painel relative overflow-hidden px-5 py-5 ${
                destaque ? "ring-1 ring-accent/25" : ""
              }`}
            >
              {/* O brilho fica só no cartão principal. Em todos, viraria
                  ruído e nenhum deles se destacaria. */}
              {destaque && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-accent/20 blur-3xl"
                />
              )}

              <div className="relative flex items-start justify-between gap-3">
                <dt className="text-label text-ink-3 uppercase">{rotulo}</dt>
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-btn ${
                    destaque
                      ? "bg-accent/15 text-accent"
                      : "bg-white/[0.06] text-ink-3"
                  }`}
                >
                  <Icone className="h-4 w-4" strokeWidth={1.75} />
                </span>
              </div>

              <dd className="tabular relative mt-3 text-4xl leading-none font-light">
                {valor}
                {proporcao !== null && (
                  <span className="ml-2 align-middle text-sm text-ink-3">
                    de {de}
                  </span>
                )}
              </dd>

              {/* A barra é a proporção desenhada. Sem ela, "18" e "94" são
                  dois números que o olho não relaciona. */}
              {proporcao !== null && (
                <div className="relative mt-4">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className="barra-cresce h-full rounded-full bg-accent/70"
                      style={{ width: `${proporcao}%` }}
                    />
                  </div>
                  <span className="tabular mt-2 block text-xs text-ink-3">
                    {proporcao}% da lista
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </dl>

      <div className="painel px-6 py-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <div>
            <h2 className="text-label text-ink-3 uppercase">
              Contatos por dia
            </h2>
            <p className="mt-2 text-sm text-ink-2">
              {naSemana === 0
                ? "Nenhum contato nos últimos 7 dias."
                : `${naSemana} ${naSemana === 1 ? "contato" : "contatos"} nos últimos 7 dias.`}
            </p>
          </div>
          <span className="tabular flex items-center gap-2 text-sm text-ink-3">
            <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
            {tratados} de {total} já tratados
          </span>
        </div>

        {/* ═══════════════════════════════════════════════════════
            AS BARRAS EXISTIAM E NÃO APARECIAM
            ═══════════════════════════════════════════════════════

            Ele mandou o print em 11/09/2026: o texto dizia "150
            contatos nos últimos 7 dias", ou seja o dado chegou, e mesmo
            assim só se via um risco fino no chão.

            A causa era `items-end` nesta fileira. Com ele, as colunas
            deixam de esticar e passam a ter a altura do conteúdo, que é
            só o rótulo do dia. Aí o `h-full` da barra resolve contra
            essa altura minúscula e a proporção some.

            Agora a fileira estica as colunas, e a barra ocupa o espaço
            que sobra acima do rótulo. */}
        {/* O número aparecia pelo `title` do navegador, que só mostra depois
            de quase um segundo parado em cima. Agora a etiqueta é nossa e
            aparece na hora, inclusive ao focar pelo teclado. */}
        <div className="mt-6 flex h-28 items-stretch gap-1.5">
          {ritmo.map(({ chave, rotulo, quantos }, i) => (
            <div
              key={chave}
              tabIndex={0}
              aria-label={`Dia ${rotulo}: ${quantos} ${quantos === 1 ? "contato" : "contatos"}`}
              className="group relative flex flex-1 flex-col items-center gap-2 outline-none"
            >
              <span
                role="tooltip"
                className="tabular pointer-events-none absolute -top-8 left-1/2 z-10 -translate-x-1/2 rounded-md bg-graphite px-2 py-1 text-xs whitespace-nowrap text-off opacity-0 shadow-lg ring-1 ring-white/10 transition-opacity duration-75 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                {quantos} {quantos === 1 ? "contato" : "contatos"}
              </span>
              <div className="flex min-h-0 w-full flex-1 items-end">
                <div
                  className={`barra-sobe w-full rounded-t-sm transition-[height,background-color] duration-500 group-hover:bg-accent ${
                    quantos > 0 ? "bg-accent/80" : "bg-white/[0.05]"
                  }`}
                  style={{
                    // Dia vazio mantém um traço mínimo: sumir por completo
                    // deixaria o gráfico com buraco em vez de zero.
                    height: quantos > 0 ? `${(quantos / pico) * 100}%` : "3px",
                    // Uma depois da outra, da esquerda para a direita.
                    animationDelay: `${i * 35}ms`,
                  }}
                />
              </div>
              <span className="tabular text-[0.625rem] text-ink-3">
                {rotulo}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════
          QUAL ABORDAGEM FAZ RESPONDER
          ═══════════════════════════════════════════════════════

          Pedido dele em 21/09/2026: saber o que funciona em vez de
          adivinhar. A tabela só diz a verdade se as respostas forem
          marcadas, e até 23/09 nenhuma tinha sido: por isso o aviso
          fica visível enquanto não houver nenhuma. */}
      {desempenho.length > 0 && (
        <div className="painel px-6 py-6">
          <h2 className="text-label text-ink-3 uppercase">
            Resposta por tipo de abordagem
          </h2>
          <p className="mt-2 text-sm text-ink-2">
            {totalRespostas === 0
              ? "Nenhuma resposta marcada ainda. Quando alguém responder, marque \"Respondeu\" ou \"Disse que não\" no lead: é isso que mostra qual abordagem funciona."
              : "Cada lead contatado conta uma vez, pela última mensagem escrita para ele. Atualiza ao recarregar a página."}
          </p>
          <table className="mt-5 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-3">
                <th className="pb-2 font-normal">Abordagem</th>
                <th className="pb-2 text-right font-normal">Enviadas</th>
                <th className="pb-2 text-right font-normal">Responderam</th>
                <th className="pb-2 text-right font-normal">Taxa</th>
              </tr>
            </thead>
            <tbody>
              {desempenho.map((d) => (
                <tr key={d.tipo} className="border-t border-white/[0.06]">
                  <td className="py-2 text-ink-2">{TIPO_LABEL[d.tipo] ?? d.tipo}</td>
                  <td className="tabular py-2 text-right">{d.enviadas}</td>
                  <td className="tabular py-2 text-right">
                    {d.respostas}
                    {d.interessados > 0 && (
                      <span className="ml-1 text-xs text-accent-lit">
                        ({d.interessados} com interesse)
                      </span>
                    )}
                  </td>
                  <td className="tabular py-2 text-right text-ink-3">
                    {d.enviadas > 0
                      ? `${Math.round((d.respostas / d.enviadas) * 100)}%`
                      : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
