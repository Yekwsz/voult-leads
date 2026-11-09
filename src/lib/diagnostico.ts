import { lookup } from "node:dns/promises";
import { extrairEmail } from "./email";
import { extrairTelefoneComOrigem } from "./whatsapp";
import { extrairInstagram } from "./instagram";
import {
  ERRO_BLOQUEIO,
  ERRO_CADEIA,
  ERRO_CERTIFICADO,
  ERRO_DOMINIO,
  LENTO_MS,
} from "./motivo";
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

/// ══════════════════════════════════════════════════════════════
///  O DOMÍNIO QUE NÃO EXISTE MAIS
/// ══════════════════════════════════════════════════════════════
///
///  Varrendo os sites da base dele em 24/09/2026, uns 40 apareciam como
///  "fora do ar", e a maioria nem era servidor caído: o DOMÍNIO não existia
///  mais no DNS (donloretopizzaria.com.br, kamikazebikes.com.br,
///  humanapoa.com.br). É o registro que venceu e ninguém renovou.
///
///  Separar esse caso do "não respondeu" importa para a mensagem: é o que
///  o dono vê se abrir o próprio link ("o servidor não foi encontrado"),
///  qualquer pessoa confere, e ele quase nunca sabe.
///
///  O ENOTFOUND do Node junta dois casos: o nome não existe, e o nome
///  existe mas não aponta para servidor nenhum. Para quem abre o link é
///  a mesma tela de erro, então o texto que sai daqui descreve essa tela,
///  e nunca afirma o motivo.
export class DominioInexistente extends Error {
  constructor() {
    super(ERRO_DOMINIO);
  }
}

async function hostEhPublico(hostname: string): Promise<boolean> {
  try {
    const enderecos = await lookup(hostname, { all: true });
    return (
      enderecos.length > 0 &&
      enderecos.every((e) => !ehEnderecoPrivado(e.address))
    );
  } catch (e) {
    // ENOTFOUND é a resposta definitiva do DNS: o nome não existe. Falha
    // temporária de DNS (EAI_AGAIN, servidor de nomes mudo) é outra coisa,
    // e até 24/09/2026 saía como "Destino não é um endereço público", que
    // é o rótulo de outra proteção.
    if ((e as NodeJS.ErrnoException)?.code === "ENOTFOUND") {
      throw new DominioInexistente();
    }
    throw new Error("DNS não respondeu");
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
  return decodificarHtml(
    Buffer.concat(pedacos),
    resposta.headers.get("content-type"),
  );
}

/// ══════════════════════════════════════════════════════════════
///  SITE ANTIGO NÃO É UTF-8
/// ══════════════════════════════════════════════════════════════
///
///  O "Odonto Art" chegou como "Cl�nica Odontol�gica": a página é
///  ISO-8859-1, coisa comum em site feito há dez anos, e era lida como
///  UTF-8. O nome torto ia parar na mensagem e no dossiê.
///
///  A ordem é a do navegador: o cabeçalho HTTP, depois a meta tag do
///  começo da página, e UTF-8 quando nenhum dos dois diz nada. Se o UTF-8
///  sair cheio de caractere inválido, é Latin-1 que ninguém declarou.
export function decodificarHtml(
  bytes: Uint8Array,
  contentType: string | null,
): string {
  const doCabecalho = /charset=["']?([\w-]+)/i.exec(contentType ?? "")?.[1];
  const inicio = Buffer.from(bytes.subarray(0, 4096)).toString("latin1");
  const doMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(inicio)?.[1];
  const rotulo = (doCabecalho ?? doMeta ?? "utf-8").toLowerCase();

  let texto: string;
  try {
    texto = new TextDecoder(rotulo, { fatal: false }).decode(bytes);
  } catch {
    texto = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }

  const invalidos = (texto.match(/�/g) ?? []).length;
  if (invalidos > 3 && rotulo.startsWith("utf")) {
    return new TextDecoder("windows-1252", { fatal: false }).decode(bytes);
  }
  return texto;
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

/// ══════════════════════════════════════════════════════════════
///  CERTIFICADO: O QUE A PESSOA VÊ E O QUE SÓ O PROGRAMA VÊ
/// ══════════════════════════════════════════════════════════════
///
///  O escritoriolottici.com.br saía como "não respondeu": o certificado
///  dele é de outro endereço. Isso uma pessoa também vê, como a tela "Sua
///  conexão não é particular". Já o certificado sem a cadeia completa
///  quebra o programa, mas o Chrome completa a cadeia sozinho e abre o
///  site normalmente: dizer ao dono que o site não abre seria mentira.
const TLS_VISIVEL = new Set([
  "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID",
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
]);
const TLS_CADEIA = new Set([
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
]);

function codigoDoErro(e: unknown): string | undefined {
  const causa = (e as { cause?: { code?: unknown } } | null)?.cause;
  return typeof causa?.code === "string" ? causa.code : undefined;
}

function erroDeCertificado(e: unknown): "visivel" | "cadeia" | null {
  const codigo = codigoDoErro(e);
  if (!codigo) return null;
  if (TLS_VISIVEL.has(codigo)) return "visivel";
  if (TLS_CADEIA.has(codigo)) return "cadeia";
  return null;
}

/// Falha que se repete igual em qualquer tentativa: não vale abrir outra
/// conexão para ela.
function falhaDefinitiva(e: unknown): boolean {
  if (e instanceof DominioInexistente) return true;
  if (erroDeCertificado(e)) return true;
  const m = e instanceof Error ? e.message : "";
  return m.includes("público") || m.includes("Redirecionamento");
}

/// ══════════════════════════════════════════════════════════════
///  A CONEXÃO QUE TRAVA
/// ══════════════════════════════════════════════════════════════
///
///  24/09/2026: a Banana Verde, que abre em 2,2 s (medido cinco vezes
///  seguidas), estourou 8 s numa leitura. Em 21/09 já tinha acontecido o
///  mesmo. É a conexão que trava, não o site. Uma trava dessas virava "site
///  fora do ar" guardado por 30 dias, e a mensagem para o lead mais quente
///  dele diria que o site não abre.
///
///  Esperar mais não resolve conexão travada; outra conexão resolve. Se a
///  primeira não respondeu em 4 s, uma segunda é aberta em paralelo, e vale
///  a que chegar primeiro, com o tempo DELA (o da página, sem a trava). Site
///  morto de verdade falha nas duas dentro do mesmo prazo de antes, então o
///  caso ruim não fica mais lento; site lento de verdade continua lento,
///  porque a primeira segue correndo e chega antes da segunda.
const SEGUNDA_CONEXAO_MS = 4_000;

type Chegada = { resposta: Response; urlFinal: URL; inicio: number };

function buscarComReserva(url: URL, geral: AbortSignal): Promise<Chegada> {
  const controles: AbortController[] = [];

  return new Promise<Chegada>((resolve, reject) => {
    let terminou = false;
    let abertas = 0;
    let falhas = 0;

    const encerrar = () => {
      terminou = true;
      clearTimeout(reserva);
    };

    const abrir = () => {
      if (terminou || abertas >= 2 || geral.aborted) return;
      abertas++;
      const controle = new AbortController();
      controles.push(controle);
      geral.addEventListener("abort", () => controle.abort(), { once: true });
      const inicio = Date.now();

      buscarSeguindoRedirects(url, controle.signal).then(
        ({ resposta, urlFinal }) => {
          if (terminou) {
            controle.abort();
            return;
          }
          encerrar();
          for (const outro of controles) if (outro !== controle) outro.abort();
          resolve({ resposta, urlFinal, inicio });
        },
        (e) => {
          falhas++;
          if (terminou) return;
          if (falhaDefinitiva(e)) {
            encerrar();
            for (const outro of controles) outro.abort();
            reject(e);
            return;
          }
          // Falhou rápido e ainda cabe outra: não espera o relógio.
          if (abertas < 2 && !geral.aborted) {
            clearTimeout(reserva);
            abrir();
            return;
          }
          if (falhas >= abertas) {
            encerrar();
            reject(e);
          }
        },
      );
    };

    const reserva = setTimeout(abrir, SEGUNDA_CONEXAO_MS);
    abrir();
  });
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

/// ══════════════════════════════════════════════════════════════
///  COM WWW E SEM WWW
/// ══════════════════════════════════════════════════════════════
///
///  O endereço do site vem de quem preencheu o mapa, e o "www." às vezes
///  sobra ou falta. Se só uma das duas formas existe, o site de verdade
///  está de pé, e dizer ao dono que "o endereço não é encontrado" é a
///  resposta "tá mal informado" de novo. Então, antes de concluir que o
///  domínio não existe, a outra forma também é testada.
export function enderecoAlternativo(site: string): string | null {
  const url = normalizarUrl(site);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  // Endereço IP não tem forma com e sem www.
  if (host.includes(":") || /^[\d.]+$/.test(host)) return null;
  const outro = host.startsWith("www.") ? host.slice(4) : `www.${host}`;
  if (!outro.includes(".")) return null;
  url.hostname = outro;
  return url.href;
}

/// O mesmo endereço pelo http, para quando o certificado do https falha.
export function comoHttp(site: string): string | null {
  const url = normalizarUrl(site);
  if (!url || url.protocol !== "https:") return null;
  url.protocol = "http:";
  return url.href;
}

/// ══════════════════════════════════════════════════════════════
///  PROTEÇÃO CONTRA ROBÔ NÃO É SITE FORA DO AR
/// ══════════════════════════════════════════════════════════════
///
///  Site atrás de Cloudflare (a Banana Verde é um) pode responder ao
///  programa com a página "Just a moment..." e o código 403 ou 503, e abrir
///  normalmente para uma pessoa. O mesmo vale para o 429 de "visitas
///  demais". Nesses casos o programa não sabe se o site está bom ou ruim, e
///  não pode dizer nenhum dos dois.
export function barradoPorProtecao(
  resposta: { status: number; headers: Headers },
  html: string,
): boolean {
  if (resposta.status === 429) return true;
  if (resposta.headers.get("cf-mitigated")) return true;
  if (resposta.status !== 403 && resposta.status !== 503) return false;
  return /challenge-platform|cf-chl-|cf_chl_|just a moment|attention required|captcha|access denied|ddos-guard|sucuri/i.test(
    html,
  );
}

export async function diagnosticarSite(
  placeId: string,
  site: string,
  limiteMs: number = TIMEOUT_MS,
): Promise<ResultadoDiagnostico> {
  const primeiro = await diagnosticarEndereco(placeId, site, limiteMs);

  // Certificado que a pessoa também vê como erro: se o site abre pelo
  // http, é isso que ela encontra, com "Não seguro" na barra. O certificado
  // sem a cadeia completa fica de fora, porque no Chrome o https abre bem.
  if (primeiro.diagnostico.erro === ERRO_CERTIFICADO) {
    const semTls = comoHttp(site);
    if (semTls) {
      const pelaHttp = await diagnosticarEndereco(placeId, semTls, limiteMs);
      if (pelaHttp.diagnostico.alcancavel) return pelaHttp;
    }
    return primeiro;
  }

  if (primeiro.diagnostico.erro !== ERRO_DOMINIO) return primeiro;

  const alternativo = enderecoAlternativo(site);
  if (!alternativo) return primeiro;
  const segundo = await diagnosticarEndereco(placeId, alternativo, limiteMs);
  // A outra forma existe: o domínio está vivo, e o que vale é o que ela
  // mostrou, mesmo que seja erro de servidor.
  return segundo.diagnostico.erro === ERRO_DOMINIO ? primeiro : segundo;
}

/// ══════════════════════════════════════════════════════════════
///  UMA MEDIÇÃO SÓ NÃO PROVA LENTIDÃO
/// ══════════════════════════════════════════════════════════════
///
///  Em 24/09/2026 o Instituto Zétola deu 3.068 ms numa leitura e 1.317 ms
///  na seguinte, no mesmo minuto. A primeira visita pega o servidor frio,
///  a hospedagem compartilhada ocupada, a conexão que tropeçou. E quem
///  recebe "o site de vocês demora para abrir" vai abrir o próprio site
///  para conferir, já com o servidor quente.
///
///  Por isso a lentidão só fica registrada quando se repete: se a primeira
///  leitura passa do limite, o site é lido de novo e vale o MENOR dos dois
///  tempos. Site rápido não paga nada a mais; site lento de verdade
///  continua lento na segunda.
async function medirDeNovo(url: URL, sinal: AbortSignal): Promise<number | null> {
  const inicio = Date.now();
  try {
    const { resposta } = await buscarSeguindoRedirects(url, sinal);
    if (!resposta.ok) {
      await resposta.body?.cancel().catch(() => {});
      return null;
    }
    await lerLimitado(resposta);
    return Date.now() - inicio;
  } catch {
    return null;
  }
}

async function diagnosticarEndereco(
  placeId: string,
  site: string,
  limiteMs: number,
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
  const timer = setTimeout(() => controller.abort(), limiteMs);
  const inicio = Date.now();

  try {
    const chegada = await buscarComReserva(url, controller.signal);
    const { resposta, urlFinal } = chegada;
    const html = await lerLimitado(resposta);
    let tempo = Date.now() - chegada.inicio;
    if (resposta.ok && tempo > LENTO_MS) {
      const outra = await medirDeNovo(url, controller.signal);
      if (outra !== null) tempo = Math.min(tempo, outra);
    }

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
        erro: resposta.ok
          ? undefined
          : barradoPorProtecao(resposta, html)
            ? ERRO_BLOQUEIO
            : `HTTP ${resposta.status}`,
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
    const certificado = erroDeCertificado(e);
    if (e instanceof DominioInexistente) {
      motivo = e.message;
    } else if (certificado) {
      motivo = certificado === "visivel" ? ERRO_CERTIFICADO : ERRO_CADEIA;
    } else if (e instanceof Error) {
      if (e.name === "AbortError") motivo = "Tempo esgotado";
      else if (
        e.message.includes("público") ||
        e.message.includes("Redirecionamento") ||
        e.message.includes("DNS")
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
  /// O que dá para afirmar olhando o código da página. Ver `SinaisSite`.
  sinais: SinaisSite;
  /// Serviços, produtos ou pratos que o site lista, lidos da página de
  /// serviços, produtos ou cardápio quando ela existe.
  ofertas: string[];
  /// O caminho de onde as ofertas foram lidas ("/servicos").
  paginaOfertas: string | null;
  /// Quanto a página inicial levou para chegar NESTA leitura. É a segunda
  /// medição do tempo: uma medição só varia demais para virar afirmação
  /// (o mesmo site deu 3,1 s e 1,3 s em duas leituras seguidas).
  tempoMs?: number | null;
};

/// ══════════════════════════════════════════════════════════════
///  O QUE A PÁGINA MOSTRA SEM QUE NINGUÉM PRECISE OPINAR
/// ══════════════════════════════════════════════════════════════
///
///  As 32 mensagens que saíram até 23/09/2026 caíam quase todas na mesma
///  frase ("um site pensado para apresentar melhor essa identidade pode
///  reforçar a credibilidade"), porque o site abria e o analista não via
///  problema nenhum. Não era falta de problema: era falta de olhar.
///
///  Cada campo aqui é uma observação que o dono confere em dez segundos:
///  o ano no rodapé, o título que aparece no Google, a página que diz
///  "em construção". Nada de opinião sobre beleza.
export type SinaisSite = {
  /// Maior ano escrito junto de "©", "copyright" ou "todos os direitos".
  anoRodape: number | null;
  /// A página se declara em construção, em manutenção ou à venda.
  emConstrucao: boolean;
  /// Título genérico ("Home", "Início"), que é o que aparece no Google.
  tituloGenerico: string | null;
  /// A descrição que aparece no Google é o texto padrão da plataforma.
  descricaoPadrao: boolean;
  /// Existe um toque para ligar (link "tel:").
  temLinkTelefone: boolean;
  /// Existe um link de WhatsApp.
  temLinkWhatsapp: boolean;
  /// A página chegou com texto suficiente para afirmar AUSÊNCIAS. Site
  /// montado por script chega quase vazio, e dizer "não tem botão de
  /// WhatsApp" sobre ele seria inventar.
  textoSuficiente: boolean;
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
  copy: "©",
  reg: "®",
  rsaquo: "›",
  lsaquo: "‹",
  raquo: "»",
  laquo: "«",
  bull: "•",
  middot: "·",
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

/// Script, estilo, SVG e comentário: texto que não é conteúdo.
function semCodigo(bruto: string): string {
  return bruto
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ");
}

function semAcentoMinusculo(t: string): string {
  return t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/// Títulos que não dizem nada a quem vê o resultado no Google.
const TITULO_GENERICO =
  /^(home|home ?page|inicio|pagina inicial|inicial|bem[- ]?vindos?|welcome|site|meu site|novo site|untitled|sem titulo|index|default|document|nova pagina|pagina)$/;

/// A frase que a plataforma escreve sozinha quando ninguém preencheu.
const DESCRICAO_PADRAO =
  /just another wordpress site|apenas mais um site wordpress|outro site wordpress|my wordpress blog|meu blog wordpress|site criado com (o )?wix|built with wix|made with (wix|squarespace|carrd|webflow)/;

const EM_CONSTRUCAO =
  /\b(em construcao|site em manutencao|pagina em manutencao|em manutencao no momento|novo site em breve|nosso site (esta )?em breve|coming soon|under construction|website coming soon|dominio (esta )?a venda|this domain (is|may be) for sale|buy this domain|parked free|domain parking)\b/;

/// ══════════════════════════════════════════════════════════════
///  OS SINAIS, NA ORDEM EM QUE A PÁGINA CHEGA
/// ══════════════════════════════════════════════════════════════
///
///  `bruto` é o HTML inteiro, com script: os links de WhatsApp e de
///  telefone às vezes estão dentro do widget. `html` já veio sem código, e
///  é dele que sai o texto que uma pessoa leria.
export function lerSinais(
  bruto: string,
  html: string,
  titulo: string | null,
  descricao: string | null,
): SinaisSite {
  const texto = soTexto(html);
  const plano = semAcentoMinusculo(texto);

  // O ano do rodapé: o maior ano escrito perto do símbolo de copyright.
  // "© 2015-2026" conta como 2026, porque alguém atualizou.
  const anoAtual = Number(
    new Intl.DateTimeFormat("en", {
      year: "numeric",
      timeZone: "America/Sao_Paulo",
    }).format(new Date()),
  );
  let anoRodape: number | null = null;
  for (const m of plano.matchAll(/©|\(c\)|copyright|todos os direitos/g)) {
    const janela = plano.slice(Math.max(0, (m.index ?? 0) - 40), (m.index ?? 0) + 80);
    for (const a of janela.matchAll(/\b(199\d|20[0-4]\d)\b/g)) {
      const ano = Number(a[1]);
      if (ano <= anoAtual && (anoRodape === null || ano > anoRodape)) {
        anoRodape = ano;
      }
    }
  }

  const tituloPlano = titulo
    ? semAcentoMinusculo(titulo).replace(/[^a-z0-9 -]/g, "").trim()
    : "";

  return {
    anoRodape,
    emConstrucao: EM_CONSTRUCAO.test(plano),
    tituloGenerico: TITULO_GENERICO.test(tituloPlano) ? titulo : null,
    descricaoPadrao: descricao
      ? DESCRICAO_PADRAO.test(semAcentoMinusculo(descricao))
      : false,
    temLinkTelefone: /href\s*=\s*["']?tel:/i.test(bruto),
    temLinkWhatsapp:
      /wa\.me\/|api\.whatsapp\.com|whatsapp:\/\/|web\.whatsapp\.com\/send/i.test(
        bruto,
      ),
    textoSuficiente: texto.length >= 800,
  };
}

/// ══════════════════════════════════════════════════════════════
///  O QUE O NEGÓCIO VENDE, LIDO DA PÁGINA QUE LISTA ISSO
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele em 23/09/2026: "análise de cardápio, produtos e serviços
///  quando aplicável". A página inicial diz quem a empresa é; a de
///  serviços diz o que ela faz, e é dali que sai a observação que nenhum
///  modelo pronto tem: "vi que vocês fazem lente de contato dental".
///
///  Uma página só, a primeira do menu com nome de serviço, produto ou
///  cardápio, no mesmo domínio, pelo mesmo caminho seguro do diagnóstico.
const LINK_DE_OFERTAS =
  /servi[cç]os?|tratamentos?|especialidades?|procedimentos?|produtos?|card[aá]pio|nossos trabalhos|o que fazemos|solu[cç][oõ]es|exames|cursos|modalidades|planos|portf[oó]lio/i;

/// Palavras de navegação e de botão, que aparecem como item de lista sem
/// dizer nada sobre o que se vende.
const ITEM_DE_NAVEGACAO =
  /^(home|inicio|sobre|sobre nos|quem somos|a empresa|empresa|contato|contatos|blog|noticias|servicos|nossos servicos|produtos|galeria|fotos|depoimentos|equipe|nossa equipe|agende|agendar|agende (ja|agora|sua consulta)|saiba mais|ver mais|leia mais|clique aqui|voltar|proximo|anterior|enviar|buscar|menu|fechar|abrir|ver todos|todos|localizacao|endereco|telefone|e-?mail|faq|perguntas frequentes|politica de privacidade|termos de uso|trabalhe conosco|orcamento|solicite (um )?orcamento|comprar|adicionar ao carrinho|carrinho|minha conta|entrar|cadastre-se|compartilhe|siga-nos|redes sociais)$/;

/// Título de seção que não é um serviço: "Procedimentos oferecidos",
/// "Conheça nosso cardápio", "Onde estamos".
const TITULO_DE_SECAO =
  /^(procedimentos( oferecidos)?|servicos( oferecidos)?|nossos (servicos|tratamentos|produtos|procedimentos)|tratamentos|especialidades|produtos|tecnologias|categorias|destaques|mais vendidos|lancamentos|novidades|onde estamos|como chegar|horario( de atendimento| de funcionamento)?|como comprar|meu pedido|videos|conheca .*|veja .*|confira .*|saiba .*|fale .*|entre em contato.*|atendimento.*|area (do )?(aluno|paciente|cliente)|nossa historia|missao|visao|valores)$/;

/// Um item de catálogo é curto e nominal. Pergunta é artigo, lista
/// aninhada chega com ":" e ",", e preço e referência são de loja.
function pareceOferta(texto: string, plano: string): boolean {
  if (texto.endsWith("?")) return false;
  if (/\s[:,]\s|R\$|\bref\.|@|\d{3,}/i.test(texto)) return false;
  // "Dra. Hellen Pontes Klug": é a equipe, não o que se vende.
  if (/^(dr|dra|prof|profa)\.?\s/i.test(texto)) return false;
  if (texto.split(/\s+/).length > 6) return false;
  if (TITULO_DE_SECAO.test(plano)) return false;
  return true;
}

async function lerOfertas(
  base: URL,
  html: string,
  titulo: string | null,
): Promise<{ ofertas: string[]; pagina: string | null }> {
  const vazio = { ofertas: [], pagina: null };

  // ═══ QUAL LINK ═══
  // O primeiro link que casava levou, na "Clínica ALOL", a um artigo sobre
  // tratamento de canal (a palavra estava no endereço), e as "ofertas"
  // saíram como as perguntas do artigo. Agora cada candidato ganha
  // pontos: o TEXTO do menu dizer "serviços" vale mais que o endereço, e
  // página de primeiro nível ("/servicos") vale mais que página funda.
  let alvo: URL | null = null;
  let melhor = 0;
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const texto = soTexto(m[2]);
    const href = m[1];
    if (/^(mailto|tel|javascript|whatsapp):/i.test(href)) continue;
    if (texto.length > 40) continue;
    const peloTexto = LINK_DE_OFERTAS.test(texto);
    const peloEndereco = LINK_DE_OFERTAS.test(href);
    if (!peloTexto && !peloEndereco) continue;
    try {
      const candidato = new URL(href, base);
      const mesmoSite =
        candidato.hostname.replace(/^www\./, "") ===
        base.hostname.replace(/^www\./, "");
      if (!mesmoSite) continue;
      if (candidato.pathname === base.pathname) continue;
      const niveis = candidato.pathname.split("/").filter(Boolean).length;
      const pontos =
        (peloTexto ? 3 : 0) +
        (peloEndereco ? 1 : 0) +
        (niveis <= 1 ? 2 : 0) +
        // Um endereço longo cheio de hífens é artigo, não catálogo.
        (candidato.pathname.split("-").length > 3 ? -3 : 0);
      if (pontos > melhor) {
        melhor = pontos;
        alvo = candidato;
      }
    } catch {
      continue;
    }
  }
  if (!alvo || melhor < 2) return vazio;

  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), 4_000);
  try {
    const { resposta } = await buscarSeguindoRedirects(alvo, controle.signal);
    if (!resposta.ok) return vazio;
    const pagina = semCodigo(await lerLimitado(resposta))
      // Menu, cabeçalho e rodapé repetem a navegação do site inteiro.
      .replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, " ");

    const tituloPlano = titulo ? semAcentoMinusculo(titulo) : "";
    const vistos = new Set<string>();
    const ofertas: string[] = [];
    for (const m of pagina.matchAll(/<(h2|h3|h4|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
      const t = soTexto(m[2])
        .replace(/^[\s›»•·>\-–—*]+/, "")
        .replace(/[:.;,]+$/, "")
        .trim();
      if (t.length < 3 || t.length > 60) continue;
      if (!/\p{L}{3}/u.test(t)) continue;
      const plano = semAcentoMinusculo(t);
      if (ITEM_DE_NAVEGACAO.test(plano) || RUIDO.test(t)) continue;
      if (!pareceOferta(t, plano)) continue;
      if (tituloPlano && tituloPlano.includes(plano)) continue;
      if (vistos.has(plano)) continue;
      vistos.add(plano);
      ofertas.push(t);
      if (ofertas.length >= 10) break;
    }
    // Menos de dois itens é mais provável que seja ruído do que catálogo.
    return ofertas.length >= 2
      ? { ofertas, pagina: alvo.pathname }
      : vazio;
  } catch {
    return vazio;
  } finally {
    clearTimeout(relogio);
  }
}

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
  let endereco = site;
  let trocou = false;
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const achado = await lerPerfilUmaVez(endereco, 5_000);
    if (achado === "sem_dominio" || achado === "sem_tls") {
      // Repetir não adianta. A forma com ou sem "www." (ver
      // `enderecoAlternativo`) ou o http, no certificado inválido, pode abrir.
      const outro =
        achado === "sem_dominio" ? enderecoAlternativo(site) : comoHttp(site);
      if (!outro || trocou) return null;
      endereco = outro;
      trocou = true;
      continue;
    }
    if (achado !== undefined) return achado;
  }
  return null;
}

/// Devolve o perfil, `null` quando o site respondeu mas não tem o que ler
/// (não adianta tentar de novo), `"sem_dominio"` quando o endereço não
/// existe, `"sem_tls"` quando o certificado é inválido, ou `undefined`
/// quando a conexão falhou e vale uma segunda tentativa.
async function lerPerfilUmaVez(
  site: string,
  limiteMs: number,
): Promise<PerfilSite | null | undefined | "sem_dominio" | "sem_tls"> {
  const url = normalizarUrl(site);
  if (!url) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), limiteMs);

  const inicio = Date.now();
  try {
    const { resposta, urlFinal } = await buscarSeguindoRedirects(
      url,
      controller.signal,
    );
    if (!resposta.ok) return null;

    const bruto = await lerLimitado(resposta);
    if (!bruto) return null;
    // Mesma regra do diagnóstico ("UMA MEDIÇÃO SÓ NÃO PROVA LENTIDÃO"). Em
    // 24/09/2026 a Marco Polo Surf levou mais de 3 s nesta leitura e 0,25 s
    // em todas as seguintes: servidor que dorme e acorda na primeira visita.
    // O dono confere com o servidor acordado, então só vale o que continua
    // lento na leitura seguinte.
    let tempoMs = Date.now() - inicio;
    if (tempoMs > LENTO_MS) {
      const outra = await medirDeNovo(url, controller.signal);
      if (outra !== null) tempoMs = Math.min(tempoMs, outra);
    }

    // Script, estilo e comentário carregam texto que não é conteúdo.
    const html = semCodigo(bruto);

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

    // "Instituto Zétola Odontologia |": separador sobrando no fim.
    const tituloLimpo = titulo
      ? soTexto(titulo[1]).replace(/[\s|–—:·-]+$/, "")
      : null;
    const sinais = lerSinais(bruto, html, tituloLimpo, descricao);

    // A página de serviços só vale o tempo quando a inicial respondeu com
    // conteúdo: ela custa uma requisição a mais, e o relógio do usuário
    // está correndo na tela.
    const { ofertas, pagina } =
      sinais.textoSuficiente || secoes.length > 0
        ? await lerOfertas(urlFinal, html, tituloLimpo)
        : { ofertas: [], pagina: null };

    const perfil: PerfilSite = {
      titulo: tituloLimpo && tituloLimpo.length >= 3 ? tituloLimpo : null,
      descricao: descricao && descricao.length >= 15 ? descricao : null,
      secoes,
      trechos,
      sinais,
      ofertas,
      paginaOfertas: pagina,
      tempoMs,
    };

    // Página sem nada legível (site feito só de imagem, ou que carrega tudo
    // por script) não serve de base: melhor nenhum perfil que um vazio. A
    // página "em construção" é exceção: dizer isso é o que importa nela.
    const temAlgo =
      perfil.titulo ||
      perfil.descricao ||
      secoes.length > 0 ||
      trechos.length > 0 ||
      sinais.emConstrucao;
    return temAlgo ? perfil : null;
  } catch (e) {
    if (e instanceof DominioInexistente) return "sem_dominio";
    if (erroDeCertificado(e) === "visivel") return "sem_tls";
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

/// Só o HTML da página inicial, pelo mesmo caminho seguro do diagnóstico
/// (host público revalidado a cada redirecionamento, corpo limitado). Usado
/// para achar o CNPJ que a empresa publica no rodapé. Nulo em qualquer falha.
export async function lerHtmlDoSite(
  site: string,
  limiteMs = 6_000,
): Promise<string | null> {
  const url = normalizarUrl(site);
  if (!url) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), limiteMs);
  try {
    const { resposta } = await buscarSeguindoRedirects(url, controller.signal);
    if (!resposta.ok) return null;
    return await lerLimitado(resposta);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
