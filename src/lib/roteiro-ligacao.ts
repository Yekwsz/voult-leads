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
