import { ATE, PACOTE_COMBO, PACOTE_SITE, ofertaVigente, reais } from "./oferta";

/// ══════════════════════════════════════════════════════════════
///  PERTO DE MIM (23/11/2026)
/// ══════════════════════════════════════════════════════════════
///
///  Pedido do Pietro: os negócios do Rio Branco e arredores, em Canoas, para
///  pedir reunião presencial e mostrar a demo. A lista de bairros é editável
///  aqui. A reunião (telefone do dono e data) fica só neste navegador, como o
///  quadro da aba Ligação: o banco não ganha coluna.

export const BAIRROS_PERTO = [
  "Rio Branco",
  "Centro",
  "Marechal Rondon",
  "Nossa Senhora das Graças",
  "Igara",
  "São Luís",
  "Fátima",
];

const sem = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/// O endereço é de Canoas e cita um dos bairros da lista.
export function pertoDeMim(endereco: string | null | undefined, bairros = BAIRROS_PERTO): boolean {
  const e = sem(endereco ?? "");
  if (!/\bcanoas\b/.test(e)) return false;
  return bairros.some((b) => new RegExp(`(^|[^a-z])${sem(b)}([^a-z]|$)`).test(e));
}

export type Reuniao = {
  /// telefone direto do dono, digitado pelo Pietro
  telefoneDono: string;
  /// data e hora da reunião, "AAAA-MM-DDTHH:MM" (campo datetime-local)
  quando: string;
  em: string;
};

export type Reunioes = Record<string, Reuniao>;

/// Lê do localStorage sem confiar: campo inválido volta vazio.
export function lerReunioes(bruto: string | null | undefined): Reunioes {
  try {
    const r = JSON.parse(bruto ?? "null");
    if (!r || typeof r !== "object" || Array.isArray(r)) return {};
    const saida: Reunioes = {};
    for (const [id, x] of Object.entries(r as Record<string, Partial<Reuniao>>)) {
      if (!x || typeof x !== "object") continue;
      const telefoneDono = typeof x.telefoneDono === "string" ? x.telefoneDono.slice(0, 30) : "";
      const quando =
        typeof x.quando === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x.quando) ? x.quando : "";
      const em = typeof x.em === "string" ? x.em : "";
      if (telefoneDono || quando) saida[id] = { telefoneDono, quando, em };
    }
    return saida;
  } catch {
    return {};
  }
}

export function marcarReuniao(
  todas: Reunioes,
  id: string,
  mudanca: Partial<Omit<Reuniao, "em">>,
  agora: Date = new Date(),
): Reunioes {
  const antes: Omit<Reuniao, "em"> = todas[id] ?? { telefoneDono: "", quando: "" };
  const nova: Reuniao = { ...antes, ...mudanca, em: agora.toISOString() };
  const resto = { ...todas };
  delete resto[id];
  return nova.telefoneDono || nova.quando ? { ...resto, [id]: nova } : resto;
}

/// "2026-11-25T10:30" vira "quarta, 25/11 às 10h30".
export function quandoLegivel(quando: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(quando);
  if (!m) return "";
  const [, a, mes, d, h, min] = m;
  const dia = new Date(Date.UTC(+a, +mes - 1, +d, 12));
  const semana = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][dia.getUTCDay()];
  return `${semana}, ${d}/${mes} às ${Number(h)}h${min === "00" ? "" : min}`;
}

/// Mensagem para pedir a reunião presencial. Com data marcada, confirma; sem
/// data, oferece manhã ou tarde. A condição especial entra numa linha só.
export function mensagemPedirReuniao(
  nome: string,
  quando: string,
  agora: Date = new Date(),
): string {
  const oferta = ofertaVigente(agora)
    ? ` Até ${ATE()} estou com uma condição especial: o site sai por ${reais(PACOTE_SITE.preco)} e o combo completo, com site, CRM, WhatsApp organizado e 6 meses de manutenção, por ${reais(PACOTE_COMBO.preco)}.`
    : "";
  const pedido = quando
    ? `Fica combinado ${quandoLegivel(quando)}? Se precisar mudar, é só me avisar.`
    : "Posso passar aí uns 15 minutos para te mostrar no celular? Fica melhor de manhã ou de tarde?";
  return `Oi, tudo bem? Aqui é o Pietro, da VOULT. Estou aqui perto, no Rio Branco, e preparei uma demonstração de site para a ${nome}.${oferta} ${pedido}`;
}

/// O que falar na porta ou por telefone para pedir a reunião.
export const ROTEIRO_REUNIAO = [
  "Apresente-se em uma frase: nome, VOULT e que você é do bairro.",
  "Diga o motivo: preparou uma demonstração de site para o negócio e quer mostrar no celular, em 15 minutos.",
  "Peça a reunião com duas opções: \"Fica melhor amanhã de manhã ou de tarde?\"",
  "Peça o telefone direto do dono para confirmar, e anote aqui.",
  "Na reunião: mostre a demo, faça a pergunta do meio (os clientes novos chegam pelo Google, pelo Instagram ou por indicação?) e só então apresente o combo e o site.",
];
