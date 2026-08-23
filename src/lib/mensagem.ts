import { MOTIVO_FRASE, detectarMotivo } from "./motivo";
import { MODELOS_PADRAO } from "./modelos-padrao";
import type { Lead, ModeloMensagem } from "./tipos";

function formatarSegundos(ms: number | null): string {
  if (ms === null) return "alguns segundos";
  return `${(ms / 1000).toFixed(1).replace(".", ",")} segundos`;
}

export function escolherModelo(lead: Lead, modelos: ModeloMensagem[] = MODELOS_PADRAO): ModeloMensagem {
  const motivo = detectarMotivo(lead.negocio, lead.diagnostico);
  return modelos.find((m) => m.motivo === motivo) ?? modelos[modelos.length - 1];
}

export function renderizarMensagem(lead: Lead, modelo: ModeloMensagem, remetente: string): string {
  const motivo = detectarMotivo(lead.negocio, lead.diagnostico);

  const valores: Record<string, string> = {
    nome: lead.negocio.nome,
    categoria: lead.negocio.categoria,
    cidade: lead.negocio.cidade,
    motivo: MOTIVO_FRASE[motivo],
    tempo_carregamento: formatarSegundos(lead.diagnostico?.tempoCarregamentoMs ?? null),
    remetente,
  };

  return modelo.corpo.replace(/\{\{(\w+)\}\}/g, (original, chave: string) =>
    chave in valores ? valores[chave] : original,
  );
}
