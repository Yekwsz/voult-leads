"use client";

import { useEffect, useMemo, useState } from "react";
import { ModalContato } from "./ModalContato";
import { ModalImportar } from "./ModalImportar";
import { VoultMark } from "./VoultMark";
import {
  carregarBusca,
  carregarEstado,
  carregarLeads,
  carregarRemetente,
  salvarBusca,
  salvarEstado,
  salvarLeads,
  salvarRemetente,
} from "@/lib/armazenamento";
import type { EstadoLead } from "@/lib/armazenamento";
import { UFS } from "@/lib/estados";
import { paraCSV } from "@/lib/importacao";
import { MOTIVO_LABEL, detectarMotivo } from "@/lib/motivo";
import { STATUS_LABEL } from "@/lib/tipos";
import type { Lead, Negocio, StatusLead } from "@/lib/tipos";
import { formatarTelefone } from "@/lib/whatsapp";

const STATUS: StatusLead[] = ["novo", "contatado", "respondeu", "em_negociacao", "fechou", "perdeu"];

const NICHOS_SUGERIDOS = [
  "clínica de estética",
  "consultório odontológico",
  "fisioterapia",
  "salão de beleza",
  "pet shop",
  "oficina mecânica",
  "escritório de advocacia",
  "escritório de contabilidade",
];

function baixarCSV(leads: Lead[]) {
  const blob = new Blob([paraCSV(leads)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `voult-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function PainelLeads() {
  const [nichos, setNichos] = useState<string[]>([]);
  const [nichoDigitado, setNichoDigitado] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");
  const [remetente, setRemetente] = useState("");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [estado, setEstado] = useState<Record<string, EstadoLead>>({});
  const [origem, setOrigem] = useState<"places" | "exemplo" | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [soSemSite, setSoSemSite] = useState(true);
  const [escondeTratados, setEscondeTratados] = useState(false);
  const [aberto, setAberto] = useState<Lead | null>(null);
  const [importando, setImportando] = useState(false);

  useEffect(() => {
    setEstado(carregarEstado());
    setRemetente(carregarRemetente());
    setLeads(carregarLeads());
    const busca = carregarBusca();
    setCidade(busca.cidade);
    setUf(busca.uf);
    setNichos(busca.nichos);
  }, []);

  /// Guardar cidade, estado e nichos evita redigitar tudo a cada reload.
  useEffect(() => {
    if (cidade || uf || nichos.length) salvarBusca({ cidade, uf, nichos });
  }, [cidade, uf, nichos]);

  function guardarLeads(novos: Lead[]) {
    setLeads(novos);
    salvarLeads(novos);
  }

  /// Acumula em vez de substituir: cada busca soma à lista, sem repetir negócio.
  function acrescentar(novos: Lead[]) {
    const porId = new Map(leads.map((l) => [l.negocio.placeId, l]));
    for (const lead of novos) if (!porId.has(lead.negocio.placeId)) porId.set(lead.negocio.placeId, lead);
    guardarLeads([...porId.values()]);
  }

  function atualizarEstado(placeId: string, mudanca: Partial<EstadoLead>) {
    setEstado((anterior) => {
      const atual = anterior[placeId] ?? { status: "novo" as StatusLead, anotacao: "", contatadoEm: null };
      const novo = { ...anterior, [placeId]: { ...atual, ...mudanca } };
      salvarEstado(novo);
      return novo;
    });
  }

  function adicionarNicho(texto: string) {
    const limpo = texto.trim().replace(/,$/, "");
    if (limpo.length < 2 || nichos.includes(limpo) || nichos.length >= 12) return;
    setNichos([...nichos, limpo]);
    setNichoDigitado("");
  }

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    const todos = nichoDigitado.trim() ? [...nichos, nichoDigitado.trim()] : nichos;
    if (todos.length === 0 || !cidade.trim() || !uf) {
      setErro("Escolha ao menos um nicho, a cidade e o estado.");
      return;
    }
    setNichos(todos);
    setNichoDigitado("");
    setCarregando(true);
    setErro(null);
    try {
      const resposta = await fetch("/api/buscar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categorias: todos, cidade, uf }),
      });
      const dados = await resposta.json();
      if (!resposta.ok) throw new Error(dados.erro ?? "Falha na busca");
      acrescentar(dados.leads);
      setOrigem(dados.origem);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha na busca");
    } finally {
      setCarregando(false);
    }
  }

  async function importar(negocios: Negocio[]) {
    setImportando(false);
    const novos: Lead[] = negocios.map((negocio) => ({
      negocio,
      diagnostico: null,
      status: "novo",
      anotacao: "",
      contatadoEm: null,
    }));
    acrescentar(novos);

    const comSite = novos.filter((l) => l.negocio.site);
    if (comSite.length === 0) return;

    setCarregando(true);
    try {
      const resposta = await fetch("/api/diagnosticar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          negocios: comSite.map((l) => ({ placeId: l.negocio.placeId, site: l.negocio.site })),
        }),
      });
      const dados = await resposta.json();
      if (!resposta.ok) throw new Error(dados.erro ?? "Falha no diagnóstico");

      const porId = new Map<string, Lead["diagnostico"]>(
        dados.diagnosticos.map((d: NonNullable<Lead["diagnostico"]>) => [d.placeId, d]),
      );
      setLeads((atuais) => {
        const atualizados = atuais.map((l) =>
          porId.has(l.negocio.placeId) ? { ...l, diagnostico: porId.get(l.negocio.placeId)! } : l,
        );
        salvarLeads(atualizados);
        return atualizados;
      });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha no diagnóstico");
    } finally {
      setCarregando(false);
    }
  }

  const visiveis = useMemo(() => {
    return leads.filter((lead) => {
      if (soSemSite && lead.negocio.site) return false;
      const status = estado[lead.negocio.placeId]?.status ?? "novo";
      if (escondeTratados && status !== "novo") return false;
      return true;
    });
  }, [leads, soSemSite, escondeTratados, estado]);

  const semSite = leads.filter((l) => !l.negocio.site).length;
  const tratados = leads.filter((l) => (estado[l.negocio.placeId]?.status ?? "novo") !== "novo").length;

  return (
    <div className="min-h-full">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-5 sm:px-8">
          <VoultMark className="h-6 text-accent" title="VOULT" />
          <span className="wordmark text-[0.9375rem] leading-none">Voult</span>
          <span className="h-4 w-px bg-line" />
          <span className="text-sm text-ink-3">Leads</span>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-5 py-12 sm:px-8">
        <div className="mb-12 max-w-2xl">
          <h1 className="text-4xl leading-[1.05] font-light tracking-tight sm:text-5xl">
            Quem ainda não tem site
            <span className="text-accent">.</span>
          </h1>
          <p className="mt-5 text-[0.9375rem] leading-relaxed text-ink-2">
            Escolha os nichos, a cidade e o estado. O sistema procura os negócios da região, testa
            quem não tem site ou tem site com problema, e escreve a mensagem. Você revisa e envia
            pelo seu WhatsApp.
          </p>
        </div>

        <form onSubmit={buscar} className="mb-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_120px_auto]">
            <input
              value={nichoDigitado}
              onChange={(e) => setNichoDigitado(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  adicionarNicho(nichoDigitado);
                }
              }}
              placeholder="Nicho — Enter para somar outro"
              className="campo"
            />
            <input
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
              placeholder="Cidade"
              className="campo"
            />
            <select value={uf} onChange={(e) => setUf(e.target.value)} className="campo">
              <option value="">Estado</option>
              {UFS.map((u) => (
                <option key={u.sigla} value={u.sigla}>
                  {u.sigla}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={carregando}
              className="rounded-xl bg-accent-cta px-7 text-sm font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep disabled:opacity-50"
            >
              {carregando ? "Buscando…" : "Buscar"}
            </button>
          </div>

          {nichos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {nichos.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setNichos(nichos.filter((x) => x !== n))}
                  className="rounded-lg border border-accent bg-accent/12 px-3 py-1.5 text-sm transition hover:bg-accent/22"
                >
                  {n} ✕
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {NICHOS_SUGERIDOS.filter((n) => !nichos.includes(n)).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => adicionarNicho(n)}
                className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink-3 transition hover:border-line-strong hover:text-off"
              >
                + {n}
              </button>
            ))}
          </div>
        </form>

        <div className="mb-10 flex flex-wrap gap-3">
          <input
            value={remetente}
            onChange={(e) => {
              setRemetente(e.target.value);
              salvarRemetente(e.target.value);
            }}
            placeholder="Seu nome — entra em toda mensagem"
            className="campo min-w-56 flex-1 sm:max-w-sm"
          />
          <button
            onClick={() => setImportando(true)}
            className="rounded-xl border border-line px-4 py-3 text-sm text-ink-2 transition hover:border-line-strong hover:text-off"
          >
            Importar lista
          </button>
          {leads.length > 0 && (
            <button
              onClick={() => baixarCSV(leads)}
              className="rounded-xl border border-line px-4 py-3 text-sm text-ink-2 transition hover:border-line-strong hover:text-off"
            >
              Exportar CSV
            </button>
          )}
        </div>

        {origem === "exemplo" && (
          <div className="mb-6 border-l-2 border-warn bg-warn/8 px-4 py-3 text-sm text-warn">
            Dados de demonstração — inventados, telefones inválidos. Configure
            <code className="mx-1 bg-black/30 px-1.5 py-0.5 text-xs">GOOGLE_PLACES_API_KEY</code>
            para buscar negócios de verdade, ou use “Importar lista”.
          </div>
        )}

        {erro && (
          <div className="mb-6 border-l-2 border-accent bg-accent/8 px-4 py-3 text-sm">{erro}</div>
        )}

        {leads.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center gap-x-8 gap-y-3 border-y border-line py-4">
            <span className="tabular text-sm text-ink-3">
              <span className="text-off">{leads.length}</span> na lista
            </span>
            <span className="tabular text-sm text-ink-3">
              <span className="text-accent-lit">{semSite}</span> sem site
            </span>
            <span className="tabular text-sm text-ink-3">
              <span className="text-off">{tratados}</span> tratados
            </span>
            <span className="flex-1" />
            <button
              onClick={() => setSoSemSite((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                soSemSite ? "border-accent bg-accent/12" : "border-line text-ink-2 hover:text-off"
              }`}
            >
              Só sem site
            </button>
            <button
              onClick={() => setEscondeTratados((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                escondeTratados ? "border-accent bg-accent/12" : "border-line text-ink-2 hover:text-off"
              }`}
            >
              Esconder tratados
            </button>
            <button
              onClick={() => guardarLeads([])}
              className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink-3 transition hover:border-line-strong hover:text-off"
            >
              Limpar
            </button>
          </div>
        )}

        <ul className="divide-y divide-line border-b border-line">
          {visiveis.map((lead) => {
            const id = lead.negocio.placeId;
            const status = estado[id]?.status ?? "novo";
            const motivo = detectarMotivo(lead.negocio, lead.diagnostico);
            const tempo = lead.diagnostico?.tempoCarregamentoMs;

            return (
              <li key={id} className="group py-5 transition-colors hover:bg-white/[0.02]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[0.9375rem] font-medium">{lead.negocio.nome}</h3>
                    <p className="mt-1 text-sm text-ink-3">{lead.negocio.endereco}</p>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
                      <span
                        className={
                          motivo === "sem_problema_claro" ? "text-ink-3" : "font-medium text-accent-lit"
                        }
                      >
                        {MOTIVO_LABEL[motivo]}
                      </span>
                      {tempo != null && (
                        <span className="tabular text-ink-3">
                          {(tempo / 1000).toFixed(1).replace(".", ",")}s
                        </span>
                      )}
                      {lead.negocio.nota != null && (
                        <span className="tabular text-ink-3">
                          {lead.negocio.nota} ({lead.negocio.totalAvaliacoes})
                        </span>
                      )}
                      <span className="text-ink-3">{lead.negocio.categoria}</span>
                      <span className="tabular text-ink-3">
                        {formatarTelefone(lead.negocio.telefone)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={status}
                      onChange={(e) => atualizarEstado(id, { status: e.target.value as StatusLead })}
                      className="rounded-lg border border-line bg-graphite px-3 py-2 text-sm outline-none focus:border-accent"
                    >
                      {STATUS.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => setAberto(lead)}
                      className="rounded-lg bg-accent-cta px-4 py-2 text-sm font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
                    >
                      Contatar
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {leads.length > 0 && visiveis.length === 0 && (
          <p className="py-16 text-center text-sm text-ink-3">Nenhum lead com os filtros atuais.</p>
        )}

        {leads.length === 0 && !carregando && (
          <p className="py-16 text-center text-sm text-ink-3">
            Nenhum lead ainda. Busque por nicho, cidade e estado, ou importe uma lista que você já tem.
          </p>
        )}
      </div>

      {importando && (
        <ModalImportar
          cidadePadrao={cidade}
          ufPadrao={uf}
          onFechar={() => setImportando(false)}
          onImportar={importar}
        />
      )}

      {aberto && (
        <ModalContato
          lead={aberto}
          remetente={remetente}
          onFechar={() => setAberto(null)}
          onContatado={() => {
            atualizarEstado(aberto.negocio.placeId, {
              status: "contatado",
              contatadoEm: new Date().toISOString(),
            });
            setAberto(null);
          }}
        />
      )}
    </div>
  );
}
