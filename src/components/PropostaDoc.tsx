"use client";

import { useMemo, useState } from "react";
import { PRECO_REGULADO, TIPOS, montarProposta, precoDaTabela, reais, type TipoSite } from "@/lib/proposta";
import type { Lead } from "@/lib/tipos";

/// ══════════════════════════════════════════════════════════════
///  A PROPOSTA NA TELA, PRONTA PARA SALVAR EM PDF
/// ══════════════════════════════════════════════════════════════
///
///  Abre por cima da conversa (ver `ModalConversa`). "Imprimir ou salvar em
///  PDF" imprime só a folha da proposta (ver `imprimirFolha`). O resumo vai
///  para o WhatsApp copiado; nada é enviado daqui.

type Props = {
  lead: Lead;
  remetente: string;
  empresa?: string;
  onFechar: () => void;
};

function paraNumero(valor: string): number | null {
  const n = Number(valor.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * A impressão sai de um iframe só com a folha e os estilos da página. Imprimir
 * a tela inteira escondendo o resto cortava a folha (ela mora num painel fixo
 * com rolagem) e ainda deixava páginas em branco do app que fica atrás. O
 * título do iframe vira o nome sugerido do PDF.
 */
function imprimirFolha(titulo: string) {
  const folha = document.getElementById("proposta-voult");
  if (!folha) return;
  const iframe = document.createElement("iframe");
  Object.assign(iframe.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  const janela = iframe.contentWindow;
  if (!doc || !janela) {
    iframe.remove();
    return;
  }
  const estilos = [...document.querySelectorAll('link[rel="stylesheet"], style')].map((n) => n.outerHTML).join("");
  const seguro = titulo.replace(/[<>&"]/g, "");
  doc.open();
  doc.write(
    // A classe do <html> carrega a fonte do app (next/font).
    `<!doctype html><html lang="pt-BR" class="${document.documentElement.className}"><head><meta charset="utf-8"><title>${seguro}</title>${estilos}` +
      `<style>@page { margin: 14mm; } html, body { background: #fff; margin: 0; } ` +
      `#proposta-voult { box-shadow: none !important; max-width: none !important; border-radius: 0 !important; padding: 0 !important; }</style>` +
      `</head><body>${folha.outerHTML}</body></html>`,
  );
  doc.close();
  let feito = false;
  const imprimir = () => {
    if (feito) return;
    feito = true;
    janela.focus();
    janela.print();
    setTimeout(() => iframe.remove(), 1000);
  };
  iframe.onload = imprimir;
  // Se o onload já tiver passado (estilos em cache), imprime do mesmo jeito.
  setTimeout(imprimir, 600);
}

export function PropostaDoc({ lead, remetente, empresa, onFechar }: Props) {
  const [tipo, setTipo] = useState<TipoSite>("institucional");
  const [preco, setPreco] = useState("");
  const [manutencao, setManutencao] = useState(true);
  const [copiado, setCopiado] = useState(false);

  const tabela = precoDaTabela(tipo, lead.negocio.categoria);
  const p = useMemo(
    () =>
      montarProposta({
        nomeNegocio: lead.negocio.nome,
        categoria: lead.negocio.categoria,
        tipo,
        preco: paraNumero(preco),
        manutencao,
        remetente,
        empresa: empresa || "",
      }),
    [lead, tipo, preco, manutencao, remetente, empresa],
  );

  async function copiarResumo() {
    try {
      await navigator.clipboard.writeText(p.resumoWhatsapp);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  const bloco = (titulo: string, itens: string[]) => (
    <section className="mt-6">
      <h3 className="text-[13px] font-semibold tracking-[0.1em] text-neutral-500 uppercase">{titulo}</h3>
      <ul className="mt-2 space-y-1.5 text-[14px] leading-relaxed">
        {itens.map((i) => (
          <li key={i} className="flex gap-2">
            <span className="text-neutral-400">•</span>
            <span>{i}</span>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col items-center gap-4 overflow-y-auto bg-black/85 p-4 backdrop-blur-sm sm:flex-row sm:items-start sm:justify-center sm:gap-8 sm:p-8"
      onClick={onFechar}
    >
      <div className="w-full max-w-xs shrink-0 text-sm text-ink-2 sm:sticky sm:top-8" onClick={(e) => e.stopPropagation()}>
        <p className="text-label text-accent uppercase">Proposta por escrito</p>
        <label className="mt-4 block text-xs text-ink-3">
          Tipo de site
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoSite)} className="campo mt-1 w-full">
            {(Object.keys(TIPOS) as TipoSite[]).map((t) => (
              <option key={t} value={t}>
                {TIPOS[t].nome}
              </option>
            ))}
          </select>
        </label>
        <label className="mt-3 block text-xs text-ink-3">
          Preço cheio (R$)
          <input
            value={preco}
            onChange={(e) => setPreco(e.target.value)}
            inputMode="numeric"
            placeholder={`Tabela: ${tabela}`}
            className="campo mt-1 w-full"
          />
        </label>
        {tabela === PRECO_REGULADO && (
          <p className="mt-1 text-xs text-ink-3">Saúde entra no preço de setor regulado da tabela.</p>
        )}
        <label className="mt-3 flex items-center gap-2 text-xs text-ink-3">
          <input type="checkbox" checked={manutencao} onChange={(e) => setManutencao(e.target.checked)} />
          Mostrar o valor da manutenção (R$ 250 por mês)
        </label>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={() => imprimirFolha(p.titulo)}
            className="rounded-btn bg-accent-cta px-3 py-1.5 text-xs font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
          >
            Imprimir ou salvar em PDF
          </button>
          <button
            onClick={() => void copiarResumo()}
            className="rounded-btn border border-white/15 px-3 py-1.5 text-xs text-off transition hover:border-white/30"
          >
            {copiado ? "Resumo copiado" : "Copiar resumo para o WhatsApp"}
          </button>
          <button
            onClick={onFechar}
            className="rounded-btn border border-white/15 px-3 py-1.5 text-xs text-off transition hover:border-white/30"
          >
            Fechar
          </button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-3">{p.resumoWhatsapp}</p>
      </div>

      <article
        id="proposta-voult"
        className="w-full max-w-[640px] shrink-0 rounded-[6px] bg-white px-8 py-10 text-neutral-900 shadow-2xl sm:px-12"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-[12px] tracking-[0.12em] text-neutral-500 uppercase">
          {empresa || "Proposta"} · {p.data}
        </p>
        <h2 className="mt-3 text-[26px] leading-tight font-semibold">{p.titulo}</h2>

        {bloco("O que está incluído", p.itens)}

        <section className="mt-6 rounded-[6px] bg-neutral-100 px-5 py-4">
          <h3 className="text-[13px] font-semibold tracking-[0.1em] text-neutral-500 uppercase">Investimento</h3>
          {p.desconto ? (
            <>
              <p className="mt-2 text-[14px] text-neutral-500 line-through">{reais(p.precoCheio)}</p>
              <p className="text-[24px] font-semibold">{reais(p.precoFinal)}</p>
              <p className="text-[13px] text-neutral-600">
                Com {p.desconto.percentual}% de desconto, para fechar até {p.desconto.ate}.
              </p>
            </>
          ) : (
            <p className="mt-2 text-[24px] font-semibold">{reais(p.precoFinal)}</p>
          )}
          <p className="mt-2 text-[14px]">{p.pagamento}</p>
        </section>

        <section className="mt-6">
          <h3 className="text-[13px] font-semibold tracking-[0.1em] text-neutral-500 uppercase">Prazo</h3>
          <p className="mt-2 text-[14px]">{p.prazo}</p>
        </section>

        {bloco("Como funciona", p.etapas)}
        {bloco("O que precisamos de vocês", p.precisamos)}
        {bloco("Garantias", p.garantias)}
        {bloco("Depois de pronto", p.depois)}

        <p className="mt-8 text-[13px] text-neutral-500">Proposta válida até {p.validade}.</p>
        <p className="mt-6 text-[15px] font-medium">{p.assinatura}</p>
        {(empresa ?? "").trim().toUpperCase() === "VOULT" && (
          <p className="text-[13px] text-neutral-500">voult.net.br · @voult.br</p>
        )}
      </article>
    </div>
  );
}
