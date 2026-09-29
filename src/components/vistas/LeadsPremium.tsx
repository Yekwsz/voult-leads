"use client";

import { useEffect, useState } from "react";
import { linkWhatsPremium, partesDaMensagem, roteiroDeResposta } from "@/lib/premium";
import { clienteNavegador } from "@/lib/supabase/navegador";

/// ══════════════════════════════════════════════════════════════
///  LEADS PREMIUM
/// ══════════════════════════════════════════════════════════════
///
///  Pedido do Pietro em 29/09/2026: poucos negócios escolhidos a dedo em vez
///  de centenas de mensagens frias. Cada um vem com o motivo da escolha
///  (nota e avaliações reais do Google, e o que o link de "site" mostra
///  hoje), a mensagem própria e um vídeo da demo do site com a cara do lugar.
///  Quem escolhe e grava é o agente; quem manda é ele, pelo WhatsApp dele.
///
///  O vídeo não sobe para o servidor: fica no Downloads dele, com o nome do
///  comércio, e `video_url` guarda só o nome do arquivo para ele saber qual
///  anexar.

type Status = "novo" | "enviado" | "respondeu" | "reuniao" | "fechou" | "perdeu";

type LeadPremium = {
  id: string;
  slug: string;
  nome: string;
  nicho: string | null;
  nota: number | null;
  avaliacoes: number | null;
  telefone: string | null;
  whatsapp: string | null;
  endereco: string | null;
  link_atual: string | null;
  observacao: string | null;
  mensagem: string | null;
  video_url: string | null;
  status: Status;
  enviado_em: string | null;
};

const STATUS: Record<Status, string> = {
  novo: "Novo",
  enviado: "Enviado",
  respondeu: "Respondeu",
  reuniao: "Reunião marcada",
  fechou: "Fechou",
  perdeu: "Não quis",
};

const PASTA_VIDEOS = "Downloads\\Leads Premium";

export function LeadsPremium() {
  const [lista, setLista] = useState<LeadPremium[] | null>(null);
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState("");

  useEffect(() => {
    clienteNavegador()
      .from("leads_premium")
      .select("id, slug, nome, nicho, nota, avaliacoes, telefone, whatsapp, endereco, link_atual, observacao, mensagem, video_url, status, enviado_em")
      .order("criado_em", { ascending: true })
      .then(({ data, error }) => {
        if (error) setErro("Não consegui carregar os Leads Premium. Recarregue a página.");
        else setLista((data ?? []) as LeadPremium[]);
      });
  }, []);

  async function mudarStatus(lead: LeadPremium, status: Status) {
    const antes = lista;
    const enviado_em = status === "novo" ? null : (lead.enviado_em ?? new Date().toISOString());
    setLista((atual) => (atual ?? []).map((l) => (l.id === lead.id ? { ...l, status, enviado_em } : l)));
    const { error } = await clienteNavegador().from("leads_premium").update({ status, enviado_em }).eq("id", lead.id);
    if (error) {
      setLista(antes);
      setErro("O status não foi salvo. Tente de novo.");
    }
  }

  async function copiar(texto: string, chave: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(chave);
      setTimeout(() => setCopiado(""), 2000);
    } catch {
      setErro("Não deu para copiar. Selecione o texto e copie à mão.");
    }
  }

  const enviados = (lista ?? []).filter((l) => l.status !== "novo").length;

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-white/10 pb-4">
        <h1 className="text-3xl font-light tracking-tight">Leads Premium</h1>
        {lista && (
          <span className="tabular text-sm text-ink-3">
            {lista.length} escolhidos a dedo · {enviados} enviados
          </span>
        )}
      </div>
      <p className="mb-8 max-w-3xl text-sm leading-relaxed text-ink-3">
        Negócios bem avaliados no Google, sem site próprio, que você ainda não contatou. Cada um tem o motivo da escolha,
        a mensagem própria e o vídeo da demo do site, salvo em {PASTA_VIDEOS} com o nome do comércio. Toque em Iniciar
        contato, envie a mensagem e o vídeo, e use o roteiro de cada cartão quando responderem.
      </p>

      {erro && <p className="mb-6 text-sm text-red-300">{erro}</p>}
      {!lista && !erro && <p className="py-16 text-center text-sm text-ink-3">Carregando…</p>}
      {lista && lista.length === 0 && (
        <p className="py-16 text-center text-sm text-ink-3">Nenhum Lead Premium ainda. Peça ao agente leads escolhidos a dedo.</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {(lista ?? []).map((l) => {
          const { antes, depois } = partesDaMensagem(l.mensagem);
          return (
            <article key={l.id} className="painel flex flex-col gap-5 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-medium">{l.nome}</h3>
                  <p className="mt-1 text-sm text-ink-3">
                    {l.nicho} · {l.endereco}
                  </p>
                </div>
                <select
                  value={l.status}
                  onChange={(e) => mudarStatus(l, e.target.value as Status)}
                  className="rounded-btn border border-white/15 bg-transparent px-3 py-1.5 text-sm"
                  aria-label={`Status de ${l.nome}`}
                >
                  {(Object.keys(STATUS) as Status[]).map((s) => (
                    <option key={s} value={s} className="bg-neutral-900">
                      {STATUS[s]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                <span className="text-accent-lit">
                  ★ {Number(l.nota ?? 0).toFixed(1).replace(".", ",")} · {l.avaliacoes} avaliações no Google
                </span>
                <span className="text-ink-3">Hoje o site é: {l.link_atual}</span>
                <span className="tabular text-ink-3">{l.telefone}</span>
              </div>

              <p className="text-sm leading-relaxed text-ink-2">{l.observacao}</p>

              <ol className="flex flex-col gap-3 text-sm">
                <li className="flex flex-col gap-2">
                  <span className="text-ink-3">1. Toque em Iniciar contato: o seu WhatsApp abre com esta mensagem escrita</span>
                  <p className="whitespace-pre-line rounded-card border border-white/10 p-3 leading-relaxed text-ink-2">{antes}</p>
                  <a
                    href={linkWhatsPremium(l.whatsapp, antes)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => l.status === "novo" && mudarStatus(l, "enviado")}
                    className="rounded-btn bg-accent px-3 py-2 text-center font-medium text-white transition hover:opacity-90"
                  >
                    Iniciar contato
                  </a>
                </li>
                <li className="text-ink-3">
                  2. Envie a mensagem e, logo depois, o vídeo:{" "}
                  <span className="text-ink-2">
                    {PASTA_VIDEOS}\{l.video_url ?? `${l.nome}.mp4`}
                  </span>
                </li>
                {depois && (
                  <li className="flex flex-col gap-2">
                    <span className="text-ink-3">3. O fechamento</span>
                    <p className="whitespace-pre-line rounded-card border border-white/10 p-3 leading-relaxed text-ink-2">{depois}</p>
                    <button
                      onClick={() => copiar(depois, l.id)}
                      className="rounded-btn border border-white/15 px-3 py-2 transition hover:border-white/30"
                    >
                      {copiado === l.id ? "Copiado" : "Copiar o fechamento"}
                    </button>
                  </li>
                )}
              </ol>

              <details className="rounded-card border border-white/10 p-3 text-sm">
                <summary className="cursor-pointer font-medium text-ink-2">Se responderem: o que mandar</summary>
                <div className="mt-3 flex flex-col gap-4">
                  {roteiroDeResposta({ nome: l.nome, nicho: l.nicho }).map((r) => {
                    const chave = `${l.id}-${r.situacao}`;
                    return (
                      <div key={chave} className="flex flex-col gap-2">
                        <span className="text-accent-lit">{r.situacao}</span>
                        <p className="whitespace-pre-line leading-relaxed text-ink-2">{r.texto}</p>
                        <button
                          onClick={() => copiar(r.texto, chave)}
                          className="self-start rounded-btn border border-white/15 px-3 py-1.5 transition hover:border-white/30"
                        >
                          {copiado === chave ? "Copiado" : "Copiar resposta"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </details>
            </article>
          );
        })}
      </div>
    </section>
  );
}
