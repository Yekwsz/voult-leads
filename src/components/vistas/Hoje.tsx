"use client";

import { useEffect, useMemo, useState } from "react";
import { categoriaPremium, ordenarParaLigacao, PEDEM_RETORNO } from "@/lib/premium";
import { lerReunioes, quandoLegivel, type Reunioes } from "@/lib/perto";
import { ATE, PACOTE_COMBO, PACOTE_SITE, ofertaVigente, reais } from "@/lib/oferta";
import { clienteNavegador } from "@/lib/supabase/navegador";
import { COLUNAS, type LeadPremium } from "./LeadsPremium";

/// ══════════════════════════════════════════════════════════════
///  HOJE (23/11/2026)
/// ══════════════════════════════════════════════════════════════
///
///  A tela de entrada: o dia do Pietro em quatro filas, cada uma com o
///  próximo passo e o atalho para a aba onde ele age. Lê a mesma tabela das
///  abas Leads, Premium, Ligação e Retomada (`leads_premium`), e não a
///  tabela antiga que o Dashboard usava.

type Destino = "leads" | "premium" | "ligacao" | "interessados";

const RESPONDERAM = new Set(["respondeu", "reuniao", "encaminhou"]);

function Fila({
  titulo,
  ajuda,
  itens,
  total,
  acao,
  onAbrir,
}: {
  titulo: string;
  ajuda: string;
  itens: { id: string; nome: string; detalhe?: string }[];
  total: number;
  acao: string;
  onAbrir: () => void;
}) {
  return (
    <section className="painel flex flex-col gap-4 p-5 sm:p-6">
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-medium">{titulo}</h2>
        <span className="tabular text-3xl font-light leading-none text-accent-lit">{total}</span>
      </header>
      <p className="text-sm text-ink-3">{ajuda}</p>
      {itens.length > 0 ? (
        <ul className="flex flex-col gap-1.5 text-sm">
          {itens.map((i) => (
            <li key={i.id} className="flex flex-wrap justify-between gap-x-3 border-t border-white/[0.06] pt-1.5">
              <span className="text-ink-2">{i.nome}</span>
              {i.detalhe && <span className="tabular text-ink-3">{i.detalhe}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-3">Nada nesta fila agora.</p>
      )}
      <button
        type="button"
        onClick={onAbrir}
        className="mt-auto self-start rounded-btn bg-accent px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
      >
        {acao}
      </button>
    </section>
  );
}

export function Hoje({ nome, onIr }: { nome: string; onIr: (v: Destino) => void }) {
  const [lista, setLista] = useState<LeadPremium[] | null>(null);
  const [erro, setErro] = useState("");
  const [reunioes] = useState<Reunioes>(() => {
    try {
      return lerReunioes(localStorage.getItem("reunioes-presenciais"));
    } catch {
      return {};
    }
  });

  useEffect(() => {
    clienteNavegador()
      .from("leads_premium")
      .select(COLUNAS)
      .then(({ data, error }) => {
        if (error) setErro("Não consegui carregar os leads. Recarregue a página.");
        else setLista((data ?? []) as LeadPremium[]);
      });
  }, []);

  const filas = useMemo(() => {
    const todos = lista ?? [];
    const agora = new Date();
    const contatar = todos.filter((l) => l.status === "novo" && !l.aberto_em);
    const retomar = todos.filter(
      (l) => PEDEM_RETORNO.includes(l.status) && categoriaPremium(l, agora) === "retomar",
    );
    const interessados = todos.filter((l) => RESPONDERAM.has(l.status));
    const ligar = ordenarParaLigacao(todos.filter((l) => l.camada !== "premium"));
    const marcadas = todos
      .filter((l) => reunioes[l.id]?.quando)
      .sort((a, b) => reunioes[a.id].quando.localeCompare(reunioes[b.id].quando));
    return { contatar, retomar, interessados, ligar, marcadas };
  }, [lista, reunioes]);

  const primeiros = (ls: LeadPremium[]) =>
    ls.slice(0, 5).map((l) => ({ id: l.id, nome: l.nome }));

  return (
    <section>
      <div className="mb-6 border-b border-white/10 pb-4">
        <h1 className="text-3xl font-light tracking-tight">Hoje{nome ? `, ${nome.split(" ")[0]}` : ""}</h1>
        <p className="mt-1 text-sm text-ink-3">
          {lista
            ? `${filas.interessados.length} em conversa, ${filas.retomar.length} para retomar e ${filas.contatar.length} ainda não contatados.`
            : "Carregando o seu dia"}
        </p>
      </div>

      {ofertaVigente() && (
        <p className="mb-6 rounded-card border border-accent/40 bg-accent/[0.06] px-4 py-3 text-sm leading-relaxed text-ink-2">
          Condição especial em todas as mensagens até {ATE()}: combo completo por{" "}
          <span className="text-off">{reais(PACOTE_COMBO.preco)}</span> (tabela{" "}
          {reais(PACOTE_COMBO.precoTabela)}) e site por{" "}
          <span className="text-off">{reais(PACOTE_SITE.preco)}</span> (tabela {reais(PACOTE_SITE.precoTabela)}).
        </p>
      )}

      {erro && <p className="mb-6 text-sm text-red-300">{erro}</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Fila
          titulo="Responder quem está interessado"
          ajuda="Respondeu, encaminhou ou marcou reunião. São os mais perto de fechar."
          itens={primeiros(filas.interessados)}
          total={filas.interessados.length}
          acao="Abrir a Retomada"
          onAbrir={() => onIr("interessados")}
        />
        <Fila
          titulo="Retomar hoje"
          ajuda="O prazo do retorno venceu: a mensagem com a condição especial já está pronta."
          itens={primeiros(filas.retomar)}
          total={filas.retomar.length}
          acao="Abrir os retornos"
          onAbrir={() => onIr("leads")}
        />
        <Fila
          titulo="Ligar"
          ajuda="Na ordem de chance: quem respondeu, encaminhou e viu vem primeiro."
          itens={primeiros(filas.ligar)}
          total={filas.ligar.length}
          acao="Abrir a Ligação"
          onAbrir={() => onIr("ligacao")}
        />
        <Fila
          titulo="Mandar a primeira mensagem"
          ajuda="Leads novos, com a mensagem pronta para abrir no WhatsApp."
          itens={primeiros(filas.contatar)}
          total={filas.contatar.length}
          acao="Abrir os Leads"
          onAbrir={() => onIr("leads")}
        />
      </div>

      {filas.marcadas.length > 0 && (
        <section className="painel mt-5 flex flex-col gap-3 p-5 sm:p-6">
          <h2 className="text-lg font-medium">Reuniões presenciais marcadas</h2>
          <ul className="flex flex-col gap-1.5 text-sm">
            {filas.marcadas.map((l) => (
              <li key={l.id} className="flex flex-wrap justify-between gap-x-3 border-t border-white/[0.06] pt-1.5">
                <span className="text-ink-2">{l.nome}</span>
                <span className="tabular text-off">{quandoLegivel(reunioes[l.id].quando)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
