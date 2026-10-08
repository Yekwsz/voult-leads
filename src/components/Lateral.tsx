"use client";

import { motion } from "framer-motion";
import { LogOut, Plus, type LucideIcon } from "lucide-react";
import { MarcaViva } from "./MarcaViva";

export type ItemNav = {
  id: string;
  rotulo: string;
  Icone: LucideIcon;
  grupo: "prospectar" | "acompanhar" | "conta";
  /// Número de trabalho pendente (leads na lista, retornos esperando).
  /// Só aparece quando é maior que zero: badge com zero é ruído.
  badge?: number | null;
};

const GRUPOS: { id: ItemNav["grupo"]; rotulo: string }[] = [
  { id: "prospectar", rotulo: "Prospectar" },
  { id: "acompanhar", rotulo: "Acompanhar" },
  { id: "conta", rotulo: "Conta" },
];

type Props = {
  itens: ItemNav[];
  ativo: string;
  onIr: (id: string) => void;
  onGerar: () => void;
  onSair: () => void;
  nome: string;
  email: string;
  reduzirMovimento: boolean;
};

/// ══════════════════════════════════════════════════════════════
///  NAVEGAÇÃO DE APP, NÃO DE SITE
/// ══════════════════════════════════════════════════════════════
///
///  Antes era uma fileira de links no topo, igual a menu de site. Agora é
///  a estrutura da referência 3 que ele mandou: barra lateral fixa, ícone e
///  nome, o item ativo numa pílula laranja acesa que desliza entre eles, e
///  o número de trabalho pendente ao lado. No celular a barra vira um topo
///  com a marca e uma fileira de pílulas que rola para o lado.
export function Lateral({ itens, ativo, onIr, onGerar, onSair, nome, email, reduzirMovimento }: Props) {
  const iniciais = (nome || email || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

  const pilula = (id: string, chave: string) =>
    ativo === id &&
    (reduzirMovimento ? (
      <span className="nav-pilula absolute inset-0 rounded-full" />
    ) : (
      <motion.span layoutId={chave} className="nav-pilula absolute inset-0 rounded-full" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
    ));

  return (
    <>
      {/* ── Desktop: barra lateral fixa ── */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] p-3 lg:block">
        <div className="lateral flex h-full flex-col rounded-[24px] px-4 py-5">
          <div className="flex items-center gap-3 px-2">
            <MarcaViva className="h-7" />
            <span className="leading-none">
              <span className="wordmark block text-[0.8125rem]">Voult</span>
              <span className="mt-1 block text-[0.6875rem] tracking-[0.2em] text-accent-lit uppercase">Leads</span>
            </span>
          </div>

          <button onClick={onGerar} className="botao-acao group mt-7 flex items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-medium">
            <Plus className="h-4 w-4 transition-transform duration-300 group-hover:rotate-90" strokeWidth={2.2} />
            Gerar lista
          </button>

          <nav className="mt-6 flex-1 space-y-6 overflow-y-auto pr-1">
            {GRUPOS.map((g) => {
              const doGrupo = itens.filter((i) => i.grupo === g.id);
              if (!doGrupo.length) return null;
              return (
                <div key={g.id}>
                  <span className="px-3 text-[0.6875rem] tracking-[0.16em] text-ink-3 uppercase">{g.rotulo}</span>
                  <ul className="mt-2 space-y-1">
                    {doGrupo.map(({ id, rotulo, Icone, badge }) => (
                      <li key={id}>
                        <button
                          onClick={() => onIr(id)}
                          aria-current={ativo === id ? "page" : undefined}
                          className={`group relative flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-left text-[0.9375rem] transition-colors duration-200 ${ativo === id ? "text-[#160a04]" : "text-ink-2 hover:bg-white/[0.04] hover:text-off"}`}
                        >
                          {pilula(id, "nav-ativa")}
                          <Icone className="relative h-[18px] w-[18px] shrink-0" strokeWidth={ativo === id ? 2.1 : 1.7} />
                          <span className="relative flex-1 truncate font-medium">{rotulo}</span>
                          {badge ? (
                            <span className={`tabular relative min-w-6 rounded-full px-1.5 py-0.5 text-center text-[0.6875rem] font-semibold ${ativo === id ? "bg-black/15 text-[#160a04]" : "bg-accent-lit/15 text-accent-lit"}`}>
                              {badge}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </nav>

          <div className="mt-4 flex items-center gap-3 rounded-[18px] border border-white/[0.07] bg-white/[0.03] px-3 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent-lit to-accent text-xs font-semibold text-[#160a04]">{iniciais}</span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-medium">{nome || "Sua conta"}</span>
              <span className="block truncate text-xs text-ink-3">{email}</span>
            </span>
            <button onClick={onSair} aria-label="Sair" title="Sair" className="grid h-8 w-8 place-items-center rounded-full text-ink-3 transition hover:bg-white/[0.06] hover:text-off">
              <LogOut className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Celular e tablet: topo com a marca e as abas em pílula ── */}
      <header className="topo-movel sticky top-0 z-40 lg:hidden">
        <div className="flex items-center gap-3 px-4 pt-3 pb-2">
          <MarcaViva className="h-6" />
          <span className="wordmark text-[0.75rem]">Voult</span>
          <span className="text-[0.625rem] tracking-[0.2em] text-accent-lit uppercase">Leads</span>
          <button onClick={onGerar} className="botao-acao ml-auto flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium">
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            Gerar
          </button>
          <button onClick={onSair} aria-label="Sair" className="grid h-8 w-8 place-items-center rounded-full text-ink-3">
            <LogOut className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
        <nav className="flex gap-1.5 overflow-x-auto px-4 pb-3 [scrollbar-width:none]">
          {itens.map(({ id, rotulo, Icone, badge }) => (
            <button
              key={id}
              onClick={() => onIr(id)}
              aria-current={ativo === id ? "page" : undefined}
              className={`relative flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap ${ativo === id ? "text-[#160a04]" : "bg-white/[0.05] text-ink-2"}`}
            >
              {pilula(id, "nav-ativa-movel")}
              <Icone className="relative h-3.5 w-3.5" strokeWidth={2} />
              <span className="relative">{rotulo}</span>
              {badge ? <span className="tabular relative text-[0.6875rem] opacity-70">{badge}</span> : null}
            </button>
          ))}
        </nav>
      </header>
    </>
  );
}
