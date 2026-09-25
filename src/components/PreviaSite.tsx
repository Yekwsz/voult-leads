"use client";

import { useMemo, useState } from "react";
import { montarPrevia, type Previa } from "@/lib/previa";
import type { Lead } from "@/lib/tipos";

/// ══════════════════════════════════════════════════════════════
///  A PRÉVIA NA TELA, NO FORMATO DE CELULAR
/// ══════════════════════════════════════════════════════════════
///
///  Abre por cima da conversa (ver `ModalConversa`). É para gravar a tela
///  e mandar em vídeo, como a da Banana Verde. Nada aqui é link: o botão
///  de WhatsApp da prévia é desenho, para uma gravação nunca abrir conversa
///  com o próprio lead.

type Props = {
  lead: Lead;
  empresa?: string;
  onFechar: () => void;
};

function paraNumero(valor: string): number | null {
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function SiteNoCelular({ p }: { p: Previa }) {
  const c = p.paleta;
  return (
    <div style={{ background: c.fundo, color: c.tinta, fontFamily: "Inter, system-ui, sans-serif" }}>
      <div
        className="sticky top-0 z-10 flex items-center justify-between px-5 py-4"
        style={{ background: c.fundo, borderBottom: `1px solid ${c.suave}` }}
      >
        <span className="truncate text-[15px] font-semibold tracking-tight">{p.nome}</span>
        <span className="rounded-full px-3 py-1 text-[12px] font-medium" style={{ background: c.acento, color: c.sobreAcento }}>
          WhatsApp
        </span>
      </div>

      <section className="px-5 pt-8 pb-6">
        {p.linha && (
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase" style={{ color: c.acento }}>
            {p.linha}
          </p>
        )}
        <h1 className="mt-3 text-[34px] leading-[1.05] font-bold tracking-tight">{p.nome}</h1>
        {p.nota && (
          <p className="mt-3 text-[14px]">
            <span style={{ color: c.acento }}>★</span> {p.nota.valor} no Google · {p.nota.avaliacoes} avaliações
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <span className="rounded-full px-5 py-3 text-[14px] font-semibold" style={{ background: c.acento, color: c.sobreAcento }}>
            {p.cta}
          </span>
          {p.endereco && (
            <span className="text-[14px] font-medium underline underline-offset-4" style={{ textDecorationColor: c.acento }}>
              Como chegar
            </span>
          )}
        </div>
        <div
          className="relative mt-8 flex h-44 items-end overflow-hidden rounded-[22px] p-5"
          style={{ background: `linear-gradient(135deg, ${c.acento}, ${c.suave})` }}
        >
          <span
            className="absolute -top-6 -right-2 text-[180px] leading-none font-black"
            style={{ color: c.sobreAcento, opacity: 0.22 }}
          >
            {p.inicial}
          </span>
          <span className="relative text-[13px] font-medium" style={{ color: c.sobreAcento }}>
            Aqui entram as fotos de vocês
          </span>
        </div>
      </section>

      <section className="px-5 pb-8">
        <p className="text-[11px] font-semibold tracking-[0.12em] uppercase opacity-60">No site</p>
        <div className="mt-3 space-y-3">
          {p.secoes.map((s) => (
            <div key={s.titulo} className="rounded-[16px] px-4 py-4" style={{ background: c.suave }}>
              <p className="text-[15px] font-semibold">{s.titulo}</p>
              <p className="mt-1 text-[13px] leading-relaxed opacity-75">{s.texto}</p>
            </div>
          ))}
        </div>
      </section>

      {p.nota && (
        <section className="px-5 pb-8">
          <div className="rounded-[18px] px-5 py-6 text-center" style={{ border: `1px solid ${c.suave}` }}>
            <p className="text-[44px] leading-none font-bold">{p.nota.valor}</p>
            <p className="mt-2 text-[18px]" style={{ color: c.acento }}>
              ★★★★★
            </p>
            <p className="mt-2 text-[13px] opacity-75">{p.nota.avaliacoes} avaliações no Google, mostradas aqui</p>
          </div>
        </section>
      )}

      {(p.endereco || p.cidadeUf) && (
        <section className="px-5 pb-8">
          <p className="text-[11px] font-semibold tracking-[0.12em] uppercase opacity-60">Onde estamos</p>
          <div
            className="mt-3 h-28 rounded-[16px]"
            style={{
              background: c.suave,
              backgroundImage: `linear-gradient(${c.fundo} 1px, transparent 1px), linear-gradient(90deg, ${c.fundo} 1px, transparent 1px)`,
              backgroundSize: "22px 22px",
            }}
          />
          {p.endereco && <p className="mt-3 text-[14px] font-medium">{p.endereco}</p>}
          {p.cidadeUf && <p className="text-[13px] opacity-70">{p.cidadeUf}</p>}
        </section>
      )}

      <footer className="px-5 pt-6 pb-10" style={{ background: c.tinta, color: c.fundo }}>
        <p className="text-[16px] font-semibold">{p.nome}</p>
        {p.telefone && <p className="mt-1 text-[13px] opacity-80">{p.telefone}</p>}
        <p className="mt-6 text-[11px] opacity-60">{p.rodape}</p>
      </footer>
    </div>
  );
}

export function PreviaSite({ lead, empresa, onFechar }: Props) {
  const [nota, setNota] = useState("");
  const [avaliacoes, setAvaliacoes] = useState("");

  const previa = useMemo(
    () =>
      montarPrevia(lead.negocio, {
        nota: paraNumero(nota),
        avaliacoes: paraNumero(avaliacoes),
        empresa,
      }),
    [lead, nota, avaliacoes, empresa],
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col items-center gap-4 overflow-y-auto bg-black/85 p-4 backdrop-blur-sm sm:flex-row sm:justify-center sm:gap-8 sm:p-8"
      onClick={onFechar}
    >
      <div className="w-full max-w-xs shrink-0 text-sm text-ink-2" onClick={(e) => e.stopPropagation()}>
        <p className="text-label text-accent uppercase">Prévia do site</p>
        <p className="mt-2 text-off">{previa.nome}</p>
        <p className="mt-3 text-xs text-ink-3">
          Grave a tela rolando a prévia devagar, uns 20 segundos, e mande o vídeo no passo &quot;Mandar a
          prévia&quot;. Só entra o que o app sabe do negócio.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <label className="text-xs text-ink-3">
            Nota no Google
            <input
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              inputMode="decimal"
              placeholder="Ex.: 4,9"
              className="campo mt-1 w-full"
            />
          </label>
          <label className="text-xs text-ink-3">
            Avaliações
            <input
              value={avaliacoes}
              onChange={(e) => setAvaliacoes(e.target.value)}
              inputMode="numeric"
              placeholder="Ex.: 97"
              className="campo mt-1 w-full"
            />
          </label>
        </div>
        <p className="mt-1 text-xs text-ink-3">Só se tu viu no Google. Sem isso, a prévia não mostra nota.</p>
        <button
          onClick={onFechar}
          className="mt-4 rounded-btn border border-white/15 px-3 py-1.5 text-xs text-off transition hover:border-white/30"
        >
          Fechar a prévia
        </button>
      </div>

      <div
        className="h-[780px] max-h-[88vh] w-[390px] max-w-full shrink-0 overflow-y-auto rounded-[36px] border-[10px] border-black shadow-2xl ring-1 ring-white/25 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <SiteNoCelular p={previa} />
      </div>
    </div>
  );
}
