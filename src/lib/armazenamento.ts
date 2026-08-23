import type { Lead, StatusLead } from "./tipos";

/// Persistência local da fase de uso próprio. Quando o Supabase entrar,
/// isto vira a tabela `leads` — a forma do dado é a mesma.
export type EstadoLead = {
  status: StatusLead;
  anotacao: string;
  contatadoEm: string | null;
};

const CHAVE_ESTADO = "voult-leads:estado";
const CHAVE_REMETENTE = "voult-leads:remetente";
const CHAVE_LEADS = "voult-leads:leads";

/// A lista fica guardada para a busca não precisar ser refeita a cada reload —
/// cada busca refeita é dinheiro gasto de novo na API do Google.
export function carregarLeads(): Lead[] {
  if (typeof window === "undefined") return [];
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE_LEADS) ?? "[]");
    return Array.isArray(bruto) ? bruto : [];
  } catch {
    return [];
  }
}

export function salvarLeads(leads: Lead[]) {
  try {
    localStorage.setItem(CHAVE_LEADS, JSON.stringify(leads));
  } catch {
    // Cota do localStorage estourada: a lista some no reload, mas o app segue.
  }
}

export function carregarEstado(): Record<string, EstadoLead> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(CHAVE_ESTADO) ?? "{}");
  } catch {
    return {};
  }
}

export function salvarEstado(estado: Record<string, EstadoLead>) {
  localStorage.setItem(CHAVE_ESTADO, JSON.stringify(estado));
}

const CHAVE_BUSCA = "voult-leads:busca";

export type Busca = { cidade: string; uf: string; nichos: string[] };

export function carregarBusca(): Busca {
  const vazia: Busca = { cidade: "", uf: "", nichos: [] };
  if (typeof window === "undefined") return vazia;
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE_BUSCA) ?? "{}");
    return {
      cidade: typeof bruto.cidade === "string" ? bruto.cidade : "",
      uf: typeof bruto.uf === "string" ? bruto.uf : "",
      nichos: Array.isArray(bruto.nichos) ? bruto.nichos.filter((n: unknown) => typeof n === "string") : [],
    };
  } catch {
    return vazia;
  }
}

export function salvarBusca(busca: Busca) {
  localStorage.setItem(CHAVE_BUSCA, JSON.stringify(busca));
}

export function carregarRemetente(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(CHAVE_REMETENTE) ?? "";
}

export function salvarRemetente(nome: string) {
  localStorage.setItem(CHAVE_REMETENTE, nome);
}
