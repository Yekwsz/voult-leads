import { lookup } from "node:dns/promises";
import { extrairEmail } from "./email";
import { extrairTelefoneComOrigem } from "./whatsapp";
import { extrairInstagram } from "./instagram";
import type { Diagnostico, OrigemTelefone } from "./tipos";

const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 4;
/// O diagnóstico só lê as meta tags do topo. Um site hostil que devolve
/// gigabytes não pode consumir a memória do servidor.
const MAX_BYTES = 512 * 1024;

/// Faixas privadas/reservadas. Sem isso a rota de diagnóstico vira um proxy
/// para a rede interna de quem hospeda (SSRF).
function ehEnderecoPrivado(ip: string): boolean {
  if (ip.includes(":")) {
    const normalizado = ip.toLowerCase();
    if (normalizado.startsWith("::ffff:"))
      return ehEnderecoPrivado(normalizado.slice(7));
    return (
      normalizado === "::1" ||
      normalizado === "::" ||
      normalizado.startsWith("fc") ||
      normalizado.startsWith("fd") ||
      normalizado.startsWith("fe80")
    );
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

async function hostEhPublico(hostname: string): Promise<boolean> {
  try {
    const enderecos = await lookup(hostname, { all: true });
    return (
      enderecos.length > 0 &&
      enderecos.every((e) => !ehEnderecoPrivado(e.address))
    );
  } catch {
    return false;
  }
}

function normalizarUrl(site: string): URL | null {
  try {
    const url = new URL(site.startsWith("http") ? site : `https://${site}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

/// Lê no máximo MAX_BYTES do corpo e descarta o resto.
async function lerLimitado(resposta: Response): Promise<string> {
  const leitor = resposta.body?.getReader();
  if (!leitor) return "";

  const pedacos: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < MAX_BYTES) {
      const { done, value } = await leitor.read();
      if (done) break;
      pedacos.push(value);
      total += value.length;
    }
  } finally {
    await leitor.cancel().catch(() => {});
  }

  if (pedacos.length === 0) return "";
  return new TextDecoder("utf-8", { fatal: false }).decode(
    Buffer.concat(pedacos),
  );
}

/// Segue redirecionamentos manualmente, revalidando o host a cada salto.
/// Com `redirect: "follow"` do fetch, um site público poderia redirecionar
/// para 169.254.169.254 e a checagem de IP nunca rodaria de novo.
async function buscarSeguindoRedirects(
  inicial: URL,
  sinal: AbortSignal,
): Promise<{ resposta: Response; urlFinal: URL }> {
  let url = inicial;

  for (let salto = 0; salto <= MAX_REDIRECTS; salto++) {
    if (!(await hostEhPublico(url.hostname))) {
      throw new Error("Destino não é um endereço público");
    }

    const resposta = await fetch(url, {
      signal: sinal,
      redirect: "manual",
      headers: {
        // Medir como o site responde para um celular, que é o cenário que interessa.
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36",
      },
    });

    const ehRedirect = resposta.status >= 300 && resposta.status < 400;
    const destino = resposta.headers.get("location");
    if (!ehRedirect || !destino) return { resposta, urlFinal: url };

    const proxima = normalizarUrl(new URL(destino, url).href);
    if (!proxima)
      throw new Error("Redirecionamento para protocolo não permitido");
    await resposta.body?.cancel().catch(() => {});
    url = proxima;
  }

  throw new Error("Redirecionamentos demais");
}

/// O diagnóstico devolve o @ junto porque já tem o HTML na mão — baixar o
/// site duas vezes para o mesmo lead seria desperdício e mais uma
/// requisição na porta de alguém.
export type ResultadoDiagnostico = {
  diagnostico: Diagnostico;
  instagram: string | null;
  /// O site já está aberto aqui, e é onde a empresa publica o endereço de
  /// contato dela. Pegar agora evita abrir a página de novo só para isso.
  email: string | null;
  /// Telefone publicado no site, quando a fonte da busca nao trouxe um.
  telefone: string | null;
  telefoneOrigem: OrigemTelefone | null;
};

export async function diagnosticarSite(
  placeId: string,
  site: string,
): Promise<ResultadoDiagnostico> {
  const base: Diagnostico = {
    placeId,
    alcancavel: false,
    tempoCarregamentoMs: null,
    temViewport: null,
    temWhatsapp: null,
    temTitle: null,
    temMetaDescription: null,
    temHttps: null,
    rodadoEm: new Date().toISOString(),
  };

  const url = normalizarUrl(site);
  if (!url)
    return {
      diagnostico: { ...base, erro: "URL inválida" },
      instagram: null,
      email: null,
      telefone: null,
      telefoneOrigem: null,
    };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const inicio = Date.now();

  try {
    const { resposta, urlFinal } = await buscarSeguindoRedirects(
      url,
      controller.signal,
    );
    const html = await lerLimitado(resposta);
    const tempo = Date.now() - inicio;

    return {
      diagnostico: {
        ...base,
        alcancavel: resposta.ok,
        tempoCarregamentoMs: tempo,
        temHttps: urlFinal.protocol === "https:",
        temViewport: /<meta[^>]+name=["']?viewport/i.test(html),
        temTitle: /<title[^>]*>\s*\S/i.test(html),
        temMetaDescription:
          /<meta[^>]+name=["']?description["']?[^>]+content=["']\s*\S/i.test(
            html,
          ),
        temWhatsapp: /wa\.me|api\.whatsapp\.com|whatsapp:\/\//i.test(html),
        erro: resposta.ok ? undefined : `HTTP ${resposta.status}`,
      },
      instagram: resposta.ok ? extrairInstagram(html) : null,
      email: resposta.ok ? extrairEmail(html) : null,
      ...(() => {
        const achado = resposta.ok ? extrairTelefoneComOrigem(html) : null;
        return { telefone: achado?.numero ?? null, telefoneOrigem: achado?.origem ?? null };
      })(),
    };
  } catch (e) {
    let motivo = "Não respondeu";
    if (e instanceof Error) {
      if (e.name === "AbortError") motivo = "Tempo esgotado";
      else if (
        e.message.includes("público") ||
        e.message.includes("Redirecionamento")
      ) {
        motivo = e.message;
      }
    }
    return {
      diagnostico: {
        ...base,
        tempoCarregamentoMs: Date.now() - inicio,
        erro: motivo,
      },
      instagram: null,
      email: null,
      telefone: null,
      telefoneOrigem: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

/// ══════════════════════════════════════════════════════════════
///  O QUE A EMPRESA DIZ DE SI MESMA
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele em 21/09/2026, com a mensagem que ele mesmo escreveu para a
///  Banana Verde como gabarito: a mensagem precisa mostrar que alguém
///  olhou o negócio e reconheceu o trabalho, e não ser um modelo com o nome
///  trocado.
///
///  Ele escreveu "dei uma olhada no trabalho de vocês" porque olhou. Um
///  programa que escreve isso sem ter olhado inventa, e quem responde
///  "qual trabalho?" queima o contato. Então o caminho honesto para a mesma
///  mensagem é o programa OLHAR DE VERDADE: abrir o site da empresa, ler o
///  que ela publica sobre si e escrever só a partir disso.
///
///  Só a página inicial, e só o que a própria empresa escreveu: título,
///  descrição, os títulos de seção e uns poucos parágrafos. É o que um
///  humano lê nos primeiros dez segundos, e é o bastante para citar algo
///  específico.
///
///  Reaproveita a busca segura do diagnóstico (bloqueio de endereço
///  interno, redirecionamentos revalidados, teto de bytes), que é a parte
///  difícil de fazer com segurança.
export type PerfilSite = {
  titulo: string | null;
  descricao: string | null;
  /// Títulos de seção (h1, h2, h3), sem repetição e sem lixo de menu.
  secoes: string[];
  /// Primeiros parágrafos com conteúdo de verdade.
  trechos: string[];
};

const ENTIDADES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ccedil: "ç",
  Ccedil: "Ç",
  atilde: "ã",
  otilde: "õ",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  acirc: "â",
  ecirc: "ê",
  ocirc: "ô",
  agrave: "à",
  Aacute: "Á",
  Eacute: "É",
  Oacute: "Ó",
  ndash: "-",
  mdash: "-",
  hellip: "...",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
};

function decodificar(texto: string): string {
  return texto
    .replace(/&#(\d+);/g, (_, n: string) =>
      String.fromCodePoint(Math.min(Number(n), 0x10ffff)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) =>
      String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)),
    )
    .replace(/&([a-zA-Z]+);/g, (inteiro, nome: string) =>
      nome in ENTIDADES ? ENTIDADES[nome] : inteiro,
    );
}

function soTexto(html: string): string {
  return decodificar(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/// Lê o conteúdo de uma meta tag, com o atributo em qualquer ordem.
function meta(html: string, atributo: "name" | "property", valor: string) {
  const a = new RegExp(
    `<meta[^>]+${atributo}=["']${valor}["'][^>]*content=["']([^"']*)["']`,
    "i",
  ).exec(html);
  if (a?.[1]) return soTexto(a[1]);
  const b = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]*${atributo}=["']${valor}["']`,
    "i",
  ).exec(html);
  return b?.[1] ? soTexto(b[1]) : null;
}

/// Menu, cookie, rodapé e botão não dizem nada sobre o que a empresa faz.
const RUIDO =
  /cookie|privacidade|lgpd|aceitar|aceito|menu|carrinho|pesquisar|buscar|entrar|login|cadastr|newsletter|copyright|todos os direitos|fale conosco|contato|whatsapp|siga|compartilh/i;

/// ═══════════════════════════════════════════════════════════
///  DUAS TENTATIVAS CURTAS, E NÃO UMA LONGA
/// ═══════════════════════════════════════════════════════════
///
///  No primeiro teste, em 21/09/2026, o site da Banana Verde voltou vazio
///  depois de gastar os 8 segundos inteiros. Rodado de novo, o mesmo site
///  respondeu em 1,4s, duas vezes seguidas. Cada etapa isolada era rápida
///  (DNS 8ms, cabeçalhos 1,4s, corpo 48ms): foi um tropeço da primeira
///  conexão, que em produção também acontece.
///
///  Uma tentativa de 8s perde o site inteiro por causa de um soluço.
///  Duas de 5s perdem no máximo o soluço.
export async function perfilDoSite(site: string): Promise<PerfilSite | null> {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const achado = await lerPerfilUmaVez(site, 5_000);
    if (achado !== undefined) return achado;
  }
  return null;
}

/// Devolve o perfil, `null` quando o site respondeu mas não tem o que ler
/// (não adianta tentar de novo), ou `undefined` quando a conexão falhou e
/// vale uma segunda tentativa.
async function lerPerfilUmaVez(
  site: string,
  limiteMs: number,
): Promise<PerfilSite | null | undefined> {
  const url = normalizarUrl(site);
  if (!url) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), limiteMs);

  try {
    const { resposta } = await buscarSeguindoRedirects(url, controller.signal);
    if (!resposta.ok) return null;

    const bruto = await lerLimitado(resposta);
    if (!bruto) return null;

    // Script, estilo e comentário carregam texto que não é conteúdo.
    const html = bruto
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ");

    const titulo = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const descricao =
      meta(html, "name", "description") ??
      meta(html, "property", "og:description");

    const secoes: string[] = [];
    for (const m of html.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi)) {
      const t = soTexto(m[2]);
      if (t.length < 3 || t.length > 90 || RUIDO.test(t)) continue;
      if (secoes.some((s) => s.toLowerCase() === t.toLowerCase())) continue;
      secoes.push(t);
      if (secoes.length >= 8) break;
    }

    const trechos: string[] = [];
    for (const m of html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
      const t = soTexto(m[1]);
      if (t.length < 60 || RUIDO.test(t)) continue;
      trechos.push(t.length > 240 ? `${t.slice(0, 237)}...` : t);
      if (trechos.length >= 3) break;
    }

    const tituloLimpo = titulo ? soTexto(titulo[1]) : null;
    const perfil: PerfilSite = {
      titulo: tituloLimpo && tituloLimpo.length >= 3 ? tituloLimpo : null,
      descricao: descricao && descricao.length >= 15 ? descricao : null,
      secoes,
      trechos,
    };

    // Página sem nada legível (site feito só de imagem, ou que carrega tudo
    // por script) não serve de base: melhor nenhum perfil que um vazio.
    const temAlgo =
      perfil.titulo || perfil.descricao || secoes.length > 0 || trechos.length > 0;
    return temAlgo ? perfil : null;
  } catch {
    // Conexão que caiu, DNS que não respondeu, tempo esgotado: pode ser
    // um soluço, então vale tentar de novo.
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/// ══════════════════════════════════════════════════════════════
///  O SITE DIZ QUE É REDE
/// ══════════════════════════════════════════════════════════════
///
///  O nome do "Guacamole" não tem "rede", "franquia" nem marca conhecida, e
///  o filtro por nome deixava passar. O site dele diz, na página inicial:
///  "Somos uma rede de restaurantes temáticos mexicanos fundada em 2006 (...)
///  em mais de 20 unidades". Quem se apresenta assim tem marketing próprio e
///  decisão longe do balcão, que é o que ele mandou descartar.
///
///  Só as expressões que dizem rede de verdade: "rede de contatos" ou "rede
///  de apoio" não contam.
export function sinaisDeRedeNoSite(perfil: PerfilSite | null): string | null {
  if (!perfil) return null;
  const texto = [
    perfil.titulo,
    perfil.descricao,
    ...perfil.secoes,
    ...perfil.trechos,
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

  const rede =
    /\brede de (restaurantes|lojas|farmacias|clinicas|academias|hoteis|cafes|padarias|supermercados|escolas|franquias|unidades|concessionarias)/.exec(
      texto,
    );
  if (rede) return rede[0];

  const unidades =
    /\b(?:mais de |\+ ?)?(\d{2,}) (unidades|lojas|filiais|franquias)\b/.exec(
      texto,
    );
  if (unidades) return unidades[0];

  const franquia =
    /\b(seja um franqueado|franqueado|franqueada|franquia)\b/.exec(texto);
  if (franquia) return franquia[0];

  return null;
}
