/// Limite de requisições por IP.
///
/// Guarda em memória do processo: some a cada deploy e não é compartilhado
/// entre instâncias. Serve para a fase de uso próprio e para conter abuso
/// óbvio. Quando o SaaS tiver usuários pagantes, isto precisa virar contagem
/// por usuário autenticado num armazenamento compartilhado (Redis/Postgres),
/// senão duas instâncias na Vercel dobram o limite real.
type Janela = { inicio: number; contagem: number };

const janelas = new Map<string, Janela>();

/// Impede que o mapa cresça sem fim com IPs que nunca voltam.
const MAX_CHAVES = 10_000;

export type Limite = {
  permitido: boolean;
  restantes: number;
  esperarSegundos: number;
};

export function verificarLimite(
  chave: string,
  maximo: number,
  janelaMs: number,
): Limite {
  const agora = Date.now();
  const atual = janelas.get(chave);

  if (!atual || agora - atual.inicio >= janelaMs) {
    if (janelas.size >= MAX_CHAVES) {
      for (const [k, v] of janelas)
        if (agora - v.inicio >= janelaMs) janelas.delete(k);
    }
    janelas.set(chave, { inicio: agora, contagem: 1 });
    return { permitido: true, restantes: maximo - 1, esperarSegundos: 0 };
  }

  if (atual.contagem >= maximo) {
    return {
      permitido: false,
      restantes: 0,
      esperarSegundos: Math.ceil((janelaMs - (agora - atual.inicio)) / 1000),
    };
  }

  atual.contagem += 1;
  return {
    permitido: true,
    restantes: maximo - atual.contagem,
    esperarSegundos: 0,
  };
}

/// Atrás da Vercel, o IP real é o primeiro item de x-forwarded-for.
/// Sem proxy confiável esse cabeçalho é forjável — mais uma razão para
/// trocar por limite atrelado a conta assim que houver login.
export function ipDaRequisicao(request: Request): string {
  const encaminhado = request.headers.get("x-forwarded-for");
  if (encaminhado) return encaminhado.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "desconhecido";
}
