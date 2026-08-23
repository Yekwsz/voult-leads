"use client";

import { useEffect, useMemo, useState } from "react";
import { escolherModelo, renderizarMensagem } from "@/lib/mensagem";
import { MODELOS_PADRAO } from "@/lib/modelos-padrao";
import { MOTIVO_LABEL, detectarMotivo } from "@/lib/motivo";
import { formatarTelefone, linkWhatsapp, normalizarTelefone } from "@/lib/whatsapp";
import type { Lead } from "@/lib/tipos";

type Props = {
  lead: Lead;
  remetente: string;
  onFechar: () => void;
  onContatado: () => void;
};

export function ModalContato({ lead, remetente, onFechar, onContatado }: Props) {
  const sugerido = useMemo(() => escolherModelo(lead), [lead]);
  const [modeloId, setModeloId] = useState(sugerido.id);
  const [texto, setTexto] = useState(() => renderizarMensagem(lead, sugerido, remetente || "[seu nome]"));

  useEffect(() => {
    const modelo = MODELOS_PADRAO.find((m) => m.id === modeloId) ?? sugerido;
    setTexto(renderizarMensagem(lead, modelo, remetente || "[seu nome]"));
  }, [modeloId, lead, remetente, sugerido]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  const motivo = detectarMotivo(lead.negocio, lead.diagnostico);
  const link = linkWhatsapp(lead.negocio.telefone, texto);
  const telefoneValido = normalizarTelefone(lead.negocio.telefone) !== null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onFechar}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-graphite-2 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{lead.negocio.nome}</h2>
            <p className="mt-1 text-sm text-ink-3">
              {formatarTelefone(lead.negocio.telefone)} · {MOTIVO_LABEL[motivo]}
            </p>
          </div>
          <button
            onClick={onFechar}
            className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-ink-3 transition hover:bg-graphite-3 hover:text-off"
          >
            Fechar
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <label className="mb-2 block text-xs font-medium tracking-wide text-ink-3 uppercase">
            Modelo
          </label>
          <div className="mb-5 flex flex-wrap gap-2">
            {MODELOS_PADRAO.map((m) => (
              <button
                key={m.id}
                onClick={() => setModeloId(m.id)}
                className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                  m.id === modeloId
                    ? "border-accent bg-accent/15 text-off"
                    : "border-line text-ink-2 hover:border-white/20 hover:text-off"
                }`}
              >
                {m.titulo}
                {m.id === sugerido.id && " ★"}
              </button>
            ))}
          </div>

          <label className="mb-2 block text-xs font-medium tracking-wide text-ink-3 uppercase">
            Mensagem — revise antes de enviar
          </label>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={11}
            className="w-full resize-y rounded-xl border border-line bg-graphite px-4 py-3 text-sm leading-relaxed outline-none transition focus:border-accent"
          />
        </div>

        <footer className="border-t border-line px-6 py-4">
          {telefoneValido ? (
            <a
              href={link!}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onContatado}
              className="block w-full rounded-xl bg-accent px-5 py-3.5 text-center text-sm font-semibold text-off transition hover:bg-accent-lit"
            >
              Abrir no WhatsApp
            </a>
          ) : (
            <p className="rounded-xl border border-line bg-graphite px-4 py-3 text-center text-sm text-ink-3">
              Sem telefone válido para WhatsApp neste lead.
            </p>
          )}
          <p className="mt-3 text-center text-xs text-ink-3">
            Abre o seu WhatsApp com o texto pronto. Quem envia é você.
          </p>
        </footer>
      </div>
    </div>
  );
}
