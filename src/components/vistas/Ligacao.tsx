"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Phone } from "lucide-react";
import {
  PRIORIDADE_LIGACAO,
  buscarNaLigacao,
  cidadeDaLigacao,
  mudancaDeStatus,
  numeroParaLigar,
  ordenarParaLigacao,
  telefoneLegivel,
} from "@/lib/premium";
import {
  anotacaoVazia,
  anotar,
  lerAnotacoes,
  lerRegistro,
  registrarLigacao,
  registroVazio,
  type Anotacao,
  type Anotacoes,
  type RegistroLigacao,
} from "@/lib/ligacao-local";
import { dividirRoteiro, preencherOferta, type BlocoRoteiro } from "@/lib/roteiro-ligacao";
import { ROTEIRO_LIGACAO_MD } from "@/lib/roteiro-ligacao-texto";
import { clienteNavegador } from "@/lib/supabase/navegador";
import {
  COLUNAS,
  STATUS,
  type LeadPremium,
  type Status,
} from "./LeadsPremium";
import { gravarLeadPremium } from "./gravar-premium";

/// ══════════════════════════════════════════════════════════════
///  LIGAÇÃO
/// ══════════════════════════════════════════════════════════════
///
///  Decisão do Pietro (25/10/2026): prospectar por WhatsApp e também por
///  ligação. A fila é a dos Leads (camada "padrao"), só que ordenada para
///  quem vale ligar primeiro: respondeu, encaminhou, viu, enviou, novo. O
///  roteiro vem de docs/roteiro-ligacao.md (embutido no build por
///  `npm run roteiro`) e fica no alto, recolhível, para ficar aberto durante
///  a chamada.
///
///  "Ligações de hoje" e a data da última ligação de cada lead ficam só neste
///  navegador (localStorage); o banco não ganha coluna. O status e a
///  observação, sim, são os mesmos da aba Leads.

const SECOES = dividirRoteiro(preencherOferta(ROTEIRO_LIGACAO_MD));
const CHAVE_LOCAL = "ligacao-registro";
const CHAVE_ROTEIRO = "ligacao-roteiro-aberto";
const CHAVE_ANOTACOES = "ligacao-anotacoes";

const ROTULO_FAIXA: Record<(typeof PRIORIDADE_LIGACAO)[number], string> = {
  respondeu: "Respondeu",
  encaminhou: "Encaminhou",
  visto: "Viu",
  enviado: "Enviado",
  novo: "Novo",
};

/// Bolinha do status no card: verde para quem respondeu, laranja para quem já
/// está em conversa ou viu, cinza para o resto. O laranja é só ação.
const PONTO: Record<string, string> = {
  respondeu: "bg-ok",
  encaminhou: "bg-accent-lit",
  visto: "bg-accent-lit",
  enviado: "bg-white/30",
  novo: "bg-white/15",
};

const FOCO_BOTAO =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-btn px-4 text-sm font-medium transition";
const BOTAO_LEVE = `${FOCO_BOTAO} border border-white/15 text-ink-2 hover:border-white/30`;

type ResultadoLigacao =
  | "atendeu"
  | "nao-atendeu"
  | "marcou"
  | "whatsapp"
  | "fechou"
  | "sem-interesse";
const RESULTADOS: [ResultadoLigacao, string][] = [
  ["atendeu", "Atendeu"],
  ["nao-atendeu", "Não atendeu"],
  ["marcou", "Marcou retorno"],
  ["whatsapp", "Pediu no WhatsApp"],
  ["fechou", "Fechou"],
  ["sem-interesse", "Sem interesse"],
];
/// Só os resultados que mudam a situação do lead gravam status; atender ou
/// não atender só contam a ligação do dia.
const STATUS_DO_RESULTADO: Partial<Record<ResultadoLigacao, Status>> = {
  marcou: "reuniao",
  whatsapp: "respondeu",
  fechou: "fechou",
  "sem-interesse": "perdeu",
};

function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

/// **negrito** dentro de uma linha do roteiro.
function Inline({ texto }: { texto: string }) {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("**") ? (
      <strong key={i} className="font-medium text-off">
        {p.slice(2, -2)}
      </strong>
    ) : (
      p
    ),
  );
}

function BlocoDoRoteiro({ b }: { b: BlocoRoteiro }) {
  if (b.tipo === "subtitulo")
    return (
      <h4 className="mt-2 text-sm font-medium text-accent-lit">{b.texto}</h4>
    );
  if (b.tipo === "fala")
    return (
      <blockquote className="whitespace-pre-line rounded-r-card border-l-2 border-accent bg-white/[0.04] py-3 pl-4 pr-3 text-base leading-relaxed text-off">
        {b.texto}
      </blockquote>
    );
  const linhas = b.texto.split("\n");
  if (linhas.every((l) => l.startsWith("- ")))
    return (
      <ul className="flex flex-col gap-1.5 pl-5 text-sm leading-relaxed text-ink-2 [list-style:disc]">
        {linhas.map((l) => (
          <li key={l}>
            <Inline texto={l.slice(2)} />
          </li>
        ))}
      </ul>
    );
  return (
    <p className="whitespace-pre-line text-sm leading-relaxed text-ink-3">
      <Inline texto={b.texto} />
    </p>
  );
}

function Roteiro() {
  // A aba só monta depois de um clique (o painel abre no dashboard), então ler
  // o localStorage na criação do estado não gera diferença com o servidor.
  const [aberto, setAberto] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_ROTEIRO) !== "0";
    } catch {
      return true;
    }
  });
  const [secoes, setSecoes] = useState<Set<number>>(() => new Set([1]));

  function alternarPainel() {
    const novo = !aberto;
    setAberto(novo);
    try {
      localStorage.setItem(CHAVE_ROTEIRO, novo ? "1" : "0");
    } catch {}
  }

  function alternar(n: number) {
    setSecoes((atual) => {
      const novo = new Set(atual);
      if (novo.has(n)) novo.delete(n);
      else novo.add(n);
      return novo;
    });
  }

  const todasAbertas = secoes.size === SECOES.length;

  return (
    <section
      aria-label="Roteiro de ligação"
      className="painel mb-8 overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
        <button
          type="button"
          onClick={alternarPainel}
          aria-expanded={aberto}
          aria-controls="roteiro-corpo"
          className="flex min-h-[44px] items-center gap-3 text-left"
        >
          <ChevronDown
            className={`h-5 w-5 shrink-0 text-ink-3 transition-transform ${aberto ? "" : "-rotate-90"}`}
            aria-hidden
          />
          <span className="text-lg font-medium">Roteiro de ligação</span>
          <span className="tabular text-sm text-ink-3">
            {SECOES.length} partes
          </span>
        </button>
        {aberto && (
          <button
            type="button"
            onClick={() =>
              setSecoes(
                todasAbertas ? new Set() : new Set(SECOES.map((s) => s.numero)),
              )
            }
            className={BOTAO_LEVE}
          >
            {todasAbertas ? "Recolher tudo" : "Abrir tudo"}
          </button>
        )}
      </div>

      {aberto && (
        <div
          id="roteiro-corpo"
          className="max-h-[70vh] overflow-y-auto border-t border-white/10"
        >
          {SECOES.map((s) => {
            const livre = secoes.has(s.numero);
            return (
              <div key={s.numero} className="border-b border-white/10 last:border-b-0">
                <button
                  type="button"
                  onClick={() => alternar(s.numero)}
                  aria-expanded={livre}
                  aria-controls={`roteiro-${s.numero}`}
                  className="flex min-h-[48px] w-full items-center gap-3 px-4 py-2 text-left transition hover:bg-white/[0.03] sm:px-6"
                >
                  <span className="tabular w-6 shrink-0 text-sm text-accent-lit">
                    {s.numero}
                  </span>
                  <span className="flex-1 font-medium text-ink-2">{s.titulo}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-ink-3 transition-transform ${livre ? "rotate-180" : ""}`}
                    aria-hidden
                  />
                </button>
                {livre && (
                  <div
                    id={`roteiro-${s.numero}`}
                    className="flex flex-col gap-3 px-4 pb-5 pt-1 sm:pl-[60px] sm:pr-6"
                  >
                    {s.blocos.map((b, i) => (
                      <BlocoDoRoteiro key={i} b={b} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function Ligacao() {
  const [lista, setLista] = useState<LeadPremium[] | null>(null);
  const [erro, setErro] = useState("");
  const [faixa, setFaixa] = useState<Status | "todos">("todos");
  const [busca, setBusca] = useState("");
  const [registro, setRegistro] = useState<RegistroLigacao>(() => {
    try {
      return lerRegistro(localStorage.getItem(CHAVE_LOCAL));
    } catch {
      return registroVazio();
    }
  });
  const [copiado, setCopiado] = useState("");
  const [anotacoes, setAnotacoes] = useState<Anotacoes>(() => {
    try {
      return lerAnotacoes(localStorage.getItem(CHAVE_ANOTACOES));
    } catch {
      return {};
    }
  });

  function mudarAnotacao(lead: LeadPremium, mudanca: Partial<Omit<Anotacao, "em">>) {
    setAnotacoes((atual) => {
      const novo = anotar(atual, lead.id, mudanca);
      try {
        localStorage.setItem(CHAVE_ANOTACOES, JSON.stringify(novo));
      } catch {}
      return novo;
    });
  }

  useEffect(() => {
    clienteNavegador()
      .from("leads_premium")
      .select(COLUNAS)
      .eq("camada", "padrao")
      .order("criado_em", { ascending: true })
      .then(({ data, error }) => {
        if (error)
          setErro("Não consegui carregar a lista de ligação. Recarregue a página.");
        else setLista((data ?? []) as LeadPremium[]);
      });
  }, []);

  /// Mesma gravação da aba Leads: a tela muda na hora e volta só os campos
  /// daquele lead se o banco recusar.
  async function gravar(lead: LeadPremium, mudanca: Partial<LeadPremium>) {
    setErro("");
    setLista((atual) =>
      (atual ?? []).map((l) => (l.id === lead.id ? { ...l, ...mudanca } : l)),
    );
    const r = await gravarLeadPremium(lead, mudanca);
    if (!r.ok) {
      setLista((atual) =>
        (atual ?? []).map((l) => (l.id === lead.id ? { ...l, ...r.desfazer } : l)),
      );
      setErro("O status não foi salvo. Tente de novo.");
    }
  }

  function mudarStatus(lead: LeadPremium, status: Status) {
    const m = mudancaDeStatus(lead, status);
    if (!m) return;
    if (m.confirmar && !window.confirm(m.confirmar)) return;
    void gravar(lead, m.mudanca as Partial<LeadPremium>);
  }

  function marquei(lead: LeadPremium) {
    // Mesma chamada (resultado depois de "Marquei ligação") não soma de novo.
    const novo = registrarLigacao(registro, lead.id);
    setRegistro(novo);
    try {
      localStorage.setItem(CHAVE_LOCAL, JSON.stringify(novo));
    } catch {}
  }

  /// Resultado da ligação em 1 toque: conta a ligação do dia e, quando o
  /// resultado muda a situação do lead, grava o status (mesma regra da aba Leads).
  function resultado(lead: LeadPremium, tipo: ResultadoLigacao) {
    marquei(lead);
    const status = STATUS_DO_RESULTADO[tipo];
    if (status) mudarStatus(lead, status);
  }

  async function copiar(lead: LeadPremium, texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(lead.id);
      setTimeout(() => setCopiado((c) => (c === lead.id ? "" : c)), 2000);
    } catch {
      setErro("Não deu para copiar. Selecione o número e copie à mão.");
    }
  }

  const fila = useMemo(() => ordenarParaLigacao(lista ?? []), [lista]);
  const achados = useMemo(() => buscarNaLigacao(fila, busca), [fila, busca]);
  const contagem = (s: Status) => achados.filter((l) => l.status === s).length;
  const visiveis = faixa === "todos" ? achados : achados.filter((l) => l.status === faixa);

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-3xl font-light tracking-tight">Ligação</h1>
          <p className="mt-1 text-sm text-ink-3">
            {lista
              ? `${fila.length} para ligar, de quem respondeu a quem nunca foi contatado`
              : "Carregando a lista"}
          </p>
        </div>
        <div className="text-right" aria-live="polite">
          <div className="tabular text-5xl font-light leading-none text-accent-lit">
            {registro.hoje}
          </div>
          <div className="mt-1 text-sm text-ink-3">
            {registro.hoje === 1 ? "ligação feita hoje" : "ligações feitas hoje"}
          </div>
        </div>
      </div>

      <Roteiro />

      <div className="mb-6 flex flex-col gap-4">
        <div
          role="group"
          aria-label="Filtrar por status"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {([["todos", "Todos", achados.length]] as const)
            .concat(
              PRIORIDADE_LIGACAO.map((s) => [s, ROTULO_FAIXA[s], contagem(s)] as never),
            )
            .map(([valor, rotulo, n]) => (
              <button
                key={valor}
                type="button"
                aria-pressed={faixa === valor}
                onClick={() => setFaixa(valor as Status | "todos")}
                className={`${FOCO_BOTAO} shrink-0 gap-2 border ${
                  faixa === valor
                    ? "border-transparent bg-accent text-white"
                    : "border-white/15 text-ink-2 hover:border-white/30"
                }`}
              >
                {rotulo}
                <span className="tabular opacity-70">{n}</span>
              </button>
            ))}
        </div>
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome ou telefone"
          aria-label="Buscar por nome ou telefone"
          className="min-h-[44px] w-full rounded-btn border border-white/15 bg-transparent px-4 text-ink-2 placeholder:text-ink-3 sm:max-w-md"
        />
      </div>

      {erro && (
        <p role="alert" className="mb-6 text-sm text-red-300">
          {erro}
        </p>
      )}
      {!lista && !erro && (
        <p className="py-16 text-center text-sm text-ink-3">Carregando…</p>
      )}
      {lista && visiveis.length === 0 && (
        <p className="py-16 text-center text-sm text-ink-3">
          {lista.length === 0
            ? "Nenhum lead na lista ainda."
            : "Nenhum lead com esse filtro."}
        </p>
      )}

      <ul className="grid gap-5 lg:grid-cols-2">
        {visiveis.map((l) => {
          const numero = numeroParaLigar(l.telefone) || numeroParaLigar(l.whatsapp);
          const exibido = telefoneLegivel(numero || l.telefone || l.whatsapp);
          const cidade = cidadeDaLigacao(l.endereco);
          const ultima = registro.ultima[l.id];
          return (
            <li key={l.id} className="painel flex flex-col gap-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-lg font-medium">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${PONTO[l.status] ?? "bg-white/15"}`}
                      aria-hidden
                    />
                    <span className="break-words">{l.nome}</span>
                  </h3>
                  <p className="mt-1 text-sm text-ink-3">
                    {[cidade, l.nicho].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <select
                  value={l.status}
                  onChange={(e) => mudarStatus(l, e.target.value as Status)}
                  aria-label={`Status de ${l.nome}`}
                  className="min-h-[44px] rounded-btn border border-white/15 bg-transparent px-3 text-sm"
                >
                  {(Object.keys(STATUS) as Status[]).map((s) => (
                    <option key={s} value={s} className="bg-neutral-900">
                      {STATUS[s]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="tabular break-all text-3xl font-light tracking-tight sm:text-4xl">
                  {exibido || "Sem telefone"}
                </p>
                {l.nota != null && (
                  <p className="tabular mt-1 text-sm text-accent-lit">
                    ★ {Number(l.nota).toFixed(1).replace(".", ",")}
                    {l.avaliacoes != null && (
                      <span className="text-ink-3"> · {l.avaliacoes} avaliações</span>
                    )}
                  </p>
                )}
              </div>

              {numero ? (
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`tel:${numero}`}
                    className={`${FOCO_BOTAO} flex-1 bg-accent-cta text-white sm:flex-none sm:min-w-[140px]`}
                  >
                    <Phone className="h-4 w-4" aria-hidden />
                    Ligar
                  </a>
                  <button
                    type="button"
                    onClick={() => void copiar(l, exibido)}
                    className={BOTAO_LEVE}
                  >
                    {copiado === l.id ? (
                      <Check className="h-4 w-4" aria-hidden />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden />
                    )}
                    {copiado === l.id ? "Copiado" : "Copiar número"}
                  </button>
                  <button
                    type="button"
                    onClick={() => marquei(l)}
                    className={BOTAO_LEVE}
                  >
                    Marquei ligação
                  </button>
                  <div
                    role="group"
                    aria-label={`Resultado da ligação para ${l.nome}`}
                    className="flex w-full flex-wrap gap-2 pt-1"
                  >
                    {RESULTADOS.map(([tipo, rotulo]) => (
                      <button
                        key={tipo}
                        type="button"
                        onClick={() => resultado(l, tipo)}
                        className={BOTAO_LEVE}
                      >
                        {rotulo}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-ink-3">
                  Sem número de telefone válido para ligar. Confira o cadastro.
                </p>
              )}

              <QuadroAnotacao
                lead={l}
                anotacao={anotacoes[l.id] ?? anotacaoVazia()}
                onMudar={(m) => mudarAnotacao(l, m)}
              />

              {ultima && (
                <p className="tabular text-sm text-ink-3">
                  Última ligação: {dataHora(ultima)}
                </p>
              )}
              {l.observacao && (
                <p className="text-sm leading-relaxed text-ink-2">{l.observacao}</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/// Quadro de anotação por ligação (parte 8 do roteiro): atendeu, falou com o
/// dono, interesse, próximo passo e data. Fica só neste navegador.
function QuadroAnotacao({
  lead,
  anotacao,
  onMudar,
}: {
  lead: LeadPremium;
  anotacao: Anotacao;
  onMudar: (m: Partial<Omit<Anotacao, "em">>) => void;
}) {
  const opcoes = <K extends "atendeu" | "falouComDono" | "interesse">(
    campo: K,
    rotulo: string,
    valores: [Anotacao[K], string][],
  ) => (
    <div role="group" aria-label={`${rotulo}, ${lead.nome}`} className="flex flex-wrap items-center gap-2">
      <span className="w-28 shrink-0 text-ink-3">{rotulo}</span>
      {valores.map(([valor, texto]) => {
        const ativo = anotacao[campo] === valor;
        return (
          <button
            key={valor}
            type="button"
            aria-pressed={ativo}
            onClick={() => onMudar({ [campo]: ativo ? "" : valor } as Partial<Anotacao>)}
            className={`min-h-[36px] rounded-btn border px-3 transition ${
              ativo
                ? "border-transparent bg-accent text-white"
                : "border-white/15 text-ink-2 hover:border-white/30"
            }`}
          >
            {texto}
          </button>
        );
      })}
    </div>
  );

  return (
    <fieldset className="flex flex-col gap-2.5 rounded-card border border-white/10 p-4 text-sm">
      <legend className="px-1 text-ink-3">Anotação da ligação</legend>
      {opcoes("atendeu", "Atendeu", [["sim", "Sim"], ["nao", "Não"]])}
      {opcoes("falouComDono", "Falou com o dono", [["sim", "Sim"], ["nao", "Não"]])}
      {opcoes("interesse", "Interesse", [
        ["alto", "Alto"],
        ["medio", "Médio"],
        ["baixo", "Baixo"],
        ["nenhum", "Nenhum"],
      ])}
      <label className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
        <span className="w-28 shrink-0 text-ink-3">Próximo passo</span>
        <input
          type="text"
          value={anotacao.proximoPasso}
          onChange={(e) => onMudar({ proximoPasso: e.target.value })}
          maxLength={300}
          placeholder="Ex.: mandar a chave do Pix"
          className="min-h-[40px] flex-1 rounded-btn border border-white/15 bg-transparent px-3 text-ink-2 placeholder:text-ink-3"
        />
      </label>
      <label className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
        <span className="w-28 shrink-0 text-ink-3">Data</span>
        <input
          type="date"
          value={anotacao.data}
          onChange={(e) => onMudar({ data: e.target.value })}
          className="min-h-[40px] rounded-btn border border-white/15 bg-transparent px-3 text-ink-2 [color-scheme:dark]"
        />
      </label>
    </fieldset>
  );
}
