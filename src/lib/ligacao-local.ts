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
