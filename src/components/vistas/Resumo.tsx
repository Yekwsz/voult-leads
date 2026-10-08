"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, AtSign, CalendarClock, Mail, MessageCircle, Upload } from "lucide-react";
import { diasDesdeContato, precisaRetorno } from "@/lib/canais";
import { segmentoEmPortugues } from "@/lib/segmentos";
import type { DesempenhoAbordagem, Lead, RegistroHistorico, StatusCanal } from "@/lib/tipos";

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
///  O DASHBOARD RESPONDE DUAS PERGUNTAS: COMO ESTOU E QUEM CONTATO HOJE
/// ══════════════════════════════════════════════════════════════
///
///  Redesenho de 08/10/2026 (docs/DIRECAO-VISUAL.md). Antes havia um título
///  de página de venda e quatro cartões iguais. Agora: faixa de KPIs com o
///  que mudou na semana, o ritmo de contatos em linha (prospecção morre por
///  falta de constância, e constância só se vê no tempo), o anel da taxa de
///  resposta e o painel claro "Para hoje", que é o único claro da tela de
///  propósito: é a próxima ação.
///
///  Os gráficos são SVG à mão: trazer uma biblioteca para uma linha e um
///  anel seria peso sem retorno.

type Props = {
  leads: Lead[];
  historico: RegistroHistorico[];
  /// Calculado no servidor, na abertura do painel.
  desempenho: DesempenhoAbordagem[];
  nome: string;
  reduzirMovimento: boolean;
  canaisProprios: { whatsapp: boolean; instagram: string | null };
  onGerar: () => void;
  onImportar: () => void;
  onRetornos: () => void;
  onCanais: () => void;
};

const DIAS = 14;
const RESPONDEU: ReadonlySet<StatusCanal> = new Set(["respondeu", "em_negociacao", "fechou", "perdeu"]);

/// Conta de 0 até o valor ao abrir: o olho vai para o número que mudou.
function useContagem(alvo: number, desligado: boolean) {
  const [valor, setValor] = useState(0);
  useEffect(() => {
    if (desligado) return;
    let quadro = 0;
    const inicio = performance.now();
    const passo = (agora: number) => {
      const k = Math.min(1, (agora - inicio) / 800);
      setValor(Math.round(alvo * (1 - Math.pow(1 - k, 3))));
      if (k < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [alvo, desligado]);
  // com movimento reduzido o número já nasce pronto, sem passar pelo estado
  return desligado ? alvo : valor;
}

function Numero({ valor, desligado, sufixo = "" }: { valor: number; desligado: boolean; sufixo?: string }) {
  const v = useContagem(valor, desligado);
  return <>{v}{sufixo}</>;
}

/// Curva suave pelos pontos (Catmull-Rom convertida em Bézier), para a linha
/// não parecer serrote com poucos dias.
function curva(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1] ?? pts[i];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const [x3, y3] = pts[i + 2] ?? pts[i + 1];
    // o controle fica entre os dois pontos na vertical: a curva nunca passa abaixo do zero nem acima do pico
    const lo = Math.min(y1, y2), hi = Math.max(y1, y2);
    const c1 = [x1 + (x2 - x0) / 6, Math.min(hi, Math.max(lo, y1 + (y2 - y0) / 6))];
    const c2 = [x2 - (x3 - x1) / 6, Math.min(hi, Math.max(lo, y2 - (y3 - y1) / 6))];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return d;
}

const iniciais = (nome: string) => nome.replace(/\(.*?\)/g, "").trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

export function Resumo({ leads, historico, desempenho, nome, reduzirMovimento, canaisProprios, onGerar, onImportar, onRetornos, onCanais }: Props) {
  const total = leads.length;
  const contatados = leads.filter((l) => Object.values(l.canais).some((c) => c.status !== "nao_contatado")).length;
  const responderam = leads.filter((l) => Object.values(l.canais).some((c) => RESPONDEU.has(c.status))).length;
  const taxa = contatados > 0 ? Math.round((responderam / contatados) * 100) : 0;
  const totalRespostas = desempenho.reduce((s, d) => s + d.respostas, 0);

  const ritmo = useMemo(() => {
    const porDia = new Map<string, number>();
    for (const r of historico) porDia.set(r.em.slice(0, 10), (porDia.get(r.em.slice(0, 10)) ?? 0) + 1);
    const hoje = new Date();
    return Array.from({ length: DIAS }, (_, k) => {
      const d = new Date(hoje);
      d.setDate(hoje.getDate() - (DIAS - 1 - k));
      const chave = d.toISOString().slice(0, 10);
      return { chave, dia: String(d.getDate()).padStart(2, "0"), quantos: porDia.get(chave) ?? 0 };
    });
  }, [historico]);
  const naSemana = ritmo.slice(-7).reduce((s, d) => s + d.quantos, 0);
  const semanaAnterior = ritmo.slice(0, 7).reduce((s, d) => s + d.quantos, 0);
  // a hora de abrir a tela, lida uma vez: o render precisa dar sempre o mesmo resultado
  const [agora] = useState(() => Date.now());
  const respostasSemana = historico.filter((r) => RESPONDEU.has(r.status) && agora - Date.parse(r.em) < 7 * 86_400_000).length;

  const paraHoje = useMemo(
    () => leads.filter((l) => !l.foraDoPerfil && precisaRetorno(l)).sort((a, b) => diasDesdeContato(b) - diasDesdeContato(a)).slice(0, 5),
    [leads],
  );
  const totalParaHoje = useMemo(() => leads.filter((l) => !l.foraDoPerfil && precisaRetorno(l)).length, [leads]);

  const saudacao = (() => {
    const h = new Date().getHours();
    return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  })();
  const hojeTexto = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  // ── gráfico ──
  const L = 640, A = 200, mx = 8, topo = 18, base = 172;
  const pico = Math.max(4, ...ritmo.map((d) => d.quantos));
  const pts: [number, number][] = ritmo.map((d, i) => [mx + (i * (L - 2 * mx)) / (DIAS - 1), base - (d.quantos / pico) * (base - topo)]);
  const linha = curva(pts);
  const area = `${linha} L ${pts[pts.length - 1][0]} ${base} L ${pts[0][0]} ${base} Z`;
  const marcas = [0, Math.round(pico / 2), pico];

  const kpis = [
    { rotulo: "Na lista", valor: total, nota: `${leads.filter((l) => !l.foraDoPerfil).length} no perfil` },
    { rotulo: "Contatados", valor: contatados, nota: `+${naSemana} nos últimos 7 dias`, sobe: naSemana >= semanaAnterior && naSemana > 0 },
    { rotulo: "Responderam", valor: responderam, nota: `+${respostasSemana} nesta semana`, sobe: respostasSemana > 0 },
    { rotulo: "Taxa de resposta", valor: taxa, sufixo: "%", nota: contatados ? `${responderam} de ${contatados} contatados` : "Sem contatos ainda" },
  ];

  const cobertura = [
    { rotulo: "WhatsApp", Icone: MessageCircle, n: leads.filter((l) => l.canais.whatsapp).length },
    { rotulo: "Instagram", Icone: AtSign, n: leads.filter((l) => l.canais.instagram).length },
    { rotulo: "E-mail", Icone: Mail, n: leads.filter((l) => l.canais.email).length },
  ];

  return (
    <div className="space-y-5">
      {/* saudação */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-3 first-letter:uppercase">{hojeTexto}</p>
          <h1 className="mt-1 text-[2rem] leading-tight font-light tracking-tight sm:text-[2.5rem]">
            {saudacao}{nome ? `, ${nome.split(" ")[0]}` : ""}<span className="text-accent-lit">.</span>
          </h1>
        </div>
        <div className="flex gap-2">
          <button onClick={onImportar} className="botao-vidro flex items-center gap-2 rounded-full px-4 py-2.5 text-sm">
            <Upload className="h-4 w-4" strokeWidth={1.8} /> Importar
          </button>
          <button onClick={onGerar} className="botao-acao flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium">
            Gerar lista <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* faixa de KPIs (referência 3) */}
      <dl className="painel grid grid-cols-2 lg:grid-cols-4">
        {kpis.map((k, i) => (
          <div key={k.rotulo} className={`px-5 py-5 sm:px-6 sm:py-6 ${i % 2 ? "border-l border-white/[0.07]" : ""} ${i >= 2 ? "border-t border-white/[0.07] lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
            <dt className="text-[0.8125rem] text-ink-3">{k.rotulo}</dt>
            <dd className="tabular mt-2 text-[2.25rem] leading-none font-light tracking-tight sm:text-[2.75rem]">
              <Numero valor={k.valor} desligado={reduzirMovimento} sufixo={k.sufixo} />
            </dd>
            <dd className={`mt-3 flex items-center gap-1.5 text-xs ${k.sobe ? "text-ok-vivo" : "text-ink-3"}`}>
              {k.sobe && <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />}
              {k.nota}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* ritmo em linha */}
        <section className="painel px-5 py-5 sm:px-6 sm:py-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[0.9375rem] font-medium">Contatos por dia</h2>
              <p className="mt-1 text-sm text-ink-3">
                <span className="tabular text-2xl font-light text-off">{naSemana}</span> nos últimos 7 dias
                {semanaAnterior > 0 && (
                  <span className={naSemana >= semanaAnterior ? "text-ok-vivo" : "text-accent-lit"}>
                    {" "}({naSemana >= semanaAnterior ? "+" : ""}{Math.round(((naSemana - semanaAnterior) / semanaAnterior) * 100)}% sobre a semana anterior)
                  </span>
                )}
              </p>
            </div>
            <span className="pilula-info">14 dias</span>
          </div>
          <div className="relative mt-5">
            <svg viewBox={`0 0 ${L} ${A}`} className="h-auto w-full overflow-visible" role="img" aria-label={`Contatos por dia nos últimos ${DIAS} dias`}>
              <defs>
                <linearGradient id="g-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#E8763F" stopOpacity="0.35" />
                  <stop offset="1" stopColor="#E8763F" stopOpacity="0" />
                </linearGradient>
              </defs>
              {marcas.map((m) => {
                const y = base - (m / pico) * (base - topo);
                return (
                  <g key={m}>
                    <line x1={mx} x2={L - mx} y1={y} y2={y} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 5" />
                    <text x={L - mx} y={y - 5} textAnchor="end" className="eixo fill-ink-3 text-[10px]">{m}</text>
                  </g>
                );
              })}
              <path d={area} fill="url(#g-area)" className={reduzirMovimento ? "" : "grafico-area"} />
              <path d={linha} fill="none" stroke="#E8763F" strokeWidth={2.5} strokeLinecap="round" pathLength={1} className={reduzirMovimento ? "" : "grafico-linha"} />
              {ritmo.map((d, i) => (
                <g key={d.chave} className="group">
                  <rect x={pts[i][0] - 20} y={topo - 10} width={40} height={base - topo + 30} fill="transparent" />
                  <circle cx={pts[i][0]} cy={pts[i][1]} r={d.quantos ? 3.5 : 2} className={d.quantos ? "fill-[#0A0B0D] stroke-[#E8763F]" : "fill-white/20"} strokeWidth={2} />
                  <g className="opacity-0 transition-opacity duration-100 group-hover:opacity-100">
                    <rect x={pts[i][0] - 34} y={pts[i][1] - 34} width={68} height={22} rx={11} fill="#F4F3EF" />
                    <text x={pts[i][0]} y={pts[i][1] - 19} textAnchor="middle" className="fill-[#14151A] text-[11px] font-medium">{d.quantos} {d.quantos === 1 ? "contato" : "contatos"}</text>
                  </g>
                  <text x={pts[i][0]} y={A - 4} textAnchor="middle" className={`eixo fill-ink-3 text-[10px] ${i % 2 ? "eixo-impar" : ""}`}>{d.dia}</text>
                </g>
              ))}
            </svg>
          </div>
        </section>

        {/* anel da taxa */}
        <section className="painel flex flex-col px-5 py-5 sm:px-6 sm:py-6">
          <h2 className="text-[0.9375rem] font-medium">Taxa de resposta</h2>
          <p className="mt-1 text-sm text-ink-3">De quem recebeu mensagem</p>
          <div className="relative mx-auto mt-5 grid h-44 w-44 place-items-center">
            <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
              <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="9" />
              <circle
                cx="60" cy="60" r="50" fill="none" stroke="url(#g-anel)" strokeWidth="9" strokeLinecap="round" pathLength={100}
                strokeDasharray={`${taxa} 100`} opacity={taxa > 0 ? 1 : 0} className={reduzirMovimento ? "" : "anel-enche"}
              />
              <defs>
                <linearGradient id="g-anel" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#F59A64" />
                  <stop offset="1" stopColor="#C15F3C" />
                </linearGradient>
              </defs>
            </svg>
            <div className="text-center">
              <div className="tabular text-[2.5rem] leading-none font-light"><Numero valor={taxa} desligado={reduzirMovimento} sufixo="%" /></div>
              <div className="mt-1 text-xs text-ink-3">{responderam} de {contatados}</div>
            </div>
          </div>
          <p className="mt-auto pt-5 text-center text-xs text-ink-3">Marque &quot;Respondeu&quot; no lead para a taxa contar certo.</p>
        </section>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Para hoje: o único painel claro (referência 2) */}
        <section className="painel-claro px-5 py-5 sm:px-6 sm:py-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold"><CalendarClock className="h-4 w-4" strokeWidth={2} /> Para hoje</h2>
              <p className="mt-1 text-sm text-[#14151A]/60">{totalParaHoje ? `${totalParaHoje} ${totalParaHoje === 1 ? "pessoa espera" : "pessoas esperam"} retorno` : "Nenhum retorno pendente"}</p>
            </div>
            {totalParaHoje > 0 && (
              <button onClick={onRetornos} className="rounded-full bg-[#14151A] px-4 py-2 text-xs font-medium text-[#F4F3EF] transition hover:bg-black">Ver todos</button>
            )}
          </div>
          {paraHoje.length ? (
            <ul className="mt-4 divide-y divide-black/[0.07]">
              {paraHoje.map((l) => (
                <li key={l.negocio.placeId} className="flex items-center gap-3 py-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#14151A] text-[0.6875rem] font-semibold text-[#F59A64]">{iniciais(l.negocio.nome)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{l.negocio.nome}</span>
                    <span className="block truncate text-xs text-[#14151A]/55">{segmentoEmPortugues(l.negocio.categoria)} · {l.negocio.cidade}</span>
                  </span>
                  <span className="tabular shrink-0 rounded-full bg-[#E8763F]/15 px-2.5 py-1 text-[0.6875rem] font-semibold text-[#A2472A]">há {diasDesdeContato(l)} dias</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/[0.04] px-4 py-4">
              <span className="text-sm text-[#14151A]/70">Tudo em dia. Hora de achar gente nova.</span>
              <button onClick={onGerar} className="rounded-full bg-[#E8763F] px-4 py-2 text-xs font-semibold text-[#160a04]">Gerar lista</button>
            </div>
          )}
        </section>

        {/* cobertura de canais em segmentos (referência 2) */}
        <section className="painel px-5 py-5 sm:px-6 sm:py-6">
          <h2 className="text-[0.9375rem] font-medium">Canais da lista</h2>
          <div className="mt-4 space-y-4">
            {cobertura.map(({ rotulo, Icone, n }) => {
              const p = total ? n / total : 0;
              return (
                <div key={rotulo}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-ink-2"><Icone className="h-4 w-4" strokeWidth={1.8} />{rotulo}</span>
                    <span className="tabular text-ink-3"><span className="text-off">{n}</span> · {Math.round(p * 100)}%</span>
                  </div>
                  <div className="mt-2 flex gap-1">
                    {Array.from({ length: 12 }, (_, s) => (
                      <span key={s} className={`h-2 flex-1 rounded-full ${s < Math.round(p * 12) ? "bg-accent-lit" : "bg-white/[0.07]"}`} style={reduzirMovimento ? undefined : { animation: `segmentoAcende 500ms ${s * 40}ms both` }} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <button onClick={onCanais} className="mt-5 flex w-full items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-left text-sm transition hover:border-white/[0.15]">
            <span className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${canaisProprios.whatsapp ? "bg-ok-vivo" : "bg-ink-3"}`} />WhatsApp
              <span className={`ml-3 h-2 w-2 rounded-full ${canaisProprios.instagram ? "bg-ok-vivo" : "bg-ink-3"}`} />{canaisProprios.instagram ? `@${canaisProprios.instagram}` : "Instagram"}
            </span>
            <ArrowUpRight className="h-4 w-4 text-ink-3" strokeWidth={1.8} />
          </button>
        </section>
      </div>

      {/* Qual abordagem faz responder (pedido de 21/09/2026) */}
      {desempenho.length > 0 && (
        <section className="painel px-5 py-5 sm:px-6 sm:py-6">
          <h2 className="text-[0.9375rem] font-medium">Resposta por tipo de abordagem</h2>
          <p className="mt-1 text-sm text-ink-3">
            {totalRespostas === 0
              ? "Nenhuma resposta marcada ainda. Quando alguém responder, marque \"Respondeu\" ou \"Disse que não\" no lead: é isso que mostra qual abordagem funciona."
              : "Cada lead contatado conta uma vez, pela última mensagem escrita para ele."}
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-3">
                  <th className="pb-2 font-normal">Abordagem</th>
                  <th className="pb-2 text-right font-normal">Enviadas</th>
                  <th className="pb-2 text-right font-normal">Responderam</th>
                  <th className="pb-2 pl-4 font-normal">Taxa</th>
                </tr>
              </thead>
              <tbody>
                {desempenho.map((d) => {
                  const t = d.enviadas > 0 ? Math.round((d.respostas / d.enviadas) * 100) : 0;
                  return (
                    <tr key={d.tipo} className="border-t border-white/[0.06]">
                      <td className="py-2.5 text-ink-2">{TIPO_LABEL[d.tipo] ?? d.tipo}</td>
                      <td className="tabular py-2.5 text-right">{d.enviadas}</td>
                      <td className="tabular py-2.5 text-right">
                        {d.respostas}
                        {d.interessados > 0 && <span className="ml-1 text-xs text-accent-lit">({d.interessados} com interesse)</span>}
                      </td>
                      <td className="py-2.5 pl-4">
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.07]"><span className="block h-full rounded-full bg-accent-lit" style={{ width: `${t}%` }} /></span>
                          <span className="tabular text-xs text-ink-3">{d.enviadas ? `${t}%` : "-"}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
