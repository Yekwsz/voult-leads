import type { Camada } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  A FÓRMULA DAS MENSAGENS DE PROSPECÇÃO (26/10/2026)
/// ══════════════════════════════════════════════════════════════
///
///  1. Impacto        a primeira frase que o dono lê. Sem saudação, sem
///                    "Oi, tudo bem?", sem apresentação
///  2. Dor            duas a três frases curtas, uma cena do dia dele
///  3. Apresentação   "Sou o Pietro, responsável pela VOULT, e a gente
///     e solução      trabalha justamente com isso: ..."
///  4. CTA            uma pergunta curta pedindo 2 minutos ou um vídeo de
///                    exemplo, sem preço
///
///  Sem emoji, sem travessão, no máximo quatro interrogações no total (impacto,
///  pergunta da dor e as duas do CTA, como no texto de 26/10 em diante).
///
///  Camada "padrao" vende SITE. Camada "premium" não vende site (eles já
///  têm): vende agenda online, chatbot, CRM de retorno, painel de dados e
///  automações. A conferência vive aqui, em código, para a revisão da IA e
///  os testes usarem a mesma régua.

const SAUDACAO_NO_COMECO =
  /^\s*(oi|ol[aá]|e a[ií]|opa|bom dia|boa tarde|boa noite|tudo bem|tudo certo|prezad)/i;

const EMOJI = /\p{Extended_Pictographic}/u;

/// "Site" oferecido como serviço. Citar o site que o lead já tem (por
/// exemplo "o seu site recebe visitas") não é oferta, mas a mensagem premium
/// não precisa dizer a palavra, então qualquer ocorrência reprova.
const SITE = /\bsites?\b|\bwebsite\b|\blanding page\b|\bp[aá]gina na internet\b/i;

const DINHEIRO = /R\$|\breais\b|desconto|\bpre[cç]o\b|\bvalor(es)?\b|\bgr[aá]tis\b/i;

export function paragrafos(texto: string): string[] {
  return texto
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/// O que reprova uma mensagem de primeiro contato. Lista vazia é aprovada.
export function falhasDaFormula(texto: string, camada: Camada): string[] {
  const falhas: string[] = [];
  const blocos = paragrafos(texto);

  if (SAUDACAO_NO_COMECO.test(texto)) {
    falhas.push("começa com saudação; a primeira frase tem que ser o impacto");
  }
  if (/[—–]/.test(texto)) falhas.push("tem travessão");
  if (EMOJI.test(texto)) falhas.push("tem emoji");
  if ((texto.match(/\?/g) ?? []).length > 4) {
    falhas.push("tem mais de quatro interrogações");
  }
  if (DINHEIRO.test(texto)) falhas.push("fala de preço, valor ou desconto");

  // Os quatro blocos: impacto, dor, apresentação com solução, CTA.
  if (blocos.length < 4) {
    falhas.push("não tem os quatro blocos separados por linha em branco");
  } else {
    if (!/\bSou (o|a) [^,.]+,? respons[aá]vel pel[ao]|\bSou (o|a) [^,.]+ e a gente trabalha/i.test(
      blocos.find((b) => /\bSou (o|a) /.test(b)) ?? "",
    )) {
      falhas.push("falta a apresentação (Sou o Pietro, responsável pela VOULT)");
    }
    if (!/trabalha justamente com isso|resolve exatamente isso/i.test(texto)) {
      falhas.push("falta 'a gente resolve exatamente isso' antes da solução");
    }
    if (!/\?/.test(blocos[blocos.length - 1])) {
      falhas.push("o último bloco não é a pergunta curta do CTA");
    }
  }

  if (camada === "premium" && SITE.test(texto)) {
    falhas.push("oferece ou cita site, mas o lead premium já tem site");
  }
  return falhas;
}
