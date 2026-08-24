/// ══════════════════════════════════════════════════════════════
///  COMO O @ DE UM LEAD É DESCOBERTO
/// ══════════════════════════════════════════════════════════════
///
///  Nenhuma API do Instagram permite procurar o perfil de um terceiro.
///  A Instagram API with Instagram Login devolve apenas dados da conta
///  que autorizou o aplicativo — a SUA. E a Places API do Google não
///  traz redes sociais.
///
///  A via legítima é a que sobra: o próprio negócio publica o link do
///  Instagram no site dele. Ler esse link do HTML é usar informação que
///  ele mesmo tornou pública, no site dele, para ser encontrada.
///
///  Consequência aceita: lead sem site fica sem Instagram. Preencher
///  isso com chute seria inventar dado — que é exatamente o que não
///  pode acontecer numa lista que vira mensagem para gente real.

/// Caminhos do próprio Instagram que não são perfil de ninguém.
const RESERVADOS = new Set([
  "p",
  "reel",
  "reels",
  "tv",
  "stories",
  "explore",
  "accounts",
  "about",
  "developer",
  "legal",
  "privacy",
  "terms",
  "directory",
  "direct",
  "challenge",
  "session",
  "web",
  "graphql",
  "oauth",
  "sharer",
]);

const PADRAO =
  /(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?:#!\/)?([A-Za-z0-9._]{1,30})(?:\/)?/gi;

function ehUsernamePlausivel(bruto: string): boolean {
  const u = bruto.toLowerCase();
  if (RESERVADOS.has(u)) return false;
  if (u.length < 2) return false;
  // Username do Instagram não termina em ponto nem tem pontos seguidos.
  if (u.startsWith(".") || u.endsWith(".") || u.includes("..")) return false;
  // Sequência só de dígitos costuma ser id de post, não perfil.
  if (/^\d+$/.test(u)) return false;
  return true;
}

/// Devolve o @ mais provável do negócio a partir do HTML do site dele.
/// Escolhe o username que mais aparece — links de rodapé e cabeçalho
/// repetem o perfil oficial, enquanto menções soltas aparecem uma vez.
export function extrairInstagram(html: string): string | null {
  const contagem = new Map<string, number>();

  for (const achado of html.matchAll(PADRAO)) {
    const bruto = achado[1];
    if (!bruto || !ehUsernamePlausivel(bruto)) continue;
    const u = bruto.toLowerCase();
    contagem.set(u, (contagem.get(u) ?? 0) + 1);
  }

  if (contagem.size === 0) return null;

  let melhor: string | null = null;
  let maior = 0;
  for (const [usuario, vezes] of contagem) {
    if (vezes > maior) {
      melhor = usuario;
      maior = vezes;
    }
  }
  return melhor;
}

/// Normaliza o que o usuário digitar: aceita "@nome", "nome",
/// "instagram.com/nome" e a URL completa.
export function normalizarUsername(bruto: string): string | null {
  const limpo = bruto.trim().replace(/^@/, "");
  if (!limpo) return null;

  const daUrl = /instagram\.com\/([A-Za-z0-9._]{1,30})/i.exec(limpo);
  const candidato = (daUrl ? daUrl[1] : limpo).toLowerCase();

  if (!/^[a-z0-9._]{1,30}$/.test(candidato)) return null;
  if (!ehUsernamePlausivel(candidato)) return null;
  return candidato;
}

/// Abrir o perfil é o que a plataforma permite oficialmente. Não existe
/// link público que abra a caixa de mensagem para um usuário arbitrário:
/// a Instagram Messaging API só responde a quem falou com você primeiro.
export function linkPerfil(username: string): string {
  return `https://www.instagram.com/${encodeURIComponent(username)}/`;
}
