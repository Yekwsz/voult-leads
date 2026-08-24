import { MOTIVO_FRASE, detectarMotivo } from "./motivo";
import { MODELOS_PADRAO } from "./modelos-padrao";
import type { CanalId, Lead, ModeloMensagem } from "./tipos";

function formatarSegundos(ms: number | null): string {
  if (ms === null) return "alguns segundos";
  return `${(ms / 1000).toFixed(1).replace(".", ",")} segundos`;
}

export function modelosDoCanal(
  canal: CanalId,
  modelos: ModeloMensagem[] = MODELOS_PADRAO,
) {
  return modelos.filter((m) => m.canal === canal);
}

export function escolherModelo(
  lead: Lead,
  canal: CanalId,
  modelos: ModeloMensagem[] = MODELOS_PADRAO,
): ModeloMensagem {
  const doCanal = modelosDoCanal(canal, modelos);
  const motivo = detectarMotivo(lead.negocio, lead.diagnostico);
  return (
    doCanal.find((m) => m.motivo === motivo) ?? doCanal[doCanal.length - 1]
  );
}

export type ContextoMensagem = {
  remetente: string;
  /// Só existe quando o usuário anotou à mão. Nunca é adivinhado.
  nomeResponsavel?: string;
};

export function renderizarMensagem(
  lead: Lead,
  modelo: ModeloMensagem,
  contexto: ContextoMensagem,
): string {
  const motivo = detectarMotivo(lead.negocio, lead.diagnostico);

  const valores: Record<string, string> = {
    nome_empresa: lead.negocio.nome,
    segmento: lead.negocio.categoria,
    cidade: lead.negocio.cidade,
    motivo: MOTIVO_FRASE[motivo],
    tempo_carregamento: formatarSegundos(
      lead.diagnostico?.tempoCarregamentoMs ?? null,
    ),
    remetente: contexto.remetente,
    nome_responsavel: contexto.nomeResponsavel ?? "",
  };

  let texto = modelo.corpo.replace(/\{(\w+)\}/g, (original, chave: string) =>
    chave in valores ? valores[chave] : original,
  );

  // Sem nome do responsável a saudação viraria "Olá, !" — limpa a
  // pontuação órfã em vez de deixar a mensagem com cara de mala direta.
  texto = texto.replace(/,\s*!/g, "!").replace(/[ \t]{2,}/g, " ");

  return texto.trim();
}
