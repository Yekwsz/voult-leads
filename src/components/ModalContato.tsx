"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { marcarDossieEnviado } from "@/lib/armazenamento";
import { DIAS_PARA_RETORNAR, proximoRetorno } from "@/lib/canais";
import { linkEmail } from "@/lib/email";
import { linkPerfil } from "@/lib/instagram";
import {
  escolherModelo,
  modelosDoCanal,
  renderizarAssunto,
  renderizarMensagem,
} from "@/lib/mensagem";
import { MOTIVO_LABEL, detectarMotivo } from "@/lib/motivo";
import {
  assuntoSemDossie,
  mensagemDeRetorno,
  type VerificacaoSite,
} from "@/lib/retorno";
import type { OportunidadeId } from "@/lib/analista";
import { CANAL_LABEL } from "@/lib/tipos";
import type { CanalId, Lead, StatusCanal } from "@/lib/tipos";
import { formatarTelefone, linkWhatsapp } from "@/lib/whatsapp";

type Analise = {
  porQue: {
    observacao: string;
    oportunidade: string;
    solucao: string;
    argumento: string;
  };
  prioridade: string;
  alertas: string[];
  revisao: {
    aprovada: boolean;
    falhas: string[];
    avisos: string[];
    tentativas: number;
  } | null;
};

/// Um dossiê como a rota devolve: a mensagem e a análise que a gerou.
type DossieSalvo = {
  id: string;
  texto: string;
  porQue: Analise["porQue"];
  dossie: {
    prioridade: string;
    alertas?: string[];
    oportunidade?: { id: OportunidadeId; titulo: string };
  };
  revisao: Analise["revisao"];
  criadoEm: string;
  enviadaEm: string | null;
  mensagemEnviada: string | null;
};

type Props = {
  lead: Lead;
  canal: CanalId;
  remetente: string;
  /// Quem assina e o que a pessoa faz. Entram na mensagem para o texto
  /// servir a quem vende site, a quem gerencia trafego e a qualquer
  /// outro que use a mesma lista.
  empresa?: string;
  profissao?: string;
  servico?: string;
  nomeResponsavel?: string;
  onFechar: () => void;
  onContatado: (canal: CanalId) => void;
  /// Mandou o retorno número 1 ou 2 para quem não respondeu.
  onRetornoEnviado: (canal: CanalId, numero: 1 | 2) => void;
  /// Marcar sem mandar nada: "já respondeu", "disse que não".
  onMarcarStatus: (canal: CanalId, status: StatusCanal) => void;
};

function dataCurta(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function analiseDe(d: DossieSalvo): Analise {
  return {
    porQue: d.porQue,
    prioridade: d.dossie.prioridade,
    alertas: d.dossie.alertas ?? [],
    revisao: d.revisao ?? null,
  };
}

export function ModalContato({
  lead,
  canal,
  remetente,
  empresa,
  profissao,
  servico,
  nomeResponsavel,
  onFechar,
  onContatado,
  onRetornoEnviado,
  onMarcarStatus,
}: Props) {
  const disponiveis = useMemo(() => modelosDoCanal(canal), [canal]);
  const sugerido = useMemo(() => escolherModelo(lead, canal), [lead, canal]);
  const [modeloId, setModeloId] = useState(sugerido.id);

  /// ══════════════════════════════════════════════════════════════
  ///  PRIMEIRO CONTATO OU RETORNO
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  Decidido uma vez, quando o modal abre. Se o canal está esperando
  ///  resposta e ainda cabe retorno, o modal escreve o RETORNO, curto e
  ///  ligado ao que foi enviado. Antes ele escrevia uma mensagem de
  ///  primeiro contato de novo, com apresentação, para quem já tinha
  ///  recebido uma.
  const [numeroRetorno] = useState(() => proximoRetorno(lead.canais[canal]));
  const emRetorno = numeroRetorno !== null;
  /// Quantos dias desde o último toque. Retorno cedo demais parece
  /// cobrança; a tela avisa, mas não impede.
  const [diasDesdeToque] = useState(() => {
    const estado = lead.canais[canal];
    const ultimo = estado?.ultimoRetornoEm ?? estado?.contatadoEm;
    if (!ultimo) return null;
    const dias = Math.floor((Date.now() - Date.parse(ultimo)) / 86_400_000);
    return Number.isNaN(dias) ? null : dias;
  });

  /// O assunto do retorno (do dossiê salvo) e o site conferido agora (de
  /// `/api/reconferir`) chegam por caminhos diferentes. Cada um, ao chegar,
  /// reescreve o texto com os dois, então quem chega por último escreve a
  /// versão completa.
  const assuntoRetornoRef = useRef<{
    oportunidade: OportunidadeId | null;
    titulo: string | null;
  } | null>(null);
  const verificacaoRef = useRef<VerificacaoSite | null>(null);
  const [conferencia, setConferencia] = useState<
    | { estado: "conferindo" }
    | { estado: "feita"; verificacao: VerificacaoSite | null }
    | { estado: "falhou" }
    | null
  >(() =>
    numeroRetorno && lead.id && lead.negocio.site
      ? { estado: "conferindo" }
      : null,
  );

  const contexto = useMemo(
    () => ({
      remetente: remetente || "[seu nome]",
      empresa,
      profissao,
      servico,
      nomeResponsavel,
    }),
    [remetente, empresa, profissao, servico, nomeResponsavel],
  );

  const [texto, setTexto] = useState(() => {
    if (!numeroRetorno) return renderizarMensagem(lead, sugerido, contexto);
    // Sem dossiê (abordados antes de 21/09), o assunto sai do diagnóstico.
    // Com dossiê, o efeito abaixo troca pelo assunto do que foi enviado.
    const semDossie = assuntoSemDossie(lead.negocio.site, lead.diagnostico);
    return mensagemDeRetorno({
      numero: numeroRetorno,
      nomeNegocio: lead.negocio.nome,
      remetente,
      empresa: empresa || "",
      oportunidade: semDossie?.oportunidade ?? null,
      tituloOportunidade: semDossie?.titulo ?? null,
      diasDesdeContato: diasDesdeToque,
    });
  });
  const [assunto, setAssunto] = useState(() =>
    numeroRetorno
      ? "Sobre a mensagem que te mandei"
      : renderizarAssunto(lead, sugerido, contexto),
  );
  const [copiado, setCopiado] = useState(false);
  /// A conversa (ou o e-mail, ou o perfil) foi aberta e falta ele dizer se
  /// mandou. Abrir não é enviar: até 13/10/2026 o clique já marcava "contato
  /// iniciado", e quem só tinha aberto saía da lista de não contatados.
  const [aberto, setAberto] = useState(false);

  /// ══════════════════════════════════════════════════════════════
  ///  A MENSAGEM ESCRITA PARA ESTE LUGAR
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  Pedido de 14/09/2026: cada lugar com uma mensagem diferente, e não o
  ///  modelo com o nome trocado. O modelo aparece na hora e a IA escreve
  ///  por cima quando responde. Se ela falhar, o modelo fica, e a tela diz
  ///  por quê.
  ///
  ///  Desde 23/09/2026 o modal pergunta antes se já existe uma mensagem
  ///  escrita para este lead (dos últimos 30 dias). Existindo, ela volta
  ///  como estava, sem gastar a cota da IA e sem trocar o texto que ele já
  ///  tinha lido. A IA só escreve de novo quando ele pede outra versão.
  ///
  ///  A IA nunca apaga o que ele digitou. Se ele mexeu no texto enquanto
  ///  ela escrevia, a resposta dela é descartada. É o mesmo cuidado que
  ///  resolveu o texto revisado à mão que sumia quando o lead mudava.
  type EstadoIa = "escrevendo" | "pronta" | "salva" | "falhou" | "indisponivel";
  const [estadoIa, setEstadoIa] = useState<EstadoIa>(
    lead.id && !emRetorno ? "escrevendo" : "indisponivel",
  );
  const [avisoIa, setAvisoIa] = useState<string | null>(
    lead.id ? null : "Lead de demonstração, então a mensagem usa o modelo.",
  );
  const [versao, setVersao] = useState(0);
  const editadoRef = useRef(false);
  /// O que ele mesmo viu no negócio. Só entra na mensagem quando ele pede
  /// outra versão, para o texto não reescrever a cada letra digitada.
  const [observacao, setObservacao] = useState("");
  const observacaoRef = useRef("");
  const [analise, setAnalise] = useState<Analise | null>(null);
  /// O dossiê da mensagem que está na tela: é ele que vira "enviado".
  const [dossieId, setDossieId] = useState<string | null>(null);
  const [escritaEm, setEscritaEm] = useState<string | null>(null);
  /// No retorno: o que foi mandado da primeira vez, para ele reler.
  const [enviadaAntes, setEnviadaAntes] = useState<{
    texto: string;
    em: string | null;
  } | null>(null);

  useEffect(() => {
    if (!lead.id) return;
    let cancelado = false;
    const controle = new AbortController();

    async function escreverNova() {
      const resposta = await fetch("/api/mensagem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          placeId: lead.negocio.placeId,
          canal,
          remetente: remetente || undefined,
          empresa: empresa || undefined,
          observacao: observacaoRef.current.trim() || undefined,
        }),
        signal: controle.signal,
      });
      const dados = (await resposta.json().catch(() => ({}))) as Partial<DossieSalvo> & {
        erro?: string;
      };
      if (cancelado) return;
      if (resposta.ok && dados.texto) {
        if (!editadoRef.current) setTexto(dados.texto);
        if (dados.porQue && dados.dossie) {
          setAnalise(analiseDe(dados as DossieSalvo));
        }
        setDossieId(dados.id ?? null);
        setEscritaEm(null);
        setEstadoIa("pronta");
        setAvisoIa(null);
      } else {
        setEstadoIa("falhou");
        setAvisoIa(dados.erro ?? "A IA não respondeu. A mensagem usa o modelo.");
      }
    }

    async function executar() {
      // "Escrever outra versão" vai direto para a IA.
      if (versao > 0) return escreverNova();

      const consulta = await fetch(
        `/api/mensagem?placeId=${encodeURIComponent(lead.negocio.placeId)}&canal=${canal}`,
        { signal: controle.signal },
      ).catch(() => null);
      const salvos = consulta?.ok
        ? ((await consulta.json().catch(() => ({}))) as {
            ultimo?: DossieSalvo | null;
            enviado?: DossieSalvo | null;
          })
        : {};
      if (cancelado) return;

      if (numeroRetorno) {
        // O assunto do retorno vem do que foi ENVIADO; sem isso, do último
        // escrito; sem nenhum dos dois, fica o genérico que já está na tela.
        const base = salvos.enviado ?? salvos.ultimo ?? null;
        if (base) {
          assuntoRetornoRef.current = {
            oportunidade: base.dossie.oportunidade?.id ?? null,
            titulo: base.dossie.oportunidade?.titulo ?? null,
          };
          if (!editadoRef.current) {
            setTexto(
              mensagemDeRetorno({
                numero: numeroRetorno,
                nomeNegocio: lead.negocio.nome,
                remetente,
                empresa: empresa || "",
                oportunidade: assuntoRetornoRef.current.oportunidade,
                tituloOportunidade: assuntoRetornoRef.current.titulo,
                diasDesdeContato: diasDesdeToque,
                verificacao: verificacaoRef.current,
              }),
            );
          }
          setEnviadaAntes({
            texto: base.mensagemEnviada ?? base.texto,
            em: base.enviadaEm ?? base.criadoEm,
          });
          setAnalise(analiseDe(base));
        }
        return;
      }

      const ultimo = salvos.ultimo;
      if (ultimo) {
        if (!editadoRef.current) setTexto(ultimo.mensagemEnviada ?? ultimo.texto);
        setAnalise(analiseDe(ultimo));
        setDossieId(ultimo.id);
        setEscritaEm(ultimo.criadoEm);
        setEstadoIa("salva");
        setAvisoIa(null);
        return;
      }

      return escreverNova();
    }

    executar().catch(() => {
      if (cancelado) return;
      setEstadoIa("falhou");
      setAvisoIa("A IA não respondeu. A mensagem usa o modelo.");
    });

    return () => {
      cancelado = true;
      controle.abort();
    };
  }, [lead.id, lead.negocio.placeId, lead.negocio.nome, canal, remetente, empresa, versao, numeroRetorno, diasDesdeToque]);

  // ═══ O SITE, CONFERIDO AGORA ═══
  // O retorno só diz "testei de novo hoje" com o teste de hoje. Ver
  // "TESTEI DE NOVO HOJE" em src/lib/retorno.ts.
  useEffect(() => {
    if (!numeroRetorno || !lead.id || !lead.negocio.site) return;
    let cancelado = false;
    const controle = new AbortController();

    fetch("/api/reconferir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ placeId: lead.negocio.placeId }),
      signal: controle.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((dados: { verificacao?: VerificacaoSite | null } | null) => {
        if (cancelado) return;
        if (!dados) {
          setConferencia({ estado: "falhou" });
          return;
        }
        verificacaoRef.current = dados.verificacao ?? null;
        setConferencia({ estado: "feita", verificacao: verificacaoRef.current });
        if (editadoRef.current) return;
        const semDossie = assuntoSemDossie(lead.negocio.site, lead.diagnostico);
        const assuntoBase = assuntoRetornoRef.current ?? semDossie;
        setTexto(
          mensagemDeRetorno({
            numero: numeroRetorno,
            nomeNegocio: lead.negocio.nome,
            remetente,
            empresa: empresa || "",
            oportunidade: assuntoBase?.oportunidade ?? null,
            tituloOportunidade: assuntoBase?.titulo ?? null,
            diasDesdeContato: diasDesdeToque,
            verificacao: verificacaoRef.current,
          }),
        );
      })
      .catch(() => {
        if (!cancelado) setConferencia({ estado: "falhou" });
      });

    return () => {
      cancelado = true;
      controle.abort();
    };
  }, [lead.id, lead.negocio.placeId, lead.negocio.site, lead.negocio.nome, lead.diagnostico, numeroRetorno, remetente, empresa, diasDesdeToque]);

  function escreverOutraVersao() {
    editadoRef.current = false;
    observacaoRef.current = observacao;
    setEstadoIa("escrevendo");
    setAvisoIa(null);
    setVersao((v) => v + 1);
  }

  /// ══════════════════════════════════════════════════════════════
  ///  TROCAR DE MODELO REESCREVE O TEXTO, E SÓ ISSO
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  Comparar o modelo anterior durante o render é a receita da
  ///  documentação do React: reescreve quando, e somente quando, ele
  ///  escolhe outro modelo. Um `useEffect` aqui reescrevia o textarea por
  ///  cima do que ele tinha acabado de digitar.
  const [modeloAnterior, setModeloAnterior] = useState(modeloId);
  if (modeloAnterior !== modeloId) {
    const modelo = disponiveis.find((m) => m.id === modeloId) ?? sugerido;
    setModeloAnterior(modeloId);
    setTexto(renderizarMensagem(lead, modelo, contexto));
    setAssunto(renderizarAssunto(lead, modelo, contexto));
  }

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  const motivo = detectarMotivo(lead.negocio, lead.diagnostico);
  const whats = lead.canais.whatsapp;
  const insta = lead.canais.instagram;
  const mail = lead.canais.email;

  const destino =
    canal === "whatsapp"
      ? whats
        ? linkWhatsapp(whats.numero, texto)
        : null
      : canal === "instagram"
        ? insta
          ? linkPerfil(insta.username)
          : null
        : mail
          ? linkEmail(mail.endereco, assunto, texto)
          : null;

  const contatoNaTela =
    canal === "whatsapp" && whats
      ? formatarTelefone(whats.numero)
      : canal === "instagram" && insta
        ? `@${insta.username}`
        : canal === "email" && mail
          ? mail.endereco
          : "sem contato";

  /// O que acontece quando ele manda: no primeiro contato, o canal vira
  /// "contato iniciado" e o dossiê guarda o texto que saiu de verdade; no
  /// retorno, conta mais um retorno e a fila recomeça a contar os dias.
  function registrarEnvio() {
    if (numeroRetorno) {
      onRetornoEnviado(canal, numeroRetorno);
      return;
    }
    if (dossieId) {
      void marcarDossieEnviado(dossieId, texto).catch((e) =>
        console.warn("Não foi possível marcar a mensagem como enviada:", e),
      );
    }
    onContatado(canal);
  }

  /// No plano gratuito do Zoho não existe IMAP, então pode não haver
  /// programa de e-mail instalado para o link abrir. Copiar assunto e texto
  /// juntos funciona em qualquer lugar, inclusive no webmail.
  async function copiarEmail() {
    try {
      await navigator.clipboard.writeText(`${assunto}\n\n${texto}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
      setAberto(true);
    } catch {
      setCopiado(false);
    }
  }

  async function copiarECaminhar() {
    // No Instagram a mensagem não cabe no link: nenhuma URL pública abre a
    // caixa de mensagem de um perfil arbitrário com texto preenchido. Então
    // o texto vai para a área de transferência e o perfil abre, e o usuário
    // cola no direct. É o máximo que a plataforma permite oficialmente.
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      // Sem permissão de área de transferência o perfil abre mesmo assim.
    }
    setAberto(true);
  }

  const ocupado = estadoIa === "escrevendo";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onFechar}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-panel border border-white/10 bg-graphite-2 sm:rounded-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
          <div className="min-w-0">
            <p className="text-label text-accent uppercase">
              {CANAL_LABEL[canal]}
              {numeroRetorno && ` · retorno ${numeroRetorno} de 2`}
            </p>
            <h2 className="mt-2 truncate text-lg font-medium">
              {lead.negocio.nome}
            </h2>
            <p className="mt-1 text-sm text-ink-3">
              {contatoNaTela} · {MOTIVO_LABEL[motivo]}
            </p>
          </div>
          <button
            onClick={onFechar}
            className="shrink-0 rounded-btn px-3 py-1.5 text-sm text-ink-3 transition hover:bg-graphite-3 hover:text-off"
          >
            Fechar
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {emRetorno ? (
            <>
              {/* ═══════════════════════════════════════════════════
                  O RETORNO
                  ═══════════════════════════════════════════════════

                  Primeiro a pergunta que evita o pior erro do retorno:
                  insistir com quem já respondeu. Ele não marca as
                  respostas no sistema (nenhuma marcada até 23/09/2026),
                  então a tela pergunta antes de oferecer o envio. */}
              <div className="mb-5 rounded-btn border border-white/10 px-4 py-3 text-sm text-ink-2">
                <p>
                  {numeroRetorno === 1
                    ? "Esta pessoa recebeu a primeira mensagem e não respondeu. Se ela já respondeu por lá, marque aqui antes, para não mandar retorno."
                    : "Este é o último retorno. Depois dele, o lead sai da fila de retorno."}
                </p>
                {diasDesdeToque !== null && diasDesdeToque < DIAS_PARA_RETORNAR && (
                  <p className="mt-2 text-accent-lit">
                    {diasDesdeToque === 0
                      ? "A última mensagem foi hoje."
                      : `A última mensagem foi há ${diasDesdeToque} ${diasDesdeToque === 1 ? "dia" : "dias"}.`}{" "}
                    O ideal é esperar {DIAS_PARA_RETORNAR} dias antes do retorno.
                  </p>
                )}
                {conferencia && (
                  <p className="mt-2 text-xs text-ink-3">
                    {conferencia.estado === "conferindo"
                      ? "Conferindo o site agora..."
                      : conferencia.estado === "falhou"
                        ? "Não deu para conferir o site agora, então o retorno não fala dele."
                        : conferencia.verificacao === null
                          ? "Site conferido agora: não deu para saber se abre, então o retorno não fala dele."
                          : conferencia.verificacao.situacao === "abre"
                            ? "Site conferido agora: está abrindo. O retorno não fala de site fora do ar."
                            : "Site conferido agora: continua com problema, e o retorno já diz isso."}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => onMarcarStatus(canal, "respondeu")}
                    className="rounded-btn border border-white/15 px-3 py-1.5 text-xs text-off transition hover:border-white/30"
                  >
                    Já respondeu
                  </button>
                  <button
                    onClick={() => onMarcarStatus(canal, "perdeu")}
                    className="rounded-btn border border-white/15 px-3 py-1.5 text-xs text-off transition hover:border-white/30"
                  >
                    Disse que não tem interesse
                  </button>
                </div>
              </div>

              {enviadaAntes && (
                <details className="mb-5 rounded-btn border border-white/10 px-4 py-3 text-sm">
                  <summary className="cursor-pointer text-ink-2">
                    A primeira mensagem{enviadaAntes.em ? `, de ${dataCurta(enviadaAntes.em)}` : ""}
                  </summary>
                  <p className="mt-3 whitespace-pre-line text-ink-3">
                    {enviadaAntes.texto}
                  </p>
                </details>
              )}
            </>
          ) : (
            <>
              {/* ═══════════════════════════════════════════════════
                  QUAL MODELO, E POR QUE ESTE
                  ═══════════════════════════════════════════════════

                  O modelo certo já vinha escolhido pelo problema medido
                  no lead, mas em silêncio. Quem abre o modal precisa ver
                  que a mensagem já está apontada para a dor daquele
                  negócio, senão relê tudo antes de cada envio. */}
              <p className="text-label mb-2 text-ink-3 uppercase">Modelo</p>
              <p className="mb-3 text-sm text-ink-2">
                Este lead entrou na lista porque{" "}
                <strong className="text-accent-lit">
                  {MOTIVO_LABEL[motivo].toLowerCase()}
                </strong>
                , então a mensagem já começa por aí.
              </p>
              <div className="mb-5 flex flex-wrap gap-2">
                {disponiveis.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setModeloId(m.id)}
                    className={`rounded-btn border px-3 py-1.5 text-sm transition ${
                      m.id === modeloId
                        ? "border-accent bg-accent/15 text-off"
                        : "border-white/10 text-ink-3 hover:border-white/25 hover:text-off"
                    }`}
                  >
                    {m.titulo}
                    {m.id === sugerido.id && (
                      <span className="ml-1.5 text-xs text-accent-lit">
                        sugerido
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}

          {canal === "email" && (
            <>
              <p className="text-label mb-2 text-ink-3 uppercase">Assunto</p>
              <input
                value={assunto}
                onChange={(e) => setAssunto(e.target.value)}
                className="campo mb-5 w-full"
              />
            </>
          )}

          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-label text-ink-3 uppercase">
              {emRetorno ? "O retorno, curto" : "Revise a mensagem antes de enviar"}
            </p>
            {lead.id && !emRetorno && (
              <button
                onClick={escreverOutraVersao}
                disabled={ocupado}
                className="-my-1 py-1 text-xs text-accent-lit underline underline-offset-2 transition hover:text-accent disabled:cursor-wait disabled:text-ink-3 disabled:no-underline"
              >
                {ocupado ? "Escrevendo..." : "Escrever outra versão"}
              </button>
            )}
          </div>
          {!emRetorno && (
            <p
              className={`mb-2 text-xs ${estadoIa === "pronta" || estadoIa === "salva" ? "text-ok" : "text-ink-3"}`}
              aria-live="polite"
            >
              {estadoIa === "escrevendo"
                ? `Escrevendo uma mensagem só para ${lead.negocio.nome}...`
                : estadoIa === "pronta"
                  ? "Mensagem escrita para este lugar, com o que foi conferido sobre ele."
                  : estadoIa === "salva"
                    ? `Mensagem escrita em ${dataCurta(escritaEm)} para este lugar. Para uma nova, clique em "Escrever outra versão".`
                    : avisoIa}
            </p>
          )}
          <textarea
            value={texto}
            onChange={(e) => {
              editadoRef.current = true;
              setTexto(e.target.value);
            }}
            rows={emRetorno ? 7 : 11}
            className="campo w-full resize-y leading-relaxed"
          />

          {lead.id && !emRetorno && (
            <>
              <p className="text-label mt-5 mb-2 text-ink-3 uppercase">
                O que tu viste neste negócio? (opcional)
              </p>
              <input
                value={observacao}
                onChange={(e) => setObservacao(e.target.value.slice(0, 400))}
                placeholder="Ex.: no Instagram mostram muito clareamento e lentes"
                className="campo w-full"
              />
              <p className="mt-1 text-xs text-ink-3">
                Só o que tu conferiu com os teus olhos. Clique em &quot;Escrever
                outra versão&quot; para a mensagem usar isso.
              </p>
            </>
          )}

          {analise && (
            <details className="mt-5 rounded-btn border border-white/10 px-4 py-3 text-sm">
              <summary className="cursor-pointer text-ink-2">
                {emRetorno ? "O que foi visto neste negócio" : "Por que esta mensagem foi escrita"} · prioridade{" "}
                <strong className="text-accent-lit">{analise.prioridade}</strong>
              </summary>
              <dl className="mt-3 space-y-2 text-ink-3">
                <div>
                  <dt className="text-label uppercase">O que foi visto</dt>
                  <dd className="text-ink-2">{analise.porQue.observacao}</dd>
                </div>
                <div>
                  <dt className="text-label uppercase">Oportunidade</dt>
                  <dd className="text-ink-2">{analise.porQue.oportunidade}</dd>
                </div>
                <div>
                  <dt className="text-label uppercase">Solução</dt>
                  <dd className="text-ink-2">{analise.porQue.solucao}</dd>
                </div>
                <div>
                  <dt className="text-label uppercase">Argumento</dt>
                  <dd className="text-ink-2">{analise.porQue.argumento}</dd>
                </div>
                {analise.alertas.length > 0 && (
                  <div>
                    <dt className="text-label uppercase">Atenção</dt>
                    <dd className="text-ink-2">{analise.alertas.join(" · ")}</dd>
                  </div>
                )}
                {analise.revisao && !emRetorno && (
                  <div>
                    <dt className="text-label uppercase">Revisão automática</dt>
                    <dd className="text-ink-2">
                      {analise.revisao.aprovada
                        ? `Aprovada em ${analise.revisao.tentativas} tentativa(s).`
                        : `Não aprovada: ${analise.revisao.falhas.join("; ")}. Revise antes de enviar.`}
                      {analise.revisao.avisos.length > 0 &&
                        ` Avisos: ${analise.revisao.avisos.join("; ")}.`}
                    </dd>
                  </div>
                )}
              </dl>
            </details>
          )}
        </div>

        <footer className="border-t border-white/10 px-6 py-4">
          {destino && aberto && (
            <div className="mb-3 rounded-btn border border-accent/40 px-4 py-3 text-sm">
              <p className="text-off">
                {canal === "email"
                  ? "O e-mail foi enviado?"
                  : "A mensagem foi enviada?"}{" "}
                <span className="text-ink-3">
                  O lead só muda de status quando você confirma.
                </span>
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button
                  onClick={() => {
                    setAberto(false);
                    registrarEnvio();
                  }}
                  className="flex-1 rounded-btn bg-accent-cta px-4 py-2.5 text-sm font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
                >
                  Sim, enviei
                </button>
                <button
                  onClick={() => setAberto(false)}
                  className="rounded-btn border border-white/10 px-4 py-2.5 text-sm text-ink-3 transition hover:border-white/25 hover:text-off"
                >
                  Ainda não
                </button>
              </div>
            </div>
          )}
          {!destino ? (
            <p className="rounded-btn border border-white/10 px-4 py-3 text-center text-sm text-ink-3">
              Este lead não tem {CANAL_LABEL[canal]}.
            </p>
          ) : canal === "email" ? (
            // Copiar é a ação principal, e não o link: quem lê e-mail pelo
            // navegador não tem programa instalado para o link abrir, e um
            // botão que não faz nada é pior que nenhum botão.
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                onClick={copiarEmail}
                className="flex-1 rounded-btn bg-accent-cta px-5 py-3.5 text-center text-sm font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
              >
                {copiado ? "Copiado" : "Copiar assunto e mensagem"}
              </button>
              <a
                href={destino}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setAberto(true)}
                className="rounded-btn border border-white/10 px-5 py-3.5 text-center text-sm text-ink-3 transition hover:border-white/25 hover:text-off"
              >
                Abrir no programa de e-mail
              </a>
            </div>
          ) : (
            <a
              href={destino}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={ocupado}
              onClick={(e) => {
                if (ocupado) {
                  e.preventDefault();
                  return;
                }
                if (canal === "whatsapp") setAberto(true);
                else void copiarECaminhar();
              }}
              className={`block w-full rounded-btn px-5 py-3.5 text-center text-sm font-medium text-white transition-colors duration-[280ms] ${
                ocupado
                  ? "cursor-wait bg-accent-cta/40"
                  : "bg-accent-cta hover:bg-accent-deep"
              }`}
            >
              {ocupado
                ? "Aguarde a mensagem..."
                : canal === "whatsapp"
                  ? emRetorno
                    ? "Mandar o retorno no WhatsApp"
                    : "Abrir no WhatsApp"
                  : "Copiar mensagem e abrir o perfil"}
            </a>
          )}

          <p className="mt-3 text-center text-xs text-ink-3">
            {canal === "whatsapp"
              ? "Abre o seu WhatsApp com o texto pronto. Quem envia é você, e depois confirma aqui."
              : canal === "instagram"
                ? "O Instagram não permite abrir o direct de outro perfil com texto pronto. A mensagem vai para a área de transferência e o perfil abre, e é só colar."
                : "Copie e cole no seu e-mail. Quem envia é você, da sua caixa, e a resposta chega direto para você."}
          </p>
        </footer>
      </div>
    </div>
  );
}
