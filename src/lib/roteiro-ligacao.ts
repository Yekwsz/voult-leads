import { ATE, BONUS_COMBO, ECONOMIA_COMBO, GARANTIA, PACOTE_COMBO, PACOTE_SITE, reais } from "./oferta";

/// Divide o roteiro de ligação (docs/roteiro-ligacao.md) nas seções numeradas
/// "## 1. Título" e, dentro delas, nos blocos "### Subtítulo". O texto em si
/// não é alterado: cada bloco guarda as linhas como estão no markdown.

export type BlocoRoteiro =
  | { tipo: "fala"; texto: string }
  | { tipo: "texto"; texto: string }
  | { tipo: "subtitulo"; texto: string };

export type SecaoRoteiro = {
  numero: number;
  titulo: string;
  blocos: BlocoRoteiro[];
};

/// Fala = parágrafo inteiro entre aspas (“…” ou "…").
export function ehFala(paragrafo: string) {
  const t = paragrafo.trim();
  return /^[“"][\s\S]*[”"]$/.test(t);
}

export function dividirRoteiro(md: string): SecaoRoteiro[] {
  const secoes: SecaoRoteiro[] = [];
  let atual: SecaoRoteiro | null = null;
  for (const bruto of md.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
    const bloco = bruto.trim();
    if (!bloco) continue;
    const secao = /^##\s+(\d+)\.\s+(.+)$/.exec(bloco);
    if (secao) {
      atual = { numero: Number(secao[1]), titulo: secao[2].trim(), blocos: [] };
      secoes.push(atual);
      continue;
    }
    if (!atual || /^#\s/.test(bloco)) continue;
    const sub = /^###\s+(.+)$/.exec(bloco);
    atual.blocos.push(
      sub
        ? { tipo: "subtitulo", texto: sub[1].trim() }
        : { tipo: ehFala(bloco) ? "fala" : "texto", texto: bloco },
    );
  }
  return secoes;
}

/// Troca os marcadores {{...}} do roteiro pelos valores de src/lib/oferta.ts,
/// para preço e data ficarem num lugar só. Marcador desconhecido fica como
/// está, e o teste reprova.
export function preencherOferta(md: string): string {
  const valores: Record<string, string> = {
    ATE: ATE(),
    COMBO: reais(PACOTE_COMBO.preco),
    COMBO_TABELA: reais(PACOTE_COMBO.precoTabela),
    COMBO_TOTAL: reais(PACOTE_COMBO.valorTotal),
    BONUS: BONUS_COMBO.map((b) => b.nome).join("; ").replace(/; ([^;]+)$/, "; e $1"),
    GARANTIA,
    COMBO_ECONOMIA: reais(ECONOMIA_COMBO()),
    COMBO_METADE: reais(PACOTE_COMBO.preco / 2),
    COMBO_INCLUI: PACOTE_COMBO.inclui,
    SITE: reais(PACOTE_SITE.preco),
    SITE_TABELA: reais(PACOTE_SITE.precoTabela),
    SITE_METADE: reais(PACOTE_SITE.preco / 2),
    SITE_INCLUI: PACOTE_SITE.inclui,
  };
  return md.replace(/\{\{([A-Z_]+)\}\}/g, (m, chave: string) => valores[chave] ?? m);
}
