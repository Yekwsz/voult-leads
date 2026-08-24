/// ══════════════════════════════════════════════════════════════
///  DDDs QUE EXISTEM DE VERDADE
/// ══════════════════════════════════════════════════════════════
///
///  Plano de numeração da Anatel. Serve para duas coisas: recusar número
///  que não pode ser brasileiro, e dizer de que estado é o número que
///  sobrou. Telefone de outro estado numa busca local quase sempre é dado
///  errado, e quem descobre isso depois de enviar já enviou.
const UF_POR_DDD: Record<string, string> = {
  "11": "SP", "12": "SP", "13": "SP", "14": "SP", "15": "SP", "16": "SP",
  "17": "SP", "18": "SP", "19": "SP",
  "21": "RJ", "22": "RJ", "24": "RJ",
  "27": "ES", "28": "ES",
  "31": "MG", "32": "MG", "33": "MG", "34": "MG", "35": "MG", "37": "MG",
  "38": "MG",
  "41": "PR", "42": "PR", "43": "PR", "44": "PR", "45": "PR", "46": "PR",
  "47": "SC", "48": "SC", "49": "SC",
  "51": "RS", "53": "RS", "54": "RS", "55": "RS",
  "61": "DF", "62": "GO", "63": "TO", "64": "GO", "65": "MT", "66": "MT",
  "67": "MS", "68": "AC", "69": "RO",
  "71": "BA", "73": "BA", "74": "BA", "75": "BA", "77": "BA", "79": "SE",
  "81": "PE", "82": "AL", "83": "PB", "84": "RN", "85": "CE", "86": "PI",
  "87": "PE", "88": "CE", "89": "PI",
  "91": "PA", "92": "AM", "93": "PA", "94": "PA", "95": "RR", "96": "AP",
  "97": "AM", "98": "MA", "99": "MA",
};

/// Normaliza telefone brasileiro para o formato que o wa.me aceita:
/// 55 + DDD + número. Devolve null quando aquilo não pode ser um telefone
/// brasileiro.
export function normalizarTelefone(bruto: string | null): string | null {
  if (!bruto) return null;

  const texto = bruto.trim();
  let digitos = texto.replace(/\D/g, "");
  if (!digitos) return null;

  // ═══════════════════════════════════════════════════════════
  //  O ERRO QUE ABRIU CONVERSA COM A PESSOA ERRADA
  // ═══════════════════════════════════════════════════════════
  //
  //  A versão anterior olhava só os dígitos. Um número estrangeiro como
  //  "+31 6 1234 5678" (Holanda) vira "31612345678": onze dígitos
  //  começando em 31. O código lia como DDD de Belo Horizonte, colava
  //  "55" na frente e montava o link de um desconhecido em Minas Gerais,
  //  dentro de um lead que a tela dizia ser de Porto Alegre.
  //
  //  O "+" é a única coisa que separa os dois casos, e ele some assim que
  //  os dígitos são extraídos. Por isso é lido ANTES.
  const internacional = texto.startsWith("+") || digitos.startsWith("00");
  if (internacional) {
    const semPrefixo = digitos.replace(/^00/, "");
    if (!semPrefixo.startsWith("55")) return null;
    digitos = semPrefixo;
  }

  // Código do país escrito sem o "+", que é como o OpenStreetMap costuma
  // guardar: "5551999998888".
  if (digitos.length > 11 && digitos.startsWith("55")) {
    digitos = digitos.slice(2);
  }
  // Prefixo antigo de operadora: "051 3333-4444". Nenhum DDD começa com
  // zero, então zero à esquerda nunca é parte do número.
  if (digitos.startsWith("0")) {
    digitos = digitos.replace(/^0+/, "");
  }

  if (digitos.length !== 10 && digitos.length !== 11) return null;

  // DDD inexistente significa que aqueles dígitos não são telefone daqui.
  // Melhor o lead aparecer sem telefone do que com o telefone de outra
  // pessoa.
  if (!UF_POR_DDD[digitos.slice(0, 2)]) return null;

  return `55${digitos}`;
}

/// Estado a que o DDD pertence, ou null se o número não for válido. A tela
/// usa isto para avisar quando o telefone é de outro estado.
export function ufDoTelefone(bruto: string | null): string | null {
  const normalizado = normalizarTelefone(bruto);
  if (!normalizado) return null;
  return UF_POR_DDD[normalizado.slice(2, 4)] ?? null;
}

/// Celular brasileiro tem 9 dígitos após o DDD e começa com 9.
export function pareceCelular(bruto: string | null): boolean {
  const normalizado = normalizarTelefone(bruto);
  if (!normalizado) return false;
  const semPais = normalizado.slice(2);
  return semPais.length === 11 && semPais[2] === "9";
}

export function linkWhatsapp(
  telefone: string | null,
  mensagem: string,
): string | null {
  const numero = normalizarTelefone(telefone);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

export function formatarTelefone(bruto: string | null): string {
  const normalizado = normalizarTelefone(bruto);
  if (!normalizado) return bruto ?? "—";
  const ddd = normalizado.slice(2, 4);
  const resto = normalizado.slice(4);
  const meio = resto.length === 9 ? resto.slice(0, 5) : resto.slice(0, 4);
  const fim = resto.length === 9 ? resto.slice(5) : resto.slice(4);
  return `(${ddd}) ${meio}-${fim}`;
}
