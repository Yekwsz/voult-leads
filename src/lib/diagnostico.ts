import { lookup } from "node:dns/promises";
import type { Diagnostico } from "./tipos";

const TIMEOUT_MS = 12_000;

/// Faixas privadas/reservadas. Sem isso a rota de diagnóstico vira um proxy
/// para a rede interna de quem hospeda (SSRF).
function ehEnderecoPrivado(ip: string): boolean {
  if (ip.includes(":")) {
    const normalizado = ip.toLowerCase();
    return (
      normalizado === "::1" ||
      normalizado.startsWith("fc") ||
      normalizado.startsWith("fd") ||
      normalizado.startsWith("fe80") ||
      normalizado.startsWith("::ffff:")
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
    return enderecos.length > 0 && enderecos.every((e) => !ehEnderecoPrivado(e.address));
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

export async function diagnosticarSite(placeId: string, site: string): Promise<Diagnostico> {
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
  if (!url) return { ...base, erro: "URL inválida" };
  if (!(await hostEhPublico(url.hostname))) {
    return { ...base, erro: "Domínio não resolve para um endereço público" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const inicio = Date.now();

  try {
    const resposta = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        // Medir como o site responde para um celular, que é o cenário que interessa.
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36",
      },
    });
    const html = await resposta.text();
    const tempo = Date.now() - inicio;
    const urlFinal = new URL(resposta.url || url.href);

    return {
      ...base,
      alcancavel: resposta.ok,
      tempoCarregamentoMs: tempo,
      temHttps: urlFinal.protocol === "https:",
      temViewport: /<meta[^>]+name=["']?viewport/i.test(html),
      temTitle: /<title[^>]*>\s*\S/i.test(html),
      temMetaDescription: /<meta[^>]+name=["']?description["']?[^>]+content=["']\s*\S/i.test(html),
      temWhatsapp: /wa\.me|api\.whatsapp\.com|whatsapp:\/\//i.test(html),
      erro: resposta.ok ? undefined : `HTTP ${resposta.status}`,
    };
  } catch (e) {
    const motivo = e instanceof Error && e.name === "AbortError" ? "Tempo esgotado" : "Não respondeu";
    return { ...base, tempoCarregamentoMs: Date.now() - inicio, erro: motivo };
  } finally {
    clearTimeout(timer);
  }
}
