"use client";

import { useEffect, useMemo, useState } from "react";
import { roteiroDaConversa, type PassoConversa } from "@/lib/conversa";
import { linkEmail } from "@/lib/email";
import { linkPerfil } from "@/lib/instagram";
import { nomeCurto } from "@/lib/nome-curto";
import { CANAL_LABEL, STATUS_LABEL } from "@/lib/tipos";
import type { CanalId, Lead, StatusCanal } from "@/lib/tipos";
import { formatarTelefone, linkWhatsapp } from "@/lib/whatsapp";
import { PreviaSite } from "./PreviaSite";
import { PropostaDoc } from "./PropostaDoc";

/// ══════════════════════════════════════════════════════════════
///  O MODAL DE QUEM JÁ RESPONDEU
/// ══════════════════════════════════════════════════════════════
///
///  Abre no lugar do modal de primeiro contato quando o canal está em
///  "Respondeu" ou "Em negociação" (ver `emConversa`). Mostra a conversa
///  até o fechamento, passo a passo, com o texto pronto para copiar ou
///  abrir no canal. Nada é enviado sozinho: o botão abre o WhatsApp com o
///  texto, e quem manda é ele.

type Props = {
  lead: Lead;
  canal: CanalId;
  /// Quem assina a proposta.
  remetente: string;
  empresa?: string;
  onFechar: () => void;
  onMarcarStatus: (canal: CanalId, status: StatusCanal) => void;
};

/// Preço do site institucional na tabela da VOULT (22/08/2026). Para quem
/// usa o app com outra empresa, o campo começa vazio.
const PRECO_VOULT = 4500;

/// "4.500" e "4500,00" viram 4500. Vazio ou zero vira nulo.
function paraNumero(valor: string): number | null {
  const n = Number(valor.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

const PROXIMOS: { status: StatusCanal; rotulo: string }[] = [
  { status: "em_negociacao", rotulo: "Em negociação" },
  { status: "fechou", rotulo: "Fechou" },
  { status: "perdeu", rotulo: "Perdeu" },
];

export function ModalConversa({ lead, canal, remetente, empresa, onFechar, onMarcarStatus }: Props) {
  const ehVoult = (empresa ?? "").trim().toUpperCase() === "VOULT";
  const [preco, setPreco] = useState(ehVoult ? String(PRECO_VOULT) : "");
  const [ticket, setTicket] = useState("");
  const [vezes, setVezes] = useState("");
  const [ideia, setIdeia] = useState("");
  const [copiado, setCopiado] = useState<string | null>(null);
  const [mostrarPrevia, setMostrarPrevia] = useState(false);
  const [mostrarProposta, setMostrarProposta] = useState(false);

  const passos = useMemo(
    () =>
      roteiroDaConversa({
        nomeNegocio: lead.negocio.nome,
        cidade: lead.negocio.cidade,
        categoria: lead.negocio.categoria,
        preco: paraNumero(preco),
        ticket: paraNumero(ticket),
        vezesPorAno: paraNumero(vezes),
        ideia,
      }),
    [lead, preco, ticket, vezes, ideia],
  );

  // Com a prévia ou a proposta aberta, o Esc fecha só ela.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (mostrarProposta) setMostrarProposta(false);
      else if (mostrarPrevia) setMostrarPrevia(false);
      else onFechar();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar, mostrarPrevia, mostrarProposta]);

  const estado = lead.canais[canal];
  const whats = lead.canais.whatsapp;
  const insta = lead.canais.instagram;
  const mail = lead.canais.email;

  const contatoNaTela =
    canal === "whatsapp" && whats
      ? formatarTelefone(whats.numero)
      : canal === "instagram" && insta
        ? `@${insta.username}`
        : canal === "email" && mail
          ? mail.endereco
          : "sem contato";

  /// No Instagram não existe link que abra a conversa com texto: o texto
  /// vai para a área de transferência e o perfil abre.
  function destino(texto: string): string | null {
    if (canal === "whatsapp" && whats) return linkWhatsapp(whats.numero, texto);
    if (canal === "email" && mail) {
      return linkEmail(mail.endereco, `Sobre o site da ${nomeCurto(lead.negocio.nome)}`, texto);
    }
    if (canal === "instagram" && insta) return linkPerfil(insta.username);
    return null;
  }

  async function copiar(passo: PassoConversa) {
    try {
      await navigator.clipboard.writeText(passo.texto);
      setCopiado(passo.id);
      setTimeout(() => setCopiado((atual) => (atual === passo.id ? null : atual)), 2500);
    } catch {
      setCopiado(null);
    }
  }

  function passoNaTela(passo: PassoConversa, numero?: number) {
    const link = destino(passo.texto);
    return (
      <li key={passo.id} className="rounded-btn border border-white/10 px-4 py-4">
        <p className="text-sm font-medium text-off">
          {numero ? `${numero}. ` : ""}
          {passo.titulo}
        </p>
        <p className="mt-1 text-xs text-ink-3">{passo.quando}</p>
        <p className="mt-3 whitespace-pre-line rounded-btn bg-graphite-3/60 px-3 py-2.5 text-sm leading-relaxed text-ink-2">
          {passo.texto}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => void copiar(passo)}
            className="rounded-btn border border-white/15 px-3 py-1.5 text-xs text-off transition hover:border-white/30"
          >
            {copiado === passo.id ? "Copiado" : "Copiar"}
          </button>
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                if (canal === "instagram") void copiar(passo);
              }}
              className="rounded-btn bg-accent-cta px-3 py-1.5 text-xs font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
            >
              {canal === "whatsapp"
                ? "Abrir no WhatsApp"
                : canal === "email"
                  ? "Abrir no e-mail"
                  : "Copiar e abrir o perfil"}
            </a>
          )}
        </div>
      </li>
    );
  }

  const conversa = passos.filter((p) => p.grupo === "conversa");
  const objecoes = passos.filter((p) => p.grupo === "objecao");

  return (
    <>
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
              {estado ? ` · ${STATUS_LABEL[estado.status]}` : ""}
            </p>
            <h2 className="mt-2 truncate text-lg font-medium">{lead.negocio.nome}</h2>
            <p className="mt-1 text-sm text-ink-3">{contatoNaTela}</p>
          </div>
          <button
            onClick={onFechar}
            className="shrink-0 rounded-btn px-3 py-1.5 text-sm text-ink-3 transition hover:bg-graphite-3 hover:text-off"
          >
            Fechar
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <p className="mb-5 text-sm text-ink-2">
            Esta pessoa respondeu. Abaixo está a conversa até o fechamento, na
            ordem que costuma funcionar: entender, mostrar a prévia e só depois
            falar de preço. Use o passo da vez, ajuste se precisar e mande.
          </p>

          <div className="mb-6 flex flex-wrap gap-2">
            <button
              onClick={() => setMostrarPrevia(true)}
              className="rounded-btn bg-accent-cta px-4 py-2 text-sm font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
            >
              Ver a prévia do site
            </button>
            <button
              onClick={() => setMostrarProposta(true)}
              className="rounded-btn border border-white/15 px-4 py-2 text-sm text-off transition hover:border-white/30"
            >
              Montar a proposta
            </button>
          </div>

          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            <label className="text-xs text-ink-3">
              Preço cheio do site (R$)
              <input
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                inputMode="numeric"
                placeholder="Ex.: 4500"
                className="campo mt-1 w-full"
              />
            </label>
            <label className="text-xs text-ink-3">
              Quanto cada cliente gasta por vez (R$)
              <input
                value={ticket}
                onChange={(e) => setTicket(e.target.value)}
                inputMode="numeric"
                placeholder="Ex.: 250"
                className="campo mt-1 w-full"
              />
            </label>
            <label className="text-xs text-ink-3">
              Quantas vezes volta por ano
              <input
                value={vezes}
                onChange={(e) => setVezes(e.target.value)}
                inputMode="numeric"
                placeholder="Ex.: 4"
                className="campo mt-1 w-full"
              />
            </label>
          </div>
          <p className="-mt-4 mb-6 text-xs text-ink-3">
            Os dois últimos são respostas do próprio dono. Com eles, o passo do
            preço mostra quantos clientes novos pagam o site.
          </p>

          <label className="mb-6 block text-xs text-ink-3">
            Ideia nova para o retorno depois da prévia (opcional)
            <input
              value={ideia}
              onChange={(e) => setIdeia(e.target.value.slice(0, 200))}
              placeholder="Ex.: responder ali as dúvidas que os clientes mais levam para a loja"
              className="campo mt-1 w-full"
            />
          </label>

          <p className="text-label mb-3 text-ink-3 uppercase">A conversa</p>
          <ol className="mb-6 space-y-3">
            {conversa.map((p, i) => passoNaTela(p, i + 1))}
          </ol>

          <details className="mb-2 rounded-btn border border-white/10 px-4 py-3">
            <summary className="cursor-pointer text-sm text-ink-2">
              Se aparecer uma objeção
            </summary>
            <ul className="mt-3 space-y-3">
              {objecoes.map((p) => passoNaTela(p))}
            </ul>
          </details>
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-white/10 px-6 py-4">
          <span className="mr-1 text-xs text-ink-3">Mudou a situação?</span>
          {PROXIMOS.filter((p) => p.status !== estado?.status).map((p) => (
            <button
              key={p.status}
              onClick={() => onMarcarStatus(canal, p.status)}
              className="rounded-btn border border-white/15 px-3 py-1.5 text-xs text-off transition hover:border-white/30"
            >
              {p.rotulo}
            </button>
          ))}
        </footer>
      </div>
    </div>
    {/* Fora do fundo do modal: um clique na prévia não pode fechar a conversa. */}
    {mostrarPrevia && (
      <PreviaSite lead={lead} empresa={empresa} onFechar={() => setMostrarPrevia(false)} />
    )}
    {mostrarProposta && (
      <PropostaDoc lead={lead} remetente={remetente} empresa={empresa} onFechar={() => setMostrarProposta(false)} />
    )}
    </>
  );
}
