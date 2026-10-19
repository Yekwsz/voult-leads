"use client";

import { useEffect, useState } from "react";
import {
  linkWhatsPremium,
  mensagemDeRetomada,
  filtrarPremium,
  type AbaPremium,
  type OrdemPremium,
  type VideoPremium,
  partesDaMensagem,
  PEDEM_RETORNO,
  roteiroDeResposta,
  mensagemInicial,
  varianteDoLead,
  funilPorGrupo,
  segmentoDoNicho,
  periodoDoEnvio,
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

/// 09/10: o funil passou a separar quem não viu (enviado), quem viu e não
/// respondeu (visto) e quem repassou para o responsável (encaminhou). Sem essa
/// marcação não dá para saber onde a prospecção está vazando.
type Status =
  | "novo"
  | "enviado"
  | "visto"
  | "respondeu"
  | "encaminhou"
  | "reuniao"
  | "fechou"
  | "perdeu";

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
  decisor: string | null;
  retomadas: number;
  curto: string | null;
  versao: string | null;
};

const STATUS: Record<Status, string> = {
  novo: "Novo",
  enviado: "Enviado, não viu",
  visto: "Viu, não respondeu",
  respondeu: "Respondeu",
  encaminhou: "Encaminhou ao responsável",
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
  // abre sempre em "Com vídeo", para não misturar com quem ainda não tem
  const [video, setVideo] = useState<VideoPremium>("com");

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
        "id, slug, nome, nicho, nota, avaliacoes, telefone, whatsapp, endereco, link_atual, observacao, mensagem, video_url, status, enviado_em, elogio_retomada, solo, mensagem_video, retomado_em, artigo, decisor, retomadas, curto, versao",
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

  // extra: no envio, grava a versão e o texto que saiu, para o funil comparar
  async function mudarStatus(
    lead: LeadPremium,
    status: Status,
    extra: { versao?: string; mensagem?: string } = {},
  ) {
    const antes = lista;
    const enviado_em =
      status === "novo" ? null : (lead.enviado_em ?? new Date().toISOString());
    setLista((atual) =>
      (atual ?? []).map((l) =>
        l.id === lead.id ? { ...l, status, enviado_em, ...extra } : l,
      ),
    );
    const { error } = await clienteNavegador()
      .from("leads_premium")
      .update({ status, enviado_em, ...extra })
      .eq("id", lead.id);
    if (error) {
      setLista(antes);
      setErro("O status não foi salvo. Tente de novo.");
    }
  }

  async function marcarRetomada(lead: LeadPremium) {
    const retomado_em = new Date().toISOString();
    const retomadas = Math.min(2, (lead.retomadas ?? 0) + 1);
    setLista((atual) =>
      (atual ?? []).map((l) =>
        l.id === lead.id ? { ...l, retomado_em, retomadas } : l,
      ),
    );
    const { error } = await clienteNavegador()
      .from("leads_premium")
      .update({ retomado_em, retomadas })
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
  // o funil: onde a prospecção está vazando
  const conta = (s: Status) =>
    (lista ?? []).filter((l) => l.status === s).length;
  const funil: [string, number][] = [
    ["não viram", conta("enviado")],
    ["viram e não responderam", conta("visto")],
    ["encaminharam", conta("encaminhou")],
    ["responderam", conta("respondeu")],
    ["reunião", conta("reuniao")],
    ["fecharam", conta("fechou")],
    ["não quiseram", conta("perdeu")],
  ];
  // o mesmo funil cortado por nicho, horário e versão: onde funciona
  const cortes: [string, ReturnType<typeof funilPorGrupo>][] = [
    ["Nicho", funilPorGrupo(lista ?? [], (l) => segmentoDoNicho(l.nicho))],
    [
      "Quando saiu",
      funilPorGrupo(lista ?? [], (l) => periodoDoEnvio(l.enviado_em)),
    ],
    [
      "Versão da mensagem",
      funilPorGrupo(lista ?? [], (l) => l.versao ?? "antiga"),
    ],
  ];
  const pct = (a: number, b: number) =>
    b ? `${Math.round((a / b) * 100)}%` : "-";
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
      {lista && enviados > 0 && (
        <p className="tabular mb-6 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-3">
          {funil.map(([rotulo, n]) => (
            <span key={rotulo}>
              <span className="text-ink-2">{n}</span> {rotulo}
            </span>
          ))}
        </p>
      )}
      {lista && enviados > 0 && (
        <details className="mb-8 rounded-card border border-white/10 p-4 text-sm">
          <summary className="cursor-pointer font-medium text-ink-2">
            Onde a prospecção funciona (abriram e responderam, por grupo)
          </summary>
          <p className="mt-3 max-w-3xl text-ink-3">
            Abriram: viram a mensagem (tique azul). Responderam: a conta é sobre
            quem abriu, porque quem não abriu nem leu o texto. Grupo com menos
            de 10 envios ainda não diz muita coisa.
          </p>
          <div className="mt-4 grid gap-6 md:grid-cols-3">
            {cortes.map(([titulo, linhas]) => (
              <table key={titulo} className="tabular w-full text-left">
                <caption className="mb-2 text-left text-accent-lit">
                  {titulo}
                </caption>
                <thead className="text-ink-3">
                  <tr>
                    <th className="font-normal">grupo</th>
                    <th className="font-normal">enviados</th>
                    <th className="font-normal">abriram</th>
                    <th className="font-normal">responderam</th>
                  </tr>
                </thead>
                <tbody className="text-ink-2">
                  {linhas.map((x) => (
                    <tr key={x.grupo} className="border-t border-white/10">
                      <td className="py-1 pr-2">{x.grupo}</td>
                      <td>{x.enviados}</td>
                      <td>{pct(x.abriram, x.enviados)}</td>
                      <td>{pct(x.responderam, x.abriram)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        </details>
      )}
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
                `Retomar (${(lista ?? []).filter((l) => PEDEM_RETORNO.includes(l.status)).length})`,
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
          <div
            role="tablist"
            aria-label="Filtro por vídeo"
            className="flex rounded-btn border border-white/15 p-1"
          >
            {(["com", "sem", "todos"] as VideoPremium[]).map((v) => {
              const n = filtrarPremium(lista ?? [], {
                aba,
                ocultarContatados,
                ordem,
                busca,
                video: v,
              }).length;
              const nome = { com: "Com vídeo", sem: "Sem vídeo", todos: "Todos" }[v];
              return (
                <button
                  key={v}
                  role="tab"
                  aria-selected={video === v}
                  onClick={() => setVideo(v)}
                  className={`rounded-btn px-4 py-1.5 transition ${video === v ? "bg-accent text-white" : "text-ink-3 hover:text-ink-2"}`}
                >
                  {nome} ({n})
                </button>
              );
            })}
          </div>
        )}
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
          video,
        }).map((l) => {
          const { antes, depois } = partesDaMensagem(l.mensagem);
          const novo = l.status === "novo";
          const proximaRetomada = (l.retomadas ?? 0) >= 1 ? 2 : 1;
          const retomada = mensagemDeRetomada(
            {
              nome: l.nome,
              solo: l.solo,
              artigo: l.artigo,
              decisor: l.decisor,
            },
            proximaRetomada,
          );
          // novos: a legenda é a versão 5, montada com os dados do lead
          const variante = varianteDoLead(l);
          const legenda = novo ? mensagemInicial(l, variante) : antes;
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
                  {(l.retomadas ?? 0) >= 2 ? (
                    <p className="text-ink-3">
                      Já recebeu os 2 retornos
                      {l.retomado_em
                        ? ` (o último em ${dia(l.retomado_em)})`
                        : ""}
                      . Não mande mais nada: mensagem sem resposta conta no
                      limite do WhatsApp. Se responderem, use o roteiro abaixo.
                    </p>
                  ) : (
                    <>
                      <span className="text-ink-3">
                        {proximaRetomada === 1
                          ? "1º retorno (2 dias depois do envio): o seu WhatsApp abre com esta mensagem escrita"
                          : "2º e último retorno (5 a 6 dias depois): o seu WhatsApp abre com esta mensagem escrita"}
                        {l.retomado_em && (
                          <span className="text-accent-lit">
                            {" "}
                            · 1º retorno em {dia(l.retomado_em)}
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
                        {proximaRetomada === 1
                          ? "Mandar o 1º retorno"
                          : "Mandar o último retorno"}
                      </a>
                    </>
                  )}
                  <span className="text-ink-3">
                    Antes de retomar, marque no status se viram (tique azul) ou
                    não (tique cinza): é assim que o funil mostra o que falha.
                  </span>
                </div>
              )}

              {novo && (
                <ol className="flex flex-col gap-3 text-sm">
                  {l.video_url ? (
                    <>
                      {/* 09/10: o vídeo vai PRIMEIRO, com o texto como legenda.
                          Assim a conversa aparece na lista do WhatsApp com a
                          frase "Montei uma ideia de site para a X", e não com
                          "Vídeo" de um número desconhecido, que ninguém abre. */}
                      <li className="flex flex-col gap-2">
                        <span className="text-ink-3">
                          1. Toque em Abrir conversa (melhor de terça a quinta,
                          das 9h às 11h ou das 14h às 16h).
                        </span>
                        <a
                          href={`https://wa.me/${String(l.whatsapp ?? "").replace(/\D/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            l.status === "novo" &&
                            mudarStatus(l, "enviado", {
                              versao: `v5-${variante}`,
                              mensagem: legenda,
                            })
                          }
                          className="rounded-btn bg-accent px-3 py-2 text-center font-medium text-white transition hover:opacity-90"
                        >
                          Abrir conversa
                        </a>
                      </li>
                      <li className="flex flex-col gap-2">
                        <span className="text-ink-3">
                          2. Anexe o vídeo{" "}
                          <span className="text-ink-2">
                            {PASTA_VIDEOS}\{l.video_url}
                          </span>{" "}
                          e cole esta legenda nele. Vai tudo numa mensagem só.
                        </span>
                        <p className="whitespace-pre-line rounded-card border border-white/10 p-3 leading-relaxed text-ink-2">
                          {legenda}
                        </p>
                        <button
                          onClick={() => copiar(legenda, l.id + "-legenda")}
                          className="rounded-btn border border-white/15 px-3 py-2 transition hover:border-white/30"
                        >
                          {copiado === l.id + "-legenda"
                            ? "Copiado"
                            : "Copiar a legenda"}
                        </button>
                      </li>
                    </>
                  ) : (
                    // Sem vídeo ainda: a mensagem vai sozinha pelo link.
                    <li className="flex flex-col gap-2">
                      <span className="text-ink-3">
                        1. Toque em Iniciar contato: o seu WhatsApp abre com
                        esta mensagem escrita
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
                  {roteiroDeResposta({
                    nome: l.nome,
                    nicho: l.nicho,
                    decisor: l.decisor,
                  }).map((r) => {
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
