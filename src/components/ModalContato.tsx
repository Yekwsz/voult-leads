"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { linkEmail } from "@/lib/email";
import { linkPerfil } from "@/lib/instagram";
import {
  escolherModelo,
  modelosDoCanal,
  renderizarAssunto,
  renderizarMensagem,
} from "@/lib/mensagem";
import { MOTIVO_LABEL, detectarMotivo } from "@/lib/motivo";
import { CANAL_LABEL } from "@/lib/tipos";
import type { CanalId, Lead } from "@/lib/tipos";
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
};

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
}: Props) {
  const disponiveis = useMemo(() => modelosDoCanal(canal), [canal]);
  const sugerido = useMemo(() => escolherModelo(lead, canal), [lead, canal]);
  const [modeloId, setModeloId] = useState(sugerido.id);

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

  const [texto, setTexto] = useState(() =>
    renderizarMensagem(lead, sugerido, contexto),
  );
  const [assunto, setAssunto] = useState(() =>
    renderizarAssunto(lead, sugerido, contexto),
  );
  const [copiado, setCopiado] = useState(false);

  /// ══════════════════════════════════════════════════════════════
  ///  A MENSAGEM ESCRITA PARA ESTE LUGAR
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  Pedido de 14/09/2026: cada lugar com uma mensagem diferente, e não o
  ///  modelo com o nome trocado. O modelo aparece na hora e a IA escreve
  ///  por cima quando responde. Se ela falhar, o modelo fica, e a tela diz
  ///  por quê.
  ///
  ///  A IA nunca apaga o que ele digitou. Se ele mexeu no texto enquanto
  ///  ela escrevia, a resposta dela é descartada. É o mesmo cuidado que
  ///  resolveu o texto revisado à mão que sumia quando o lead mudava.
  type EstadoIa = "escrevendo" | "pronta" | "falhou" | "indisponivel";
  const [estadoIa, setEstadoIa] = useState<EstadoIa>(
    lead.id ? "escrevendo" : "indisponivel",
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

  useEffect(() => {
    if (!lead.id) return;
    let cancelado = false;
    const controle = new AbortController();

    fetch("/api/mensagem", {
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
    })
      .then(async (resposta) => {
        const dados = (await resposta.json().catch(() => ({}))) as {
          texto?: string;
          erro?: string;
          porQue?: Analise["porQue"];
          dossie?: { prioridade: string; alertas: string[] };
          revisao?: Analise["revisao"];
        };
        if (cancelado) return;
        if (resposta.ok && dados.texto) {
          if (!editadoRef.current) setTexto(dados.texto);
          if (dados.porQue && dados.dossie) {
            setAnalise({
              porQue: dados.porQue,
              prioridade: dados.dossie.prioridade,
              alertas: dados.dossie.alertas ?? [],
              revisao: dados.revisao ?? null,
            });
          }
          setEstadoIa("pronta");
          setAvisoIa(null);
        } else {
          setEstadoIa("falhou");
          setAvisoIa(dados.erro ?? "A IA não respondeu. A mensagem usa o modelo.");
        }
      })
      .catch(() => {
        if (cancelado) return;
        setEstadoIa("falhou");
        setAvisoIa("A IA não respondeu. A mensagem usa o modelo.");
      });

    return () => {
      cancelado = true;
      controle.abort();
    };
  }, [lead.id, lead.negocio.placeId, canal, remetente, empresa, versao]);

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
  ///  Isto era um `useEffect` chamando `setTexto` e `setAssunto` no corpo.
  ///  Dois problemas.
  ///
  ///  O primeiro é que ele rodava também na montagem, jogando fora o
  ///  texto que os `useState` tinham acabado de calcular e forçando um
  ///  segundo render de graça toda vez que o modal abre.
  ///
  ///  O segundo é o motivo real de mexer aqui: `lead` e `contexto`
  ///  estavam nas dependências. Qualquer coisa que mudasse esses dois com
  ///  o modal aberto reescrevia o textarea por cima do que ele tinha
  ///  acabado de digitar, e uma mensagem revisada à mão sumia sem aviso.
  ///
  ///  Comparar o modelo anterior durante o render é a receita da
  ///  documentação do React para isso: reescreve quando, e somente
  ///  quando, ele escolhe outro modelo.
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

  /// No plano gratuito do Zoho não existe IMAP, então pode não haver
  /// programa de e-mail instalado para o link abrir. Copiar assunto e texto
  /// juntos funciona em qualquer lugar, inclusive no webmail.
  async function copiarEmail() {
    try {
      await navigator.clipboard.writeText(`${assunto}\n\n${texto}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
      onContatado(canal);
    } catch {
      setCopiado(false);
    }
  }

  async function copiarECaminhar() {
    // No Instagram a mensagem não cabe no link: nenhuma URL pública abre a
    // caixa de mensagem de um perfil arbitrário com texto preenchido. Então
    // o texto vai para a área de transferência e o perfil abre — o usuário
    // cola no direct. É o máximo que a plataforma permite oficialmente.
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      // Sem permissão de área de transferência o perfil abre mesmo assim.
    }
    onContatado(canal);
  }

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
          {/* ═══════════════════════════════════════════════════════
              QUAL MODELO, E POR QUE ESTE
              ═══════════════════════════════════════════════════════

              O modelo certo já vinha escolhido pelo problema medido no
              lead, mas em silêncio: a tela mostrava cinco botões, um
              deles aceso, sem dizer o motivo. Quem abre o modal precisa
              ver que a mensagem já está apontada para a dor daquele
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
              Revise a mensagem antes de enviar
            </p>
            {lead.id && (
              <button
                onClick={escreverOutraVersao}
                disabled={estadoIa === "escrevendo"}
                className="-my-1 py-1 text-xs text-accent-lit underline underline-offset-2 transition hover:text-accent disabled:cursor-wait disabled:text-ink-3 disabled:no-underline"
              >
                {estadoIa === "escrevendo" ? "Escrevendo..." : "Escrever outra versão"}
              </button>
            )}
          </div>
          <p
            className={`mb-2 text-xs ${estadoIa === "pronta" ? "text-ok" : "text-ink-3"}`}
            aria-live="polite"
          >
            {estadoIa === "escrevendo"
              ? `Escrevendo uma mensagem só para ${lead.negocio.nome}...`
              : estadoIa === "pronta"
                ? "Mensagem escrita para este lugar, com o que foi conferido sobre ele."
                : avisoIa}
          </p>
          <textarea
            value={texto}
            onChange={(e) => {
              editadoRef.current = true;
              setTexto(e.target.value);
            }}
            rows={11}
            className="campo w-full resize-y leading-relaxed"
          />

          {lead.id && (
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
                Por que esta mensagem foi escrita · prioridade{" "}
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
                {analise.revisao && (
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
                onClick={() => onContatado(canal)}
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
              aria-disabled={estadoIa === "escrevendo"}
              onClick={(e) => {
                if (estadoIa === "escrevendo") {
                  e.preventDefault();
                  return;
                }
                if (canal === "whatsapp") onContatado(canal);
                else void copiarECaminhar();
              }}
              className={`block w-full rounded-btn px-5 py-3.5 text-center text-sm font-medium text-white transition-colors duration-[280ms] ${
                estadoIa === "escrevendo"
                  ? "cursor-wait bg-accent-cta/40"
                  : "bg-accent-cta hover:bg-accent-deep"
              }`}
            >
              {estadoIa === "escrevendo"
                ? "Aguarde a mensagem..."
                : canal === "whatsapp"
                  ? "Abrir no WhatsApp"
                  : "Copiar mensagem e abrir o perfil"}
            </a>
          )}

          <p className="mt-3 text-center text-xs text-ink-3">
            {canal === "whatsapp"
              ? "Abre o seu WhatsApp com o texto pronto. Quem envia é você."
              : canal === "instagram"
                ? "O Instagram não permite abrir o direct de outro perfil com texto pronto. A mensagem vai para a área de transferência e o perfil abre, e é só colar."
                : "Copie e cole no seu e-mail. Quem envia é você, da sua caixa, e a resposta chega direto para você."}
          </p>
        </footer>
      </div>
    </div>
  );
}
