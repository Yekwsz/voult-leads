/// Registro das ligações feitas, só neste navegador (nenhuma coluna nova no
/// banco). Funções puras: quem lê e grava o localStorage é a tela.

export type RegistroLigacao = {
  /// dia (AAAA-MM-DD, horário de Brasília) a que `hoje` se refere
  dia: string;
  /// ligações marcadas nesse dia
  hoje: number;
  /// id do lead → ISO da última ligação marcada
  ultima: Record<string, string>;
};

export function diaDeBrasilia(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
}

export function registroVazio(agora: Date = new Date()): RegistroLigacao {
  return { dia: diaDeBrasilia(agora), hoje: 0, ultima: {} };
}

/// Lê o que veio do localStorage sem confiar nele: texto quebrado ou de
/// outra versão volta vazio. Se o dia mudou, o contador de hoje zera e as
/// datas das últimas ligações ficam.
export function lerRegistro(
  bruto: string | null | undefined,
  agora: Date = new Date(),
): RegistroLigacao {
  const vazio = registroVazio(agora);
  try {
    const r = JSON.parse(bruto ?? "null");
    if (!r || typeof r !== "object") return vazio;
    const ultima: Record<string, string> = {};
    for (const [id, iso] of Object.entries(r.ultima ?? {}))
      if (typeof iso === "string" && !Number.isNaN(Date.parse(iso)))
        ultima[id] = iso;
    const hoje =
      r.dia === vazio.dia && Number.isInteger(r.hoje) && r.hoje > 0 ? r.hoje : 0;
    return { dia: vazio.dia, hoje, ultima };
  } catch {
    return vazio;
  }
}

/// "Marquei ligação": soma 1 em hoje e grava a data da última ligação do lead.
export function marcarLigacao(
  reg: RegistroLigacao,
  id: string,
  agora: Date = new Date(),
): RegistroLigacao {
  const base = reg.dia === diaDeBrasilia(agora) ? reg : registroVazio(agora);
  return {
    dia: base.dia,
    hoje: base.hoje + 1,
    ultima: { ...reg.ultima, [id]: agora.toISOString() },
  };
}

// ─── Mesma ligação não conta duas vezes ──────────────────────

/// Toques em "Atendeu" e depois em "Marcou conversa" são a mesma chamada:
/// dentro deste intervalo, o mesmo lead não soma de novo em "hoje".
export const MESMA_LIGACAO_MS = 15 * 60_000;

/// Como `marcarLigacao`, mas sem somar de novo quando o mesmo lead já foi
/// marcado há menos de `MESMA_LIGACAO_MS`. Antes, "Marquei ligação" mais um
/// resultado contavam 2 ou 3 ligações para uma chamada só.
export function registrarLigacao(
  reg: RegistroLigacao,
  id: string,
  agora: Date = new Date(),
): RegistroLigacao {
  const antes = reg.ultima[id] ? Date.parse(reg.ultima[id]) : NaN;
  const mesma =
    reg.dia === diaDeBrasilia(agora) &&
    !Number.isNaN(antes) &&
    agora.getTime() - antes < MESMA_LIGACAO_MS;
  if (!mesma) return marcarLigacao(reg, id, agora);
  return { ...reg, ultima: { ...reg.ultima, [id]: agora.toISOString() } };
}

// ─── Quadro de anotação por ligação ──────────────────────────

export type SimNao = "sim" | "nao" | "";
export type Interesse = "alto" | "medio" | "baixo" | "nenhum" | "";

export type Anotacao = {
  atendeu: SimNao;
  falouComDono: SimNao;
  interesse: Interesse;
  proximoPasso: string;
  /// dia do próximo contato, AAAA-MM-DD
  data: string;
  /// ISO da última alteração
  em: string;
};

export type Anotacoes = Record<string, Anotacao>;

export function anotacaoVazia(): Anotacao {
  return { atendeu: "", falouComDono: "", interesse: "", proximoPasso: "", data: "", em: "" };
}

const SIM_NAO = new Set(["sim", "nao", ""]);
const INTERESSES = new Set(["alto", "medio", "baixo", "nenhum", ""]);

/// Lê o que veio do localStorage sem confiar nele: campo inválido volta
/// vazio, lead sem nada preenchido some.
export function lerAnotacoes(bruto: string | null | undefined): Anotacoes {
  try {
    const r = JSON.parse(bruto ?? "null");
    if (!r || typeof r !== "object") return {};
    const saida: Anotacoes = {};
    for (const [id, a] of Object.entries(r as Record<string, Partial<Anotacao>>)) {
      if (!a || typeof a !== "object") continue;
      const limpa: Anotacao = {
        atendeu: SIM_NAO.has(a.atendeu as string) ? (a.atendeu as SimNao) : "",
        falouComDono: SIM_NAO.has(a.falouComDono as string) ? (a.falouComDono as SimNao) : "",
        interesse: INTERESSES.has(a.interesse as string) ? (a.interesse as Interesse) : "",
        proximoPasso: typeof a.proximoPasso === "string" ? a.proximoPasso.slice(0, 300) : "",
        data: typeof a.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.data) ? a.data : "",
        em: typeof a.em === "string" && !Number.isNaN(Date.parse(a.em)) ? a.em : "",
      };
      if (temAnotacao(limpa)) saida[id] = limpa;
    }
    return saida;
  } catch {
    return {};
  }
}

export function temAnotacao(a: Anotacao): boolean {
  return !!(a.atendeu || a.falouComDono || a.interesse || a.proximoPasso.trim() || a.data);
}

/// Muda um campo da anotação de um lead e carimba a hora.
export function anotar(
  todas: Anotacoes,
  id: string,
  mudanca: Partial<Omit<Anotacao, "em">>,
  agora: Date = new Date(),
): Anotacoes {
  const nova = { ...(todas[id] ?? anotacaoVazia()), ...mudanca, em: agora.toISOString() };
  const resto = { ...todas };
  delete resto[id];
  return temAnotacao(nova) ? { ...resto, [id]: nova } : resto;
}
