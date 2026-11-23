"use client";

import { useState } from "react";
import { linkWhatsPremium } from "@/lib/premium";
import {
  ROTEIRO_REUNIAO,
  mensagemPedirReuniao,
  quandoLegivel,
  type Reuniao,
} from "@/lib/perto";

/// Bloco do card para quem está Perto de mim: telefone direto do dono,
/// data e hora da reunião presencial, o roteiro e a mensagem pronta.
export function ReuniaoPresencial({
  nome,
  whatsapp,
  reuniao,
  onMudar,
}: {
  nome: string;
  whatsapp: string | null;
  reuniao: Reuniao | undefined;
  onMudar: (m: Partial<Omit<Reuniao, "em">>) => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const telefoneDono = reuniao?.telefoneDono ?? "";
  const quando = reuniao?.quando ?? "";
  const texto = mensagemPedirReuniao(nome, quando);
  const destino = telefoneDono || whatsapp;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {}
  }

  return (
    <section
      aria-label={`Reunião presencial com ${nome}`}
      className="flex flex-col gap-3 rounded-card border border-accent/40 bg-accent/[0.05] p-4 text-sm"
    >
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium text-accent-lit">Perto de mim: reunião presencial</span>
        {quando && <span className="tabular text-off">Marcada: {quandoLegivel(quando)}</span>}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-ink-3">
          Telefone direto do dono
          <input
            type="tel"
            value={telefoneDono}
            onChange={(e) => onMudar({ telefoneDono: e.target.value })}
            placeholder="(51) 9xxxx-xxxx"
            className="min-h-[40px] rounded-btn border border-white/15 bg-transparent px-3 text-ink-2 placeholder:text-ink-3"
          />
        </label>
        <label className="flex flex-col gap-1 text-ink-3">
          Data e hora da reunião
          <input
            type="datetime-local"
            value={quando}
            onChange={(e) => onMudar({ quando: e.target.value })}
            className="min-h-[40px] rounded-btn border border-white/15 bg-transparent px-3 text-ink-2 [color-scheme:dark]"
          />
        </label>
      </div>
      <details>
        <summary className="cursor-pointer text-ink-2">Roteiro para pedir a reunião</summary>
        <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-ink-3">
          {ROTEIRO_REUNIAO.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      </details>
      <p className="whitespace-pre-line rounded-r-card border-l-2 border-accent bg-white/[0.04] py-3 pl-4 pr-3 leading-relaxed text-off">
        {texto}
      </p>
      <p className="text-ink-3">Mande só com a demonstração do site já pronta.</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void copiar()}
          className="rounded-btn border border-white/15 px-3 py-2 transition hover:border-white/30"
        >
          {copiado ? "Copiado" : "Copiar mensagem"}
        </button>
        {destino ? (
          <a
            href={linkWhatsPremium(destino, texto)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-btn bg-accent px-3 py-2 font-medium text-white transition hover:opacity-90"
          >
            Abrir no WhatsApp{telefoneDono ? " do dono" : ""}
          </a>
        ) : (
          <span className="self-center text-ink-3">Anote o telefone do dono para abrir o WhatsApp.</span>
        )}
      </div>
    </section>
  );
}
