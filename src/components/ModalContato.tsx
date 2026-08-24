"use client";

import { useEffect, useMemo, useState } from "react";
import { linkPerfil } from "@/lib/instagram";
import {
  escolherModelo,
  modelosDoCanal,
  renderizarMensagem,
} from "@/lib/mensagem";
import { MOTIVO_LABEL, detectarMotivo } from "@/lib/motivo";
import { CANAL_LABEL } from "@/lib/tipos";
import type { CanalId, Lead } from "@/lib/tipos";
import { formatarTelefone, linkWhatsapp } from "@/lib/whatsapp";

type Props = {
  lead: Lead;
  canal: CanalId;
  remetente: string;
  nomeResponsavel?: string;
  onFechar: () => void;
  onContatado: (canal: CanalId) => void;
};

export function ModalContato({
  lead,
  canal,
  remetente,
  nomeResponsavel,
  onFechar,
  onContatado,
}: Props) {
  const disponiveis = useMemo(() => modelosDoCanal(canal), [canal]);
  const sugerido = useMemo(() => escolherModelo(lead, canal), [lead, canal]);
  const [modeloId, setModeloId] = useState(sugerido.id);

  const contexto = useMemo(
    () => ({ remetente: remetente || "[seu nome]", nomeResponsavel }),
    [remetente, nomeResponsavel],
  );

  const [texto, setTexto] = useState(() =>
    renderizarMensagem(lead, sugerido, contexto),
  );

  useEffect(() => {
    const modelo = disponiveis.find((m) => m.id === modeloId) ?? sugerido;
    setTexto(renderizarMensagem(lead, modelo, contexto));
  }, [modeloId, lead, contexto, sugerido, disponiveis]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  const motivo = detectarMotivo(lead.negocio, lead.diagnostico);
  const whats = lead.canais.whatsapp;
  const insta = lead.canais.instagram;

  const destino =
    canal === "whatsapp"
      ? whats
        ? linkWhatsapp(whats.numero, texto)
        : null
      : insta
        ? linkPerfil(insta.username)
        : null;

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
              {canal === "whatsapp" && whats
                ? formatarTelefone(whats.numero)
                : insta
                  ? `@${insta.username}`
                  : "sem contato"}{" "}
              · {MOTIVO_LABEL[motivo]}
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
          <p className="text-label mb-2 text-ink-3 uppercase">Modelo</p>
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
              </button>
            ))}
          </div>

          <p className="text-label mb-2 text-ink-3 uppercase">
            Revise a mensagem antes de enviar
          </p>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={11}
            className="campo w-full resize-y leading-relaxed"
          />
        </div>

        <footer className="border-t border-white/10 px-6 py-4">
          {destino ? (
            <a
              href={destino}
              target="_blank"
              rel="noopener noreferrer"
              onClick={
                canal === "whatsapp"
                  ? () => onContatado(canal)
                  : copiarECaminhar
              }
              className="block w-full rounded-btn bg-accent-cta px-5 py-3.5 text-center text-sm font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
            >
              {canal === "whatsapp"
                ? "Abrir no WhatsApp"
                : "Copiar mensagem e abrir o perfil"}
            </a>
          ) : (
            <p className="rounded-btn border border-white/10 px-4 py-3 text-center text-sm text-ink-3">
              Este lead não tem {CANAL_LABEL[canal]}.
            </p>
          )}

          <p className="mt-3 text-center text-xs text-ink-3">
            {canal === "whatsapp"
              ? "Abre o seu WhatsApp com o texto pronto. Quem envia é você."
              : "O Instagram não permite abrir o direct de outro perfil com texto pronto. A mensagem vai para a área de transferência e o perfil abre, e é só colar."}
          </p>
        </footer>
      </div>
    </div>
  );
}
