"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import {
  buscarNaLigacao,
  cidadeDaLigacao,
  mudancaDeStatus,
  numeroWhatsPremium,
  linkWhatsPremium,
  telefoneLegivel,
} from "@/lib/premium";
import {
  ROTULO_FAIXA_RETOMADA,
  ROTULO_RESULTADO,
  combinadoDoLead,
  filaDaRetomada,
  grupoDoNicho,
  ofertaVigente,

  lerRegistroRetomada,
  mensagemDaRetomada,
  statusDoResultado,
  ultimaInteracao,
  validarNovoInteressado,
  type GrupoRetomada,
  type RegistroRetomada,
  type ResultadoRetomada,
} from "@/lib/retomada";
import { camadaDe } from "@/lib/tipos";
import { ATE, PACOTE_COMBO, PACOTE_SITE, reais } from "@/lib/oferta";
import { clienteNavegador } from "@/lib/supabase/navegador";
import { COLUNAS, STATUS, type LeadPremium, type Status } from "./LeadsPremium";
import { gravarLeadPremium } from "./gravar-premium";

const CHAVE_LOCAL = "retomada-registro";
/// Quem conversou (respondeu, reunião, encaminhou), quem não respondeu (viu,
/// enviado) e quem disse não. "novo" nunca foi contatado e "fechou" já é cliente.
const STATUS_DA_LISTA = ["respondeu", "reuniao", "encaminhou", "visto", "enviado", "perdeu"];

/// Duas partes (pedido de 23/11): Interessados (respondeu, reunião,
/// encaminhou, pediu preço) e Não interessados (não respondeu ou recusou).
type Parte = "todas" | "interessados" | "naoInteressados";
const PARTES: [Parte, string][] = [
  ["interessados", "Interessados"],
  ["naoInteressados", "Não interessados"],
  ["todas", "Todos"],
];
const naParte = (parte: Parte, g: GrupoRetomada) =>
  parte === "todas" || (parte === "interessados") === (g === "interessados");

const FOCO_BOTAO =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-btn px-4 text-sm font-medium transition";
const BOTAO_LEVE = `${FOCO_BOTAO} border border-white/15 text-ink-2 hover:border-white/30`;

type Camada = "todas" | "padrao" | "premium";
const CAMADAS: [Camada, string][] = [
  ["todas", "Todas"],
  ["padrao", "Leads"],
  ["premium", "Leads Premium"],
];

function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

function hoje() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${valor("year")}-${valor("month")}-${valor("day")}`;
}

export function Interessados() {
  const [lista, setLista] = useState<LeadPremium[] | null>(null);
  const [erro, setErro] = useState("");
  const [camada, setCamada] = useState<Camada>("todas");
  const [grupo, setGrupo] = useState<Parte>("interessados");
  const [nicho, setNicho] = useState("todos");
  const [busca, setBusca] = useState("");
  const [copiado, setCopiado] = useState("");
  const [formAberto, setFormAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [formErro, setFormErro] = useState("");
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [nichoNovo, setNichoNovo] = useState("");
  const [data, setData] = useState(hoje);
  const [observacao, setObservacao] = useState("");
  const [camadaNova, setCamadaNova] = useState<"padrao" | "premium">("padrao");
  const [registro, setRegistro] = useState<RegistroRetomada>(() => {
    try {
      return lerRegistroRetomada(localStorage.getItem(CHAVE_LOCAL));
    } catch {
      return lerRegistroRetomada(null);
    }
  });

  useEffect(() => {
    clienteNavegador()
      .from("leads_premium")
      .select(COLUNAS)
      .in("status", STATUS_DA_LISTA)
      .order("criado_em", { ascending: true })
      .then(({ data: dados, error: erroConsulta }) => {
        if (erroConsulta) setErro("Não consegui carregar os interessados. Recarregue a página.");
        else setLista((dados ?? []) as LeadPremium[]);
      });
  }, []);

  function guardar(novo: RegistroRetomada) {
    setRegistro(novo);
    try {
      localStorage.setItem(CHAVE_LOCAL, JSON.stringify(novo));
    } catch {}
  }

  async function gravar(lead: LeadPremium, mudanca: Partial<LeadPremium>) {
    setErro("");
    setLista((atual) => (atual ?? []).map((l) => (l.id === lead.id ? { ...l, ...mudanca } : l)));
    const r = await gravarLeadPremium(lead, mudanca);
    if (!r.ok) {
      setLista((atual) =>
        (atual ?? []).map((l) => (l.id === lead.id ? { ...l, ...r.desfazer } : l)),
      );
      setErro("O resultado não foi salvo. Tente de novo.");
    }
  }

  function mudarStatus(lead: LeadPremium, status: string) {
    const m = mudancaDeStatus(lead, status);
    if (!m) return;
    if (m.confirmar && !window.confirm(m.confirmar)) return;
    void gravar(lead, m.mudanca as Partial<LeadPremium>);
  }

  function resultado(lead: LeadPremium, tipo: ResultadoRetomada) {
    guardar({
      ...registro,
      resultado: {
        ...registro.resultado,
        [lead.id]: { tipo, em: new Date().toISOString() },
      },
    });
    const novo = statusDoResultado(lead.status, tipo);
    if (novo) mudarStatus(lead, novo);
  }

  function marcarEnviei(lead: LeadPremium) {
    guardar({
      ...registro,
      enviei: { ...registro.enviei, [lead.id]: new Date().toISOString() },
    });
  }

  function alternarPreco(lead: LeadPremium) {
    const preco = { ...registro.preco };
    if (preco[lead.id]) delete preco[lead.id];
    else preco[lead.id] = true;
    guardar({ ...registro, preco });
  }

  async function copiar(lead: LeadPremium, texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(lead.id);
      setTimeout(() => setCopiado((c) => (c === lead.id ? "" : c)), 2000);
    } catch {
      setErro("Não deu para copiar. Selecione o texto e copie à mão.");
    }
  }

  async function adicionar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setFormErro("");
    setSalvando(true);
    try {
      const { data: authData, error: authErro } = await clienteNavegador().auth.getUser();
      if (authErro || !authData.user) {
        setFormErro("Não foi possível identificar sua sessão. Seus dados continuam preenchidos.");
        return;
      }
      const validacao = validarNovoInteressado({
        usuario_id: authData.user.id,
        nome,
        telefone,
        nicho: nichoNovo,
        data,
        observacao,
        camada: camadaNova,
      });
      if (!validacao.ok) {
        setFormErro(validacao.erro);
        return;
      }
      const { data: novoLead, error: erroInsercao } = await clienteNavegador()
        .from("leads_premium")
        .insert(validacao.linha)
        .select(COLUNAS)
        .single();
      if (erroInsercao || !novoLead) {
        setFormErro("Não foi possível adicionar o interessado. Tente novamente; seus dados continuam preenchidos.");
        return;
      }
      setLista((atual) => [...(atual ?? []), novoLead as LeadPremium]);
      setNome("");
      setTelefone("");
      setNichoNovo("");
      setData(hoje());
      setObservacao("");
      setCamadaNova("padrao");
      setFormAberto(false);
    } catch {
      setFormErro("Ocorreu um erro ao adicionar o interessado. Seus dados continuam preenchidos.");
    } finally {
      setSalvando(false);
    }
  }

  const daCamada = useMemo(
    () => (lista ?? []).filter((l) => camada === "todas" || camadaDe(l.camada) === camada),
    [lista, camada],
  );
  const fila = useMemo(
    () => filaDaRetomada(daCamada, registro.preco),
    [daCamada, registro.preco],
  );
  const nichos = useMemo(
    () => Array.from(new Set(fila.map((i) => grupoDoNicho(i.lead.nicho)))).sort(),
    [fila],
  );
  const achados = useMemo(() => {
    const porNome = new Set(buscarNaLigacao(fila.map((i) => i.lead), busca).map((l) => l.id));
    return fila.filter(
      (i) => porNome.has(i.lead.id) && (nicho === "todos" || grupoDoNicho(i.lead.nicho) === nicho),
    );
  }, [fila, busca, nicho]);
  const contagem = (p: Parte) => achados.filter((i) => naParte(p, i.grupo)).length;
  const visiveis = achados.filter((i) => naParte(grupo, i.grupo));
  const oferta = ofertaVigente();

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-3xl font-light tracking-tight">Retomada</h1>
          <p className="mt-1 text-sm text-ink-3">
            {lista
              ? `${fila.length} para retomar: primeiro os interessados, depois quem não respondeu, do mais antigo ao mais novo`
              : "Carregando a lista"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setFormAberto((aberto) => !aberto);
              setFormErro("");
            }}
            className={BOTAO_LEVE}
          >
            {formAberto ? "Fechar formulário" : "Adicionar interessado"}
          </button>
          <div role="group" aria-label="Camada" className="flex gap-2">
            {CAMADAS.map(([valor, rotulo]) => (
              <button
                key={valor}
                type="button"
                aria-pressed={camada === valor}
                onClick={() => setCamada(valor)}
                className={`${FOCO_BOTAO} border ${
                  camada === valor
                    ? "border-transparent bg-accent text-white"
                    : "border-white/15 text-ink-2 hover:border-white/30"
                }`}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </div>
      </div>

      {formAberto && (
        <form onSubmit={adicionar} className="painel mb-6 grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <label className="flex flex-col gap-2 text-sm text-ink-2">
            Nome
            <input required minLength={2} value={nome} onChange={(e) => setNome(e.target.value)} className="min-h-[44px] rounded-btn border border-white/15 bg-transparent px-3" />
          </label>
          <label className="flex flex-col gap-2 text-sm text-ink-2">
            Telefone
            <input required value={telefone} onChange={(e) => setTelefone(e.target.value)} className="min-h-[44px] rounded-btn border border-white/15 bg-transparent px-3" />
          </label>
          <label className="flex flex-col gap-2 text-sm text-ink-2">
            Nicho
            <input value={nichoNovo} onChange={(e) => setNichoNovo(e.target.value)} className="min-h-[44px] rounded-btn border border-white/15 bg-transparent px-3" />
          </label>
          <label className="flex flex-col gap-2 text-sm text-ink-2">
            Data da última conversa
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="min-h-[44px] rounded-btn border border-white/15 bg-transparent px-3" />
          </label>
          <label className="flex flex-col gap-2 text-sm text-ink-2">
            Camada
            <select value={camadaNova} onChange={(e) => setCamadaNova(e.target.value as "padrao" | "premium")} className="min-h-[44px] rounded-btn border border-white/15 bg-transparent px-3">
              <option value="padrao" className="bg-neutral-900">Leads</option>
              <option value="premium" className="bg-neutral-900">Leads Premium</option>
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm text-ink-2 sm:col-span-2">
            Observação
            <textarea value={observacao} onChange={(e) => setObservacao(e.target.value)} className="min-h-[88px] rounded-btn border border-white/15 bg-transparent px-3 py-2" />
          </label>
          {formErro && <p role="alert" className="text-sm text-red-300 sm:col-span-2">{formErro}</p>}
          <button type="submit" disabled={salvando} className={`${FOCO_BOTAO} bg-accent-cta text-white disabled:opacity-50`}>
            {salvando ? "Salvando..." : "Salvar interessado"}
          </button>
        </form>
      )}

      <div className="mb-6 flex flex-col gap-4">
        {oferta && (
          <p className="rounded-card border border-accent/40 bg-accent/[0.06] px-4 py-3 text-sm leading-relaxed text-ink-2">
            Condição especial nas mensagens, até {ATE()}: combo completo por {reais(PACOTE_COMBO.preco)} (tabela {reais(PACOTE_COMBO.precoTabela)}) e site sozinho por {reais(PACOTE_SITE.preco)} (tabela {reais(PACOTE_SITE.precoTabela)}). Preços, itens e data ficam em src/lib/oferta.ts; a tabela completa, em docs/tabela-de-precos.md. Depois da data, a mensagem volta sozinha para a retomada sem preço.
          </p>
        )}
        <div role="group" aria-label="Filtrar por situação" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {PARTES.map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={grupo === valor}
              onClick={() => setGrupo(valor)}
              className={`${FOCO_BOTAO} shrink-0 gap-2 border ${
                grupo === valor ? "border-transparent bg-accent text-white" : "border-white/15 text-ink-2 hover:border-white/30"
              }`}
            >
              {rotulo}
              <span className="tabular opacity-70">{contagem(valor)}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou telefone" aria-label="Buscar por nome ou telefone" className="min-h-[44px] w-full rounded-btn border border-white/15 bg-transparent px-4 text-ink-2 placeholder:text-ink-3 sm:max-w-md" />
          <select value={nicho} onChange={(e) => setNicho(e.target.value)} aria-label="Filtrar por nicho" className="min-h-[44px] rounded-btn border border-white/15 bg-transparent px-3 text-sm">
            <option value="todos" className="bg-neutral-900">Todos os nichos</option>
            {nichos.map((n) => <option key={n} value={n} className="bg-neutral-900">{n}</option>)}
          </select>
        </div>
      </div>

      {erro && <p role="alert" className="mb-6 text-sm text-red-300">{erro}</p>}
      {!lista && !erro && <p className="py-16 text-center text-sm text-ink-3">Carregando...</p>}
      {lista && visiveis.length === 0 && <p className="py-16 text-center text-sm text-ink-3">{fila.length === 0 ? "Ninguém para retomar nesta camada." : "Nenhum lead com esse filtro."}</p>}

      <ul className="grid gap-5 lg:grid-cols-2">
        {visiveis.map(({ lead: l, faixa: f }) => {
          const numero = numeroWhatsPremium(l.whatsapp, l.telefone);
          const exibido = telefoneLegivel(l.telefone || l.whatsapp);
          const cidade = cidadeDaLigacao(l.endereco);
          const ultima = ultimaInteracao(l);
          // A faixa já vira "preco" quando ele marcou que o lead perguntou preço.
          const texto = mensagemDaRetomada(f);
          const feito = registro.resultado[l.id];
          const enviei = registro.enviei[l.id];
          return (
            <li key={l.id} className="painel flex flex-col gap-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-lg font-medium">{l.nome}</h3>
                  <p className="mt-1 text-sm text-ink-3">
                    {[camadaDe(l.camada) === "premium" ? "Leads Premium" : "Leads", cidade, l.nicho].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <select value={l.status} onChange={(e) => mudarStatus(l, e.target.value)} aria-label={`Status de ${l.nome}`} className="min-h-[44px] rounded-btn border border-white/15 bg-transparent px-3 text-sm">
                  {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s} className="bg-neutral-900">{STATUS[s]}</option>)}
                </select>
              </div>
              <div>
                <p className="tabular break-all text-2xl font-light tracking-tight">{exibido || "Sem telefone"}</p>
                <p className="tabular mt-1 text-sm text-ink-3">Última interação: {ultima ? dataHora(ultima) : "sem data"}</p>
              </div>
              <p className="text-sm text-ink-2">
                <span className="text-accent-lit">{ROTULO_FAIXA_RETOMADA[f]}</span> · {combinadoDoLead(l)}
              </p>
              {l.observacao && <p className="text-sm leading-relaxed text-ink-2">{l.observacao}</p>}
              <p className="whitespace-pre-line rounded-r-card border-l-2 border-accent bg-white/[0.04] py-3 pl-4 pr-3 text-base leading-relaxed text-off">{texto}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void copiar(l, texto)} className={BOTAO_LEVE}>
                  {copiado === l.id ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                  {copiado === l.id ? "Copiado" : "Copiar"}
                </button>
                {numero ? (
                  <a href={linkWhatsPremium(numero, texto)} target="_blank" rel="noopener noreferrer" className={`${FOCO_BOTAO} bg-accent-cta text-white`}>
                    <MessageCircle className="h-4 w-4" aria-hidden />Abrir no WhatsApp
                  </a>
                ) : <span className="self-center text-sm text-ink-3">Sem número de WhatsApp.</span>}
                <button type="button" onClick={() => marcarEnviei(l)} className={BOTAO_LEVE}>Enviei</button>
                <button type="button" aria-pressed={!!registro.preco[l.id]} onClick={() => alternarPreco(l)} className={BOTAO_LEVE}>
                  {registro.preco[l.id] ? "Perguntou preço (desmarcar)" : "Perguntou preço"}
                </button>
              </div>
              <div role="group" aria-label={`Resultado de ${l.nome}`} className="flex flex-wrap gap-2">
                {(Object.keys(ROTULO_RESULTADO) as ResultadoRetomada[]).map((tipo) => (
                  <button key={tipo} type="button" aria-pressed={feito?.tipo === tipo} onClick={() => resultado(l, tipo)} className={`${FOCO_BOTAO} border ${feito?.tipo === tipo ? "border-transparent bg-accent text-white" : "border-white/15 text-ink-2 hover:border-white/30"}`}>
                    {ROTULO_RESULTADO[tipo]}
                  </button>
                ))}
              </div>
              {(enviei || feito) && <p className="tabular text-sm text-ink-3">{enviei ? `Enviei em ${dataHora(enviei)}` : ""}{enviei && feito ? " · " : ""}{feito ? `${ROTULO_RESULTADO[feito.tipo]} em ${dataHora(feito.em)}` : ""}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
