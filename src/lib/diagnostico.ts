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
