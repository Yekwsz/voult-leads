"use client";

import { useEffect, useState } from "react";
import {
  linkWhatsPremium,
  mensagemDeRetomada,
  filtrarPremium,
  type AbaPremium,
  type OrdemPremium,
  partesDaMensagem,
  roteiroDeResposta,
} from "@/lib/premium";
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
///
///  02/10: quem já recebeu desce para o fim e ganha o botão Retomar, com a
///  mensagem de retomada (o elogio real de cada lugar vem do banco). A partir
///  do lote 3, a primeira mensagem é curta e pede licença; o texto que vai
///  junto com o vídeo, depois do sim, fica em mensagem_video.

type Status =
  "novo" | "enviado" | "respondeu" | "reuniao" | "fechou" | "perdeu";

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
  elogio_retomada: string | null;
  solo: boolean | null;
  mensagem_video: string | null;
  retomado_em: string | null;
  artigo: string | null;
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
  const [aba, setAba] = useState<AbaPremium>("contatar");
  const [ocultarContatados, setOcultarContatados] = useState(true);
  const [ordem, setOrdem] = useState<OrdemPremium>("alfabetica");
  const [busca, setBusca] = useState("");

  // Preferências da tela ficam só neste navegador (conveniência, não dado);
  // são lidas junto com a lista, no retorno do Supabase, e gravadas só quando
  // ele muda uma opção (gravar na montagem apagaria a escolha antes da leitura).
  function salvarVista(mudanca: {
    ocultarContatados?: boolean;
    ordem?: OrdemPremium;
  }) {
    try {
      localStorage.setItem(
        "leads-premium-vista",
        JSON.stringify({ ocultarContatados, ordem, ...mudanca }),
      );
    } catch {}
  }

  useEffect(() => {
    clienteNavegador()
      .from("leads_premium")
      .select(
        "id, slug, nome, nicho, nota, avaliacoes, telefone, whatsapp, endereco, link_atual, observacao, mensagem, video_url, status, enviado_em, elogio_retomada, solo, mensagem_video, retomado_em, artigo",
      )
      .order("criado_em", { ascending: true })
      .then(({ data, error }) => {
        if (error)
          setErro(
            "Não consegui carregar os Leads Premium. Recarregue a página.",
          );
        else {
          try {
            const salvo = JSON.parse(
              localStorage.getItem("leads-premium-vista") ?? "{}",
            );
            if (salvo.ocultarContatados === false) setOcultarContatados(false);
            if (salvo.ordem === "chegada") setOrdem("chegada");
          } catch {}
          setLista((data ?? []) as LeadPremium[]);
        }
      });
  }, []);

  async function mudarStatus(lead: LeadPremium, status: Status) {
    const antes = lista;
    const enviado_em =
      status === "novo" ? null : (lead.enviado_em ?? new Date().toISOString());
    setLista((atual) =>
      (atual ?? []).map((l) =>
        l.id === lead.id ? { ...l, status, enviado_em } : l,
      ),
    );
    const { error } = await clienteNavegador()
      .from("leads_premium")
      .update({ status, enviado_em })
      .eq("id", lead.id);
    if (error) {
      setLista(antes);
      setErro("O status não foi salvo. Tente de novo.");
    }
  }

  async function marcarRetomada(lead: LeadPremium) {
    const retomado_em = new Date().toISOString();
    setLista((atual) =>
      (atual ?? []).map((l) => (l.id === lead.id ? { ...l, retomado_em } : l)),
    );
    const { error } = await clienteNavegador()
      .from("leads_premium")
      .update({ retomado_em })
      .eq("id", lead.id);
    if (error)
      setErro("A retomada não foi registrada. O WhatsApp abriu normalmente.");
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
  const retomados = (lista ?? []).filter((l) => l.retomado_em).length;
  const dia = (iso: string) =>
    new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
    });

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-white/10 pb-4">
        <h1 className="text-3xl font-light tracking-tight">Leads Premium</h1>
        {lista && (
          <span className="tabular text-sm text-ink-3">
            {lista.length} escolhidos a dedo · {enviados} enviados · {retomados}{" "}
            retomados
          </span>
        )}
      </div>
      <p className="mb-8 max-w-3xl text-sm leading-relaxed text-ink-3">
        Negócios bem avaliados no Google, sem site próprio, que você ainda não
        contatou. Cada um tem o motivo da escolha, a mensagem própria e o vídeo
        da demo do site, salvo em {PASTA_VIDEOS} com o nome do comércio. Os
        novos ficam em cima: toque em Iniciar contato. Quem já recebeu fica
        embaixo, com o botão Retomar e a mensagem de retomada daquele lugar.
      </p>

      <div className="mb-8 flex flex-wrap items-center gap-3 text-sm">
        <div
          role="tablist"
          aria-label="Abas dos Leads Premium"
          className="flex rounded-btn border border-white/15 p-1"
        >
          {(
            [
              [
                "contatar",
                `Para contatar (${(lista ?? []).filter((l) => l.status === "novo").length})`,
              ],
              [
                "retomar",
                `Retomar (${(lista ?? []).filter((l) => l.status === "enviado").length})`,
              ],
            ] as [AbaPremium, string][]
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              role="tab"
              aria-selected={aba === valor}
              onClick={() => setAba(valor)}
              className={`rounded-btn px-4 py-1.5 transition ${aba === valor ? "bg-accent text-white" : "text-ink-3 hover:text-ink-2"}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        {aba === "contatar" && (
          <label className="flex cursor-pointer items-center gap-2 text-ink-3">
            <input
              type="checkbox"
              checked={ocultarContatados}
              onChange={(e) => {
                setOcultarContatados(e.target.checked);
                salvarVista({ ocultarContatados: e.target.checked });
              }}
              className="accent-current"
            />
            Ocultar já contatados
          </label>
        )}
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar pelo nome"
          aria-label="Buscar lead pelo nome"
          className="rounded-btn border border-white/15 bg-transparent px-3 py-1 text-ink-2 placeholder:text-ink-3"
        />
        <label className="flex items-center gap-2 text-ink-3">
          Ordem
          <select
            value={ordem}
            onChange={(e) => {
              setOrdem(e.target.value as OrdemPremium);
              salvarVista({ ordem: e.target.value as OrdemPremium });
            }}
            className="rounded-btn border border-white/15 bg-transparent px-2 py-1"
          >
            <option value="chegada" className="bg-neutral-900">
              de chegada
            </option>
            <option value="alfabetica" className="bg-neutral-900">
              alfabética (A a Z)
            </option>
          </select>
        </label>
      </div>

      {erro && <p className="mb-6 text-sm text-red-300">{erro}</p>}
      {!lista && !erro && (
        <p className="py-16 text-center text-sm text-ink-3">Carregando…</p>
      )}
      {lista && lista.length === 0 && (
        <p className="py-16 text-center text-sm text-ink-3">
          Nenhum Lead Premium ainda. Peça ao agente leads escolhidos a dedo.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {filtrarPremium(lista ?? [], {
          aba,
          ocultarContatados,
          ordem,
          busca,
        }).map((l) => {
          const { antes, depois } = partesDaMensagem(l.mensagem);
          const novo = l.status === "novo";
          const retomada = mensagemDeRetomada({
            nome: l.nome,
            elogio: l.elogio_retomada,
            solo: l.solo,
            artigo: l.artigo,
          });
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
                  ★{" "}
                  {Number(l.nota ?? 0)
                    .toFixed(1)
                    .replace(".", ",")}{" "}
                  · {l.avaliacoes} avaliações no Google
                </span>
                <span className="text-ink-3">
                  Hoje o site é: {l.link_atual}
                </span>
                <span className="tabular text-ink-3">{l.telefone}</span>
              </div>

              <p className="text-sm leading-relaxed text-ink-2">
                {l.observacao}
              </p>

              {!novo && aba === "contatar" && (
                <p className="text-sm text-ink-3">
                  Já contatado{l.enviado_em ? ` em ${dia(l.enviado_em)}` : ""}.
                  A mensagem de retomada fica na aba Retomar.
                </p>
              )}

              {aba === "retomar" && (
                <div className="flex flex-col gap-2 text-sm">
                  <span className="text-ink-3">
                    Retomar: o seu WhatsApp abre com esta mensagem escrita
                    {l.retomado_em && (
                      <span className="text-accent-lit">
                        {" "}
                        · retomado em {dia(l.retomado_em)}
                      </span>
                    )}
                  </span>
                  <p className="whitespace-pre-line rounded-card border border-white/10 p-3 leading-relaxed text-ink-2">
                    {retomada}
                  </p>
                  <a
                    href={linkWhatsPremium(l.whatsapp, retomada)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => marcarRetomada(l)}
                    className="rounded-btn bg-accent px-3 py-2 text-center font-medium text-white transition hover:opacity-90"
                  >
                    {l.retomado_em ? "Retomar de novo" : "Retomar"}
                  </a>
                  <span className="text-ink-3">
                    Se responderem, mande o vídeo:{" "}
                    <span className="text-ink-2">
                      {PASTA_VIDEOS}\{l.video_url ?? `${l.nome}.mp4`}
                    </span>
                  </span>
                </div>
              )}

              {novo && (
                <ol className="flex flex-col gap-3 text-sm">
                  <li className="flex flex-col gap-2">
                    <span className="text-ink-3">
                      1. Toque em Iniciar contato: o seu WhatsApp abre com esta
                      mensagem escrita
                    </span>
                    <p className="whitespace-pre-line rounded-card border border-white/10 p-3 leading-relaxed text-ink-2">
                      {antes}
                    </p>
                    <a
                      href={linkWhatsPremium(l.whatsapp, antes)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        l.status === "novo" && mudarStatus(l, "enviado")
                      }
                      className="rounded-btn bg-accent px-3 py-2 text-center font-medium text-white transition hover:opacity-90"
                    >
                      Iniciar contato
                    </a>
                  </li>
                  {l.mensagem_video ? (
                    <li className="flex flex-col gap-2">
                      <span className="text-ink-3">
                        2. Quando disserem que sim, mande o vídeo (
                        <span className="text-ink-2">
                          {PASTA_VIDEOS}\{l.video_url ?? `${l.nome}.mp4`}
                        </span>
                        ) com este texto
                      </span>
                      <p className="whitespace-pre-line rounded-card border border-white/10 p-3 leading-relaxed text-ink-2">
                        {l.mensagem_video}
                      </p>
                      <button
                        onClick={() =>
                          copiar(l.mensagem_video ?? "", l.id + "-video")
                        }
                        className="rounded-btn border border-white/15 px-3 py-2 transition hover:border-white/30"
                      >
                        {copiado === l.id + "-video"
                          ? "Copiado"
                          : "Copiar o texto do vídeo"}
                      </button>
                    </li>
                  ) : l.video_url ? (
                    <li className="text-ink-3">
                      2. Envie a mensagem e, logo depois, o vídeo:{" "}
                      <span className="text-ink-2">
                        {PASTA_VIDEOS}\{l.video_url}
                      </span>
                    </li>
                  ) : (
                    // Sem vídeo ainda (lote 4 em diante): a mensagem oferece
                    // montar a demo, e ela só é feita para quem disser que sim.
                    <li className="text-ink-3">
                      2. A mensagem pergunta se pode montar a demonstração.
                      Quando disserem que sim, peça o vídeo de{" "}
                      <span className="text-ink-2">{l.nome}</span> ao agente.
                    </li>
                  )}
                  {depois && (
                    <li className="flex flex-col gap-2">
                      <span className="text-ink-3">3. O fechamento</span>
                      <p className="whitespace-pre-line rounded-card border border-white/10 p-3 leading-relaxed text-ink-2">
                        {depois}
                      </p>
                      <button
                        onClick={() => copiar(depois, l.id)}
                        className="rounded-btn border border-white/15 px-3 py-2 transition hover:border-white/30"
                      >
                        {copiado === l.id ? "Copiado" : "Copiar o fechamento"}
                      </button>
                    </li>
                  )}
                </ol>
              )}

              <details className="rounded-card border border-white/10 p-3 text-sm">
                <summary className="cursor-pointer font-medium text-ink-2">
                  Se responderem: o que mandar
                </summary>
                <div className="mt-3 flex flex-col gap-4">
                  {roteiroDeResposta({ nome: l.nome, nicho: l.nicho }).map(
                    (r) => {
                      const chave = `${l.id}-${r.situacao}`;
                      return (
                        <div key={chave} className="flex flex-col gap-2">
                          <span className="text-accent-lit">{r.situacao}</span>
                          <p className="whitespace-pre-line leading-relaxed text-ink-2">
                            {r.texto}
                          </p>
                          <button
                            onClick={() => copiar(r.texto, chave)}
                            className="self-start rounded-btn border border-white/15 px-3 py-1.5 transition hover:border-white/30"
                          >
                            {copiado === chave ? "Copiado" : "Copiar resposta"}
                          </button>
                        </div>
                      );
                    },
                  )}
                </div>
              </details>
            </article>
          );
        })}
      </div>
    </section>
  );
}
