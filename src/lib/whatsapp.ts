import type { OrigemTelefone } from "./tipos";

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

/// ══════════════════════════════════════════════════════════════
///  O TELEFONE QUE ESTAVA NO SITE E ERA JOGADO FORA
/// ══════════════════════════════════════════════════════════════
///
///  O OpenStreetMap é preenchido por voluntários, e telefone é campo
///  opcional que quase ninguém preenche: em Canoas, 94 empresas e só 18
///  com telefone. Isso nunca significou que elas não têm telefone, só que
///  a fonte não tinha.
///
///  O site delas tem. E o diagnóstico já baixa esse site, já procura link
///  de WhatsApp nele, e até agora guardava só "tem ou não tem", jogando o
///  número fora.
///
///  A ordem de preferência não é arbitrária:
///
///    wa.me / api.whatsapp.com   o número que a empresa publicou COMO
///                               WhatsApp. Não é palpite, é ela dizendo
///    tel:                       link de ligação, que ela também escolheu
///    texto solto                último caso: pode ser o telefone do
///                               contador no rodapé, então vem por último
export function extrairTelefone(html: string): string | null {
  return extrairTelefoneComOrigem(html)?.numero ?? null;
}

/// O mesmo que `extrairTelefone`, dizendo também como o número apareceu no
/// site: como link de WhatsApp ou como telefone marcado para ligar.
export function extrairTelefoneComOrigem(
  html: string,
): { numero: string; origem: OrigemTelefone } | null {
  // Link de WhatsApp: o número SEMPRE vem com código de país, sem o "+".
  // Por isso ele é tratado à parte e exige começar em 55. Sem essa regra,
  // um `wa.me/31612345678` (Holanda) seria lido como DDD 31, Belo
  // Horizonte, que é exatamente o erro que já mandou mensagem para a
  // pessoa errada uma vez.
  const emLinkDeWhatsapp =
    /(?:wa\.me|api\.whatsapp\.com\/send\?phone=|whatsapp:\/\/send\?phone=)\/?(\+?\d{10,15})/gi;

  for (const achado of html.matchAll(emLinkDeWhatsapp)) {
    const digitos = achado[1].replace(/\D/g, "");
    if (!digitos.startsWith("55")) continue;
    const numero = normalizarTelefone(`+${digitos}`);
    if (numero) return { numero, origem: "whatsapp_site" };
  }

  // Link de ligação e telefone escrito no texto vêm em formato nacional.
  //
  //  Aqui a ordem do HTML não decide sozinha. Site de bairro costuma pôr o
  //  fixo no cabeçalho e o celular no rodapé, e quem para no primeiro
  //  achado leva o fixo, que é o número onde o WhatsApp não existe. Então
  //  os dois são guardados e o celular ganha, mesmo aparecendo depois.
  // ═══════════════════════════════════════════════════════════
  //  A FÁBRICA DOS NÚMEROS ALEATÓRIOS
  // ═══════════════════════════════════════════════════════════
  //
  //  Queixa dele em 11/09/2026, e é a pior que o produto já teve: "de
  //  cem números que me mandava, vinte realmente eram de empresas. E os
  //  outros eram números aleatórios, sem nome, sem foto de perfil".
  //
  //  A causa estava aqui. Havia uma expressão que varria o HTML INTEIRO
  //  atrás de qualquer sequência de dez ou onze dígitos. Isso casa com
  //  CNPJ, CEP colado a número, data, código de rastreio, id em
  //  parâmetro de script, preço, e principalmente com o telefone de
  //  QUALQUER OUTRA empresa citada na página: o contador no rodapé, a
  //  agência que fez o site, o parceiro no banner. Nada disso é o
  //  contato do negócio, e mandar mensagem para esses números é o que
  //  fazia ele parecer um golpista.
  //
  //  Agora um número só é aceito quando ALGUÉM O MARCOU como telefone:
  //
  //    1. link de WhatsApp     é o próprio negócio, confiança máxima
  //    2. href="tel:"          alguém marcou como telefone para ligar
  //    3. texto logo depois    "WhatsApp: 51 9...", "Telefone: ..."
  //       de palavra de contato
  //
  //  Número solto no meio do HTML deixa de contar. Vai reduzir a
  //  quantidade de leads com telefone, e é esse o objetivo: vinte
  //  números reais valem mais que cem em que oitenta não atendem.
  const semRuido = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");

  const candidatos: string[] = [];

  // 2. Marcado como telefone de ligação.
  for (const achado of semRuido.matchAll(/href=["']tel:([^"']+)["']/gi)) {
    candidatos.push(achado[1]);
  }

  // 3. Escrito no texto, logo depois de uma palavra que anuncia que ali
  //    vem um telefone. A janela é curta de propósito: quanto maior,
  //    mais volta o problema de pegar número de outra coisa.
  const perto =
    /(?:whats\s?app|zap|telefone|fone|celular|contato|tel\.?|ligue)[^0-9<]{0,24}(\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4})/gi;
  for (const achado of semRuido.matchAll(perto)) {
    candidatos.push(achado[1]);
  }

  let fixoEncontrado: string | null = null;

  // O celular ganha do fixo mesmo aparecendo depois. Site de bairro põe o
  // fixo no cabeçalho e o celular no rodapé, e quem para no primeiro
  // achado leva justamente o número onde o WhatsApp não existe.
  for (const bruto of candidatos) {
    const numero = normalizarTelefone(bruto);
    if (!numero) continue;
    if (classificarTelefone(numero) === "celular") return { numero, origem: "site" };
    fixoEncontrado ??= numero;
  }

  // Fixo é devolvido do mesmo jeito: ele é telefone de verdade e serve
  // para ligar. Quem decide que ele não vira botão de WhatsApp é
  // `montarCanais`, olhando a classificação.
  return fixoEncontrado ? { numero: fixoEncontrado, origem: "site" } : null;
}

/// Quanto a própria empresa se comprometeu com o número. Tem de bater com
/// `peso_origem_telefone` no banco, que aplica a mesma regra ao gravar.
export function pesoOrigem(origem: OrigemTelefone | null | undefined): number {
  switch (origem) {
    case "whatsapp_site":
      return 5;
    case "whatsapp_mapa":
      return 4;
    case "site":
      return 3;
    case "celular_mapa":
      return 2;
    case "mapa":
      return 1;
    default:
      return 0;
  }
}

type ComTelefone = { telefone: string | null; telefoneOrigem?: OrigemTelefone | null };

/// ══════════════════════════════════════════════════════════════
///  QUAL TELEFONE FICA QUANDO DUAS FONTES TRAZEM UM CADA
/// ══════════════════════════════════════════════════════════════
///
///  Antes ficava o primeiro que chegou. O mapa chega primeiro, então o
///  link de WhatsApp que a empresa pôs no site era jogado fora sempre que
///  alguém tinha cadastrado qualquer número no mapa.
///
///  Agora ganha a origem de maior peso, com uma trava: um fixo nunca
///  substitui um celular, porque isso tiraria o WhatsApp do lead.
export function melhorTelefone(a: ComTelefone, b: ComTelefone): ComTelefone {
  if (!a.telefone) return { telefone: b.telefone, telefoneOrigem: b.telefoneOrigem ?? null };
  if (!b.telefone) return { telefone: a.telefone, telefoneOrigem: a.telefoneOrigem ?? null };

  const celA = classificarTelefone(a.telefone) === "celular";
  const celB = classificarTelefone(b.telefone) === "celular";
  if (celA !== celB) {
    const cel = celA ? a : b;
    return { telefone: cel.telefone, telefoneOrigem: cel.telefoneOrigem ?? null };
  }

  const vence = pesoOrigem(b.telefoneOrigem) > pesoOrigem(a.telefoneOrigem) ? b : a;
  return { telefone: vence.telefone, telefoneOrigem: vence.telefoneOrigem ?? null };
}

/// Estado a que o DDD pertence, ou null se o número não for válido. A tela
/// usa isto para avisar quando o telefone é de outro estado.
export function ufDoTelefone(bruto: string | null): string | null {
  const normalizado = normalizarTelefone(bruto);
  if (!normalizado) return null;
  return UF_POR_DDD[normalizado.slice(2, 4)] ?? null;
}

/// ══════════════════════════════════════════════════════════════
///  CELULAR OU FIXO: A DIFERENÇA QUE ABRIU CONVERSA COM NINGUÉM
/// ══════════════════════════════════════════════════════════════
///
///  Encontrado em 2026-08-31: um lead tinha telefone fixo, dez dígitos,
///  sem o nove, e a tela oferecia o botão de WhatsApp mesmo assim. O
///  wa.me abria e o número não existia lá. Botão que não leva a lugar
///  nenhum é pior que nenhum botão, e este ainda gastava o tempo dele
///  lead a lead.
///
///  A regra da Anatel é objetiva: celular tem nove dígitos depois do DDD
///  e começa em 9; fixo tem oito. Dá para decidir isso pelos dígitos, sem
///  consultar nada e sem enviar nada.
///
///  Fixo com WhatsApp Business existe, mas é exceção e não há como
///  conferir sem enviar. Aqui dado de terceiro entra conferido ou não
///  entra, então fixo não vira canal de WhatsApp: aparece como telefone
///  para ligar, dito com todas as letras.
export type TipoTelefone = "celular" | "fixo";

export function classificarTelefone(bruto: string | null): TipoTelefone | null {
  const normalizado = normalizarTelefone(bruto);
  if (!normalizado) return null;
  const semPais = normalizado.slice(2);
  // Onze dígitos sem o 9 depois do DDD não são celular nem fixo: é um
  // dígito a mais em algum lugar. Não classificar é a resposta honesta, e
  // o número some da tela em vez de virar botão quebrado.
  if (semPais.length === 11) return semPais[2] === "9" ? "celular" : null;
  return "fixo";
}

/// Celular brasileiro tem 9 dígitos após o DDD e começa com 9.
export function pareceCelular(bruto: string | null): boolean {
  return classificarTelefone(bruto) === "celular";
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
