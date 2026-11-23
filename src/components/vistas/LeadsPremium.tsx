"use client";

import { useEffect, useState } from "react";
import {
  linkWhatsPremium,
  numeroWhatsPremium,
  mensagemDeRetomada,
  filtrarPremium,
  contarAbas,
  categoriaPremium,
  proximoRetorno,
  retomarAPartirDe,
  type AbaPremium,
  type OrdemPremium,
  partesDaMensagem,
  roteiroDeResposta,
  mensagemInicial,
  varianteDoLead,
  funilPorGrupo,
  segmentoDoNicho,
  periodoDoEnvio,
  mudancaDeStatus,
  mensagemDoBanco,
} from "@/lib/premium";
import { comOferta } from "@/lib/oferta";
import { lerReunioes, marcarReuniao, pertoDeMim, type Reuniao, type Reunioes } from "@/lib/perto";
import { ReuniaoPresencial } from "./ReuniaoPresencial";
import { clienteNavegador } from "@/lib/supabase/navegador";
import { camadaDe } from "@/lib/tipos";
import { formatarTelefone } from "@/lib/whatsapp";
import { gravarLeadPremium } from "./gravar-premium";

/// ══════════════════════════════════════════════════════════════
///  LEADS PREMIUM
/// ══════════════════════════════════════════════════════════════
///
///  Pedido do Pietro em 29/09/2026: poucos negócios escolhidos a dedo em vez
///  de centenas de mensagens frias. Cada um vem com o motivo da escolha
///  (nota e avaliações reais do Google, e o que o link de "site" mostra
///  hoje), a mensagem própria e um vídeo de exemplo com a cara do lugar: a
///  demo do site para a camada "padrao", e agenda, atendimento e retorno de
///  clientes para a "premium", que já tem site (26/10/2026).
///  Quem escolhe e grava é o agente; quem manda é ele, pelo WhatsApp dele.
///
///  O vídeo não sobe para o servidor: fica no Downloads dele, com o nome do
///  comércio, e `video_url` guarda só o nome do arquivo para ele saber qual
///  anexar.
///
///  13/10/2026, ABRIR NÃO É ENVIAR. Antes, tocar em "Abrir conversa" já
///  marcava o lead como enviado (e gravava a legenda por cima da mensagem
///  do agente), e o link nem levava o texto. Leads que ele só tinha aberto
///  sumiam de "Para contatar" e entravam no funil como enviados. Agora:
///
///    abrir    o WhatsApp abre com a mensagem escrita (e copiada, caso o
///             app dele não preencha), e o banco anota só `aberto_em`
///    enviar   o card pergunta "a mensagem foi enviada?"; só o "Sim, enviei"
///             muda o status, a data e a contagem de retornos
///
///  As abas saem do status gravado e das datas (`categoriaPremium`), então
///  cada lead aparece em uma aba só, e na mesma depois de recarregar.

/// 09/10: o funil passou a separar quem não viu (enviado), quem viu e não
/// respondeu (visto) e quem repassou para o responsável (encaminhou). Sem essa
/// marcação não dá para saber onde a prospecção está vazando.
export type Status =
  | "novo"
  | "enviado"
  | "visto"
  | "respondeu"
  | "encaminhou"
  | "reuniao"
  | "fechou"
  | "perdeu";

/// O que foi aberto e ainda espera a confirmação de envio.
type Etapa = "inicial" | "retomada1" | "retomada2";

export type LeadPremium = {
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
  elogios: string[] | null;
  solo: boolean | null;
  mensagem_video: string | null;
  retomado_em: string | null;
  artigo: string | null;
  decisor: string | null;
  retomadas: number;
  curto: string | null;
  versao: string | null;
  aberto_em: string | null;
  aberto_etapa: Etapa | null;
  mensagem_enviada: string | null;
  /// "premium" já tem site e recebe oferta de serviços; "padrao" ainda
  /// precisa de site. Define o texto da primeira mensagem e dos retornos.
  camada: string | null;
  /// Do cadastro público do CNPJ, depois do "Achar dono" (09/11/2026).
  /// Lidos à parte (`COLUNAS_DONO`): sem a migração, a lista abre igual.
  cnpj?: string | null;
  dono_nome?: string | null;
  dono_qualificacao?: string | null;
  dono_telefone?: string | null;
  telefone_origem?: string | null;
  telefone_atendimento?: string | null;
  dono_buscado_em?: string | null;
  dono_chance?: string | null;
};

const COLUNAS_DONO =
  "id, cnpj, dono_nome, dono_qualificacao, dono_telefone, telefone_origem, telefone_atendimento, dono_buscado_em, dono_chance";

export const COLUNAS =
  "id, slug, nome, nicho, nota, avaliacoes, telefone, whatsapp, endereco, link_atual, observacao, mensagem, video_url, status, enviado_em, elogio_retomada, elogios, solo, mensagem_video, retomado_em, artigo, decisor, retomadas, curto, versao, aberto_em, aberto_etapa, mensagem_enviada, camada";

export const STATUS: Record<Status, string> = {
  novo: "Não contatado",
  enviado: "Enviado, não viu",
  visto: "Viu, não respondeu",
  respondeu: "Respondeu",
  encaminhou: "Encaminhou ao responsável",
  reuniao: "Reunião marcada",
  fechou: "Fechou",
  perdeu: "Não quis",
};

const ABAS: [AbaPremium, string][] = [
  ["contatar", "Não contatados"],
  ["enviados", "Enviados"],
  ["retomar", "Para retomar"],
  ["responderam", "Responderam"],
];

const ETAPA: Record<Etapa, string> = {
  inicial: "primeira mensagem",
  retomada1: "1º retorno",
  retomada2: "último retorno",
};

const PASTA_VIDEOS = "Downloads\\Leads Premium";

const BOTAO =
  "rounded-btn bg-accent px-3 py-2 text-center font-medium text-white transition hover:opacity-90";
const BOTAO_LEVE =
  "rounded-btn border border-white/15 px-3 py-2 text-center transition hover:border-white/30";

/// O texto da primeira mensagem: sempre o mesmo para o mesmo lead, então o
/// que abre no WhatsApp é o que fica gravado na confirmação.
function textoInicial(l: LeadPremium) {
  // Teste A/B de 22/10: os leads com versao hook1..hook5 trazem a mensagem
  // pronta no banco; {prazo} vira "dia da semana, dd/mm", 2 dias depois de hoje.
  if (mensagemDoBanco(l.versao) && l.mensagem) {
    const d = new Date(Date.now() + 2 * 86_400_000);
    const prazo = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
    })
      .format(d)
      .replace("-feira", "");
    // Com a condição especial vigente, a oferta entra no fim (src/lib/oferta.ts).
    return comOferta(l.mensagem.replaceAll("{prazo}", prazo));
  }
  return mensagemInicial(l, varianteDoLead(l));
}

function textoDaEtapa(l: LeadPremium, etapa: Etapa, agora: Date) {
  return etapa === "inicial"
    ? textoInicial(l)
    : mensagemDeRetomada(l, etapa === "retomada2" ? 2 : 1, agora);
}

export function LeadsPremium({ camada = "premium" }: { camada?: "padrao" | "premium" }) {
  const [lista, setLista] = useState<LeadPremium[] | null>(null);
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState("");
  const [aba, setAba] = useState<AbaPremium>("contatar");
  const [ordem, setOrdem] = useState<OrdemPremium>("alfabetica");
  const [busca, setBusca] = useState("");
  const [soPerto, setSoPerto] = useState(false);
  const [reunioes, setReunioes] = useState<Reunioes>(() => {
    try {
      return lerReunioes(localStorage.getItem("reunioes-presenciais"));
    } catch {
      return {};
    }
  });

  function mudarReuniao(lead: LeadPremium, m: Partial<Omit<Reuniao, "em">>) {
    setReunioes((atual) => {
      const novo = marcarReuniao(atual, lead.id, m);
      try {
        localStorage.setItem("reunioes-presenciais", JSON.stringify(novo));
      } catch {}
      return novo;
    });
  }
  // Trava contra clique duplo na confirmação: o mesmo envio não conta duas vezes.
  const [salvando, setSalvando] = useState<Record<string, boolean>>({});
  const [buscandoDono, setBuscandoDono] = useState<Record<string, boolean>>({});
  // As abas dependem da data (o retorno vence em dias); a hora anda sozinha.
  const [agora, setAgora] = useState(() => new Date());

  useEffect(() => {
    const relogio = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(relogio);
  }, []);

  // Preferências da tela ficam só neste navegador (conveniência, não dado);
  // são lidas junto com a lista, no retorno do Supabase, e gravadas só quando
  // ele muda uma opção (gravar na montagem apagaria a escolha antes da leitura).
  function salvarVista(mudanca: { ordem?: OrdemPremium }) {
    try {
      localStorage.setItem(
        "leads-premium-vista",
        JSON.stringify({ ordem, ...mudanca }),
      );
    } catch {}
  }

  useEffect(() => {
    clienteNavegador()
      .from("leads_premium")
      .select(COLUNAS).eq("camada", camada)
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
            if (salvo.ordem === "chegada") setOrdem("chegada");
          } catch {}
          setLista((data ?? []) as LeadPremium[]);
          // O dono vem numa segunda leitura: se a coluna ainda não existir
          // no banco, só esta falha, e os leads continuam na tela.
          clienteNavegador()
            .from("leads_premium")
            .select(COLUNAS_DONO)
            .eq("camada", camada)
            .then(({ data: donos }) => {
              if (!donos) return;
              const porId = new Map(
                (donos as unknown as Partial<LeadPremium>[]).map((d) => [d.id, d]),
              );
              setLista((atual) =>
                (atual ?? []).map((l) => ({ ...l, ...porId.get(l.id) })),
              );
            });
        }
      });
  }, [camada]);

  /// "Achar dono": a rota consulta o CNPJ e já grava; aqui só entra o que
  /// voltou. Ver src/lib/receita.ts.
  async function acharDono(lead: LeadPremium, cnpj?: string) {
    setErro("");
    setBuscandoDono((b) => ({ ...b, [lead.id]: true }));
    try {
      const r = await fetch("/api/dono", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: lead.id, ...(cnpj ? { cnpj } : {}) }),
      });
      const corpo = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErro(corpo.erro ?? "Não consegui procurar o dono agora.");
        return;
      }
      setLista((atual) =>
        (atual ?? []).map((l) =>
          l.id === lead.id ? { ...l, ...corpo.mudanca } : l,
        ),
      );
    } catch {
      setErro("Não consegui procurar o dono agora.");
    } finally {
      setBuscandoDono((b) => ({ ...b, [lead.id]: false }));
    }
  }

  /// Grava uma mudança de um lead. A tela muda na hora; se o banco recusar,
  /// volta só os campos daquele lead (voltar a lista inteira apagaria o que
  /// mudou em outro card nesse meio tempo).
  async function gravar(
    lead: LeadPremium,
    mudanca: Partial<LeadPremium>,
    falha: string,
  ) {
    setErro("");
    setLista((atual) =>
      (atual ?? []).map((l) => (l.id === lead.id ? { ...l, ...mudanca } : l)),
    );
    const r = await gravarLeadPremium(lead, mudanca);
    if (!r.ok) {
      setLista((atual) =>
        (atual ?? []).map((l) =>
          l.id === lead.id ? { ...l, ...r.desfazer } : l,
        ),
      );
      setErro(falha);
      return false;
    }
    return true;
  }

  /// "Enviar para Premium" (23/11): a aba Leads Premium fica só com os leads
  /// que o Pietro escolhe a dedo. O lead sai desta lista quando o banco aceita.
  async function moverCamada(lead: LeadPremium) {
    const destino = camada === "premium" ? "padrao" : "premium";
    const ok = await gravar(
      lead,
      { camada: destino },
      "Não consegui mover o lead. Tente de novo.",
    );
    if (ok) setLista((atual) => (atual ?? []).filter((l) => l.id !== lead.id));
  }

  /// Mudança feita à mão no seletor de status.
  function mudarStatus(lead: LeadPremium, status: Status) {
    const m = mudancaDeStatus(lead, status);
    if (!m) return;
    // Voltar para "Não contatado" é a correção de quem foi marcado como
    // enviado sem ter recebido nada: apaga o que o envio registrou.
    if (m.confirmar && !window.confirm(m.confirmar)) return;
    void gravar(
      lead,
      m.mudanca as Partial<LeadPremium>,
      "O status não foi salvo. Tente de novo.",
    );
  }

  /// Tocar em "Abrir conversa" ou "Retomar lead": o WhatsApp abre (pelo
  /// próprio link) com o texto escrito, o texto vai para a área de
  /// transferência como reserva, e o banco anota só que a conversa foi
  /// aberta. Status, data e contagem não mudam aqui.
  function abrirConversa(lead: LeadPremium, etapa: Etapa, texto: string) {
    navigator.clipboard?.writeText(texto).catch(() => {});
    void gravar(
      lead,
      { aberto_em: new Date().toISOString(), aberto_etapa: etapa },
      "A abertura da conversa não foi registrada, mas o WhatsApp abriu normalmente.",
    );
  }

  /// "Sim, enviei": a única ação que registra o envio. Repetir não duplica:
  /// o 1º retorno confirmado duas vezes continua sendo 1.
  async function confirmarEnvio(lead: LeadPremium) {
    if (salvando[lead.id]) return;
    setSalvando((s) => ({ ...s, [lead.id]: true }));
    const etapa = lead.aberto_etapa ?? "inicial";
    const quando = new Date().toISOString();
    const mudanca: Partial<LeadPremium> =
      etapa === "inicial"
        ? {
            status: lead.status === "novo" ? "enviado" : lead.status,
            enviado_em: lead.enviado_em ?? quando,
            // o hook do teste A/B (hook1..hook5) fica gravado: é por ele
            // que o funil compara as taxas de resposta
            versao:
              lead.status === "novo"
                ? mensagemDoBanco(lead.versao)
                  ? lead.versao
                  : `v9-${camadaDe(lead.camada)}-${varianteDoLead(lead)}`
                : lead.versao,
            mensagem_enviada: textoInicial(lead),
            aberto_em: null,
            aberto_etapa: null,
          }
        : {
            retomadas: Math.max(
              lead.retomadas ?? 0,
              etapa === "retomada2" ? 2 : 1,
            ),
            retomado_em: quando,
            aberto_em: null,
            aberto_etapa: null,
          };
    await gravar(
      lead,
      mudanca,
      "O envio não foi salvo. Toque em Sim, enviei de novo.",
    );
    setSalvando((s) => ({ ...s, [lead.id]: false }));
  }

  /// "Não enviei": tira o aviso e deixa o lead onde estava.
  function naoEnviei(lead: LeadPremium) {
    void gravar(
      lead,
      { aberto_em: null, aberto_etapa: null },
      "Não consegui limpar o aviso. Tente de novo.",
    );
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
  const contagem = contarAbas(lista ?? [], agora);
  const abertos = (lista ?? []).filter((l) => l.aberto_em);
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
  const dia = (iso: string | Date) =>
    new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
    });
  const diaHora = (iso: string) =>
    new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

  /// O botão que abre a conversa certa com o texto certo. Sem número, não há
  /// botão: link para ninguém é pior que nenhum link.
  function botaoAbrir(
    lead: LeadPremium,
    etapa: Etapa,
    texto: string,
    rotulo: string,
  ) {
    const numero = lead.whatsapp || lead.telefone;
    if (!numeroWhatsPremium(numero))
      return (
        <p className="text-ink-3">
          Este lead não tem WhatsApp cadastrado. Copie a mensagem e envie por
          outro canal.
        </p>
      );
    return (
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={linkWhatsPremium(numero, texto)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => abrirConversa(lead, etapa, texto)}
          className={`${BOTAO} flex-1`}
        >
          {rotulo}
        </a>
        <button
          onClick={() => copiar(texto, `${lead.id}-${etapa}`)}
          className={BOTAO_LEVE}
        >
          {copiado === `${lead.id}-${etapa}` ? "Copiado" : "Copiar a mensagem"}
        </button>
      </div>
    );
  }

  /// O retorno do lead, escolhido pelo que já aconteceu na conversa.
  function blocoRetomada(lead: LeadPremium) {
    const n = proximoRetorno(lead);
    if (!n) return null;
    const etapa: Etapa = n === 2 ? "retomada2" : "retomada1";
    const texto = mensagemDeRetomada(lead, n, agora);
    const porque =
      n === 2
        ? "Último retorno: encerra com educação e deixa a porta aberta."
        : lead.status === "encaminhou"
          ? "A recepção ficou de passar para quem decide: o retorno pergunta se chegou e oferece mandar direto."
          : lead.status === "visto"
            ? "Viu e não respondeu: o retorno não repete a apresentação, traz um ângulo novo e uma pergunta fácil."
            : "Não viu a primeira mensagem: o retorno resume em uma linha e oferece reenviar o vídeo.";
    return (
      <div className="flex flex-col gap-2 text-sm">
        <span className="text-ink-3">
          {n === 1 ? "1º retorno" : "2º e último retorno"} · {porque}
        </span>
        <p className="whitespace-pre-line rounded-card border border-white/10 p-3 text-[15px] leading-relaxed text-off">
          {texto}
        </p>
        {botaoAbrir(lead, etapa, texto, "Retomar lead")}
        <span className="text-ink-3">
          Antes de retomar, marque no status se viram (tique azul) ou não
          (tique cinza): é isso que escolhe o texto do retorno e mostra no funil
          o que falha.
        </span>
      </div>
    );
  }

  const filtradosNaAba = filtrarPremium(lista ?? [], {
    aba,
    ordem,
    busca,
    agora,
  });
  // "Perto de mim" (Rio Branco e arredores, em Canoas): vale em qualquer aba.
  const filtrados = soPerto
    ? filtradosNaAba.filter((l) => pertoDeMim(l.endereco))
    : filtradosNaAba;
  const quantosPerto = (lista ?? []).filter((l) => pertoDeMim(l.endereco)).length;

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-white/10 pb-4">
        <h1 className="text-3xl font-light tracking-tight">
          {camada === "premium" ? "Leads Premium" : "Leads"}
        </h1>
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
        Cada lead tem a mensagem pronta com a condição especial. Abrir a
        conversa não conta como envio: depois de mandar, confirme no card e o
        lead passa para Enviados; no dia do retorno, ele aparece em Para retomar.
      </p>

      {abertos.length > 0 && (
        <div className="mb-6 rounded-card border border-accent/40 p-4 text-sm">
          <p className="text-ink-2">
            {abertos.length === 1
              ? "1 conversa aberta espera a confirmação de envio:"
              : `${abertos.length} conversas abertas esperam a confirmação de envio:`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {abertos.map((l) => (
              <button
                key={l.id}
                onClick={() => {
                  const c = categoriaPremium(l, agora);
                  setAba(
                    c === "nao_contatado"
                      ? "contatar"
                      : c === "enviado"
                        ? "enviados"
                        : c === "retomar"
                          ? "retomar"
                          : "responderam",
                  );
                  setBusca(l.nome);
                }}
                className="rounded-btn border border-white/15 px-2 py-1 text-ink-2 transition hover:border-white/30"
              >
                {l.nome}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mb-8 flex flex-wrap items-center gap-3 text-sm">
        <div
          role="tablist"
          aria-label="Abas dos Leads Premium"
          className="flex flex-wrap rounded-btn border border-white/15 p-1"
        >
          {ABAS.map(([valor, rotulo]) => (
            <button
              key={valor}
              role="tab"
              aria-selected={aba === valor}
              onClick={() => setAba(valor)}
              className={`rounded-btn px-4 py-1.5 transition ${aba === valor ? "bg-accent text-white" : "text-ink-3 hover:text-ink-2"}`}
            >
              {rotulo} ({lista ? contagem[valor] : 0})
            </button>
          ))}
        </div>
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar pelo nome"
          aria-label="Buscar lead pelo nome"
          className="rounded-btn border border-white/15 bg-transparent px-3 py-1 text-ink-2 placeholder:text-ink-3"
        />
        <button
          type="button"
          aria-pressed={soPerto}
          onClick={() => setSoPerto((v) => !v)}
          className={`rounded-btn border px-3 py-1 transition ${soPerto ? "border-transparent bg-accent text-white" : "border-white/15 text-ink-2 hover:border-white/30"}`}
        >
          Perto de mim ({quantosPerto})
        </button>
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
      {lista && lista.length > 0 && filtrados.length === 0 && (
        <p className="py-16 text-center text-sm text-ink-3">
          {busca.trim()
            ? "Nenhum lead com esse nome nesta aba."
            : aba === "retomar"
              ? "Nenhum retorno vencido hoje. Os próximos estão em Enviados, com a data."
              : "Nenhum lead nesta aba."}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {filtrados.map((l) => {
          const { depois } = partesDaMensagem(l.mensagem);
          const categoria = categoriaPremium(l, agora);
          const inicial = categoria === "nao_contatado" ? textoInicial(l) : "";
          const proximo = proximoRetorno(l);
          const aPartir = retomarAPartirDe(l);
          return (
            <article key={l.id} className="painel flex flex-col gap-5 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-medium">{l.nome}</h3>
                  <p className="mt-1 text-sm text-ink-3">
                    {l.nicho} · {l.endereco}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void moverCamada(l)}
                    className="rounded-btn border border-white/15 px-3 py-1.5 text-sm text-ink-2 transition hover:border-accent/60 hover:text-off"
                  >
                    {camada === "premium" ? "Voltar para Leads" : "Enviar para Premium"}
                  </button>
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
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {l.nota != null && (
                  <span className="text-accent-lit">
                    ★{" "}
                    {Number(l.nota)
                      .toFixed(1)
                      .replace(".", ",")}{" "}
                    · {l.avaliacoes} avaliações no Google
                  </span>
                )}
                <span className="text-ink-3">
                  Hoje o site é: {l.link_atual}
                </span>
                <span className="tabular text-ink-3">{l.telefone}</span>
              </div>

              {pertoDeMim(l.endereco) && (
                <ReuniaoPresencial
                  nome={l.curto || l.nome}
                  whatsapp={l.whatsapp || l.telefone}
                  reuniao={reunioes[l.id]}
                  onMudar={(m) => mudarReuniao(l, m)}
                />
              )}

              <LinhaDono
                lead={l}
                buscando={!!buscandoDono[l.id]}
                onAchar={(cnpj) => void acharDono(l, cnpj)}
              />

              <p className="whitespace-pre-line text-sm leading-relaxed text-ink-2">
                {l.observacao}
              </p>

              {/* A conversa foi aberta pelo app: só ele sabe se mandou. */}
              {l.aberto_em && (
                <div className="flex flex-col gap-3 rounded-card border border-accent/50 p-4 text-sm">
                  <p className="text-ink-2">
                    Você abriu a conversa ({ETAPA[l.aberto_etapa ?? "inicial"]}
                    ) em {diaHora(l.aberto_em)}. A mensagem foi enviada?
                  </p>
                  <p className="text-ink-3">
                    O lead só muda de aba quando você confirma.
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      onClick={() => void confirmarEnvio(l)}
                      disabled={!!salvando[l.id]}
                      className={`${BOTAO} flex-1 disabled:opacity-50`}
                    >
                      {salvando[l.id] ? "Salvando…" : "Sim, enviei"}
                    </button>
                    <button onClick={() => naoEnviei(l)} className={BOTAO_LEVE}>
                      Não enviei
                    </button>
                    <a
                      href={linkWhatsPremium(
                        l.whatsapp || l.telefone,
                        textoDaEtapa(l, l.aberto_etapa ?? "inicial", agora),
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={BOTAO_LEVE}
                    >
                      Abrir de novo
                    </a>
                  </div>
                </div>
              )}

              {categoria === "nao_contatado" && (
                <ol className="flex flex-col gap-3 text-sm">
                  <li className="flex flex-col gap-2">
                    <span className="text-ink-3">
                      1. Toque em Abrir conversa: o seu WhatsApp abre na
                      conversa de {l.curto || l.nome} com esta mensagem já
                      escrita (ela também fica copiada, caso precise colar).
                      Melhor de terça a quinta, das 9h às 11h ou das 14h às
                      16h.
                    </span>
                    <p className="whitespace-pre-line rounded-card border border-white/10 p-3 text-[15px] leading-relaxed text-off">
                      {inicial}
                    </p>
                    {botaoAbrir(l, "inicial", inicial, "Abrir conversa")}
                  </li>
                  {/* 21/10: o vídeo não vai junto; ele é feito para quem
                      responder pedindo para ver como ficaria. */}
                  <li className="text-ink-3">
                    2. Mande só o texto, sem vídeo. Depois de enviar, confirme
                    no card. Abrir a conversa não muda nada sozinho. Se pedirem
                    o vídeo, peça ao Claude
                    {l.video_url ? (
                      <>
                        {" "}(este já está pronto:{" "}
                        <span className="text-ink-2">
                          {PASTA_VIDEOS}\{l.video_url}
                        </span>
                        )
                      </>
                    ) : null}
                    .
                  </li>
                  {depois && (
                    <li className="flex flex-col gap-2">
                      <span className="text-ink-3">O fechamento</span>
                      <p className="whitespace-pre-line rounded-card border border-white/10 p-3 text-[15px] leading-relaxed text-off">
                        {depois}
                      </p>
                      <button
                        onClick={() => copiar(depois, l.id)}
                        className={BOTAO_LEVE}
                      >
                        {copiado === l.id ? "Copiado" : "Copiar o fechamento"}
                      </button>
                    </li>
                  )}
                </ol>
              )}

              {categoria !== "nao_contatado" && (
                <p className="text-sm text-ink-3">
                  {l.enviado_em
                    ? `Primeira mensagem em ${dia(l.enviado_em)}`
                    : "Primeira mensagem sem data registrada"}
                  {(l.retomadas ?? 0) >= 1 && l.retomado_em
                    ? ` · ${(l.retomadas ?? 0) >= 2 ? "último retorno" : "1º retorno"} em ${dia(l.retomado_em)}`
                    : ""}
                  .
                  {categoria === "enviado" &&
                    (proximo && aPartir
                      ? ` Próximo passo: ${proximo === 1 ? "1º retorno" : "último retorno"} a partir de ${dia(aPartir)}.`
                      : (l.retomadas ?? 0) >= 2
                        ? " Já recebeu os 2 retornos. Não mande mais nada: mensagem sem resposta conta no limite do WhatsApp. Se responderem, use o roteiro abaixo."
                        : "")}
                </p>
              )}

              {categoria === "retomar" && blocoRetomada(l)}

              {categoria === "enviado" && proximo && (
                <details className="rounded-card border border-white/10 p-3 text-sm">
                  <summary className="cursor-pointer text-ink-2">
                    Retomar antes do prazo
                  </summary>
                  <div className="mt-3">
                    {blocoRetomada(l)}
                  </div>
                </details>
              )}

              {categoria !== "nao_contatado" &&
                (l.mensagem_enviada || l.mensagem) && (
                  <details className="rounded-card border border-white/10 p-3 text-sm">
                    <summary className="cursor-pointer text-ink-2">
                      {l.mensagem_enviada
                        ? "A primeira mensagem que foi enviada"
                        : "A mensagem registrada deste lead"}
                    </summary>
                    <p className="mt-3 whitespace-pre-line leading-relaxed text-ink-3">
                      {partesDaMensagem(l.mensagem_enviada ?? l.mensagem).antes}
                    </p>
                  </details>
                )}

              <details
                open={categoria === "respondeu"}
                className="rounded-card border border-white/10 p-3 text-sm"
              >
                <summary className="cursor-pointer font-medium text-ink-2">
                  Se responderem: o que mandar
                </summary>
                <div className="mt-3 flex flex-col gap-4">
                  {roteiroDeResposta({
                    nome: l.nome,
                    nicho: l.nicho,
                    decisor: l.decisor,
                    camada: l.camada,
                  }).map((r) => {
                    const chave = `${l.id}-${r.situacao}`;
                    return (
                      <div key={chave} className="flex flex-col gap-2">
                        <span className="text-accent-lit">{r.situacao}</span>
                        <p className="whitespace-pre-line text-[15px] leading-relaxed text-off">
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

/// "Dono: Fulano (Sócio-Administrador) · telefone do cadastro", ou o botão
/// para procurar. O telefone do cadastro só vira o WhatsApp do lead quando é
/// celular, outro número e ninguém falou com ele ainda (`mudancaDoDono`).
function LinhaDono({
  lead,
  buscando,
  onAchar,
}: {
  lead: LeadPremium;
  buscando: boolean;
  onAchar: (cnpj?: string) => void;
}) {
  const [colado, setColado] = useState("");
  const botao = (rotulo: string) => (
    <button
      onClick={() => onAchar()}
      disabled={buscando}
      className="text-ink-3 underline underline-offset-2 transition hover:text-off disabled:opacity-50"
    >
      {buscando ? "Procurando no CNPJ…" : rotulo}
    </button>
  );

  if (!lead.dono_buscado_em) {
    return <div className="text-sm">{botao("Achar dono (CNPJ)")}</div>;
  }
  if (!lead.dono_nome && !lead.dono_telefone) {
    // Sem CNPJ no site nem na busca: uma pesquisa no Google com o nome e
    // a cidade costuma achar, e colar aqui faz o resto (BrasilAPI e a
    // conferência de cidade e situação).
    return (
      <form
        className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (colado.replace(/\D/g, "").length === 14) onAchar(colado);
        }}
      >
        <span>CNPJ não encontrado.</span>
        <input
          value={colado}
          onChange={(e) => setColado(e.target.value)}
          placeholder="Colar CNPJ"
          inputMode="numeric"
          aria-label={`CNPJ de ${lead.nome}`}
          className="w-44 rounded-btn border border-white/15 bg-transparent px-2 py-1 text-off"
        />
        <button
          type="submit"
          disabled={buscando || colado.replace(/\D/g, "").length !== 14}
          className="underline underline-offset-2 transition hover:text-off disabled:opacity-50"
        >
          {buscando ? "Consultando…" : "Consultar"}
        </button>
        {botao("Tentar de novo")}
      </form>
    );
  }
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {lead.dono_nome && (
        <span className="text-off">
          Dono: {lead.dono_nome}
          {lead.dono_qualificacao && ` (${lead.dono_qualificacao.toLowerCase()})`}
        </span>
      )}
      {lead.dono_telefone && (
        <span className="tabular text-ink-2">
          {lead.telefone_origem === "receita"
            ? "telefone do cadastro, agora é o WhatsApp do lead"
            : `telefone do cadastro: ${formatarTelefone(lead.dono_telefone)}`}
        </span>
      )}
      {lead.telefone_atendimento && lead.telefone_origem === "receita" && (
        <span className="tabular text-ink-3">
          atendimento: {lead.telefone_atendimento}
        </span>
      )}
      {lead.dono_chance && (
        <span
          className={
            lead.dono_chance.startsWith("alta")
              ? "text-ok"
              : lead.dono_chance.startsWith("media")
                ? "text-ink-2"
                : "text-warn"
          }
        >
          Chance de falar direto com o dono:{" "}
          {lead.dono_chance.replace(/^media/, "média")}
        </span>
      )}
      <span className="text-ink-3">
        fonte: Receita/CNPJ{" "}
        {lead.cnpj?.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")}
      </span>
    </div>
  );
}
