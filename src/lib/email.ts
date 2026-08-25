/// ══════════════════════════════════════════════════════════════
///  O E-MAIL DO LEAD SAI DELE MESMO
/// ══════════════════════════════════════════════════════════════
///
///  Duas origens, as duas públicas e publicadas pelo próprio negócio:
///
///    etiquetas do OpenStreetMap   contact:email, email
///    o site dele                  links mailto: e endereços no texto
///
///  O que NÃO se faz aqui, em nenhuma hipótese: deduzir endereço a partir
///  do domínio. "contato@" mais o site dele acerta às vezes e, quando erra,
///  manda proposta comercial para um estranho ou para uma caixa que devolve
///  erro e queima a reputação de quem enviou. Lead sem e-mail aparece sem
///  e-mail.

/// Endereços que existem no HTML mas não são de ninguém: robô de formulário,
/// rastreador de erro, exemplo de documentação. Escrever para qualquer um
/// destes é falar com uma máquina.
const DESCARTAR = [
  "noreply",
  "no-reply",
  "donotreply",
  "do-not-reply",
  "example.com",
  "example.org",
  "dominio.com",
  "seuemail",
  "seu-email",
  "email@email",
  "sentry.io",
  "sentry-next",
  "wixpress.com",
  "godaddy.com",
  "@2x",
  "@3x",
];

/// Extensão de imagem no fim do "domínio" denuncia que aquilo era nome de
/// arquivo, não endereço: `logo@2x.png` casa com a mesma expressão.
const EXTENSOES = /\.(png|jpe?g|gif|webp|svg|css|js|ico|woff2?)$/i;

const FORMATO = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

export function normalizarEmail(
  bruto: string | null | undefined,
): string | null {
  if (!bruto) return null;

  const limpo = bruto
    .trim()
    .toLowerCase()
    // Endereço colhido de texto costuma vir grudado na pontuação da frase.
    .replace(/^[<("']+/, "")
    .replace(/[>)."',;:]+$/, "");

  if (!FORMATO.test(limpo)) return null;
  if (EXTENSOES.test(limpo)) return null;
  if (DESCARTAR.some((r) => limpo.includes(r))) return null;

  return limpo;
}

/// E-mail nas etiquetas do OpenStreetMap. Alguns registros trazem vários
/// separados por ponto e vírgula; vale o primeiro que for válido.
export function emailDe(tags: Record<string, string>): string | null {
  const bruto = tags["contact:email"] ?? tags.email;
  if (!bruto) return null;

  for (const parte of bruto.split(";")) {
    const email = normalizarEmail(parte);
    if (email) return email;
  }
  return null;
}

/// E-mail publicado no site do próprio negócio.
///
/// Os links `mailto:` vêm primeiro de propósito: endereço que a empresa
/// transformou em link é endereço que ela quer que você use. Endereço solto
/// no texto entra como segunda opção, porque ali aparece de tudo, inclusive
/// o e-mail da agência que fez o site.
export function extrairEmail(html: string): string | null {
  for (const achado of html.matchAll(/mailto:([^"'?\s>]+)/gi)) {
    let candidato = achado[1];
    try {
      candidato = decodeURIComponent(candidato);
    } catch {
      // Escape malformado no HTML: usa o texto como veio.
    }
    const email = normalizarEmail(candidato);
    if (email) return email;
  }

  for (const achado of html.matchAll(
    /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
  )) {
    const email = normalizarEmail(achado[0]);
    if (email) return email;
  }

  return null;
}

/// Link que abre a janela de escrever e-mail já preenchida.
///
/// Serve para quem tem programa de e-mail instalado. Quem lê pelo navegador
/// (o plano gratuito do Zoho não libera IMAP, por exemplo) usa o botão de
/// copiar ao lado, que é justamente por isso que ele existe.
export function linkEmail(
  destino: string,
  assunto: string,
  corpo: string,
): string {
  const params = new URLSearchParams({ subject: assunto, body: corpo });
  // URLSearchParams escreve espaço como "+", que alguns programas de e-mail
  // mostram literalmente no meio do texto.
  return `mailto:${destino}?${params.toString().replace(/\+/g, "%20")}`;
}
