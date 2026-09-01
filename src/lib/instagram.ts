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

/// ══════════════════════════════════════════════════════════════
///  ARQUIVO DE SCRIPT NÃO É PERFIL DE NINGUÉM
/// ══════════════════════════════════════════════════════════════
///
///  Visto na tela dele em 2026-09-01: o "Sami's Petshop & Hotel" saiu com
///  o Instagram `@rsrc.php`. Esse é o nome de um arquivo de script do
///  Facebook, que aparece dentro do HTML de qualquer site com botão de
///  compartilhar, e passava porque tem letras, tem ponto no meio e não
///  termina em ponto.
///
///  Um @ inventado é pior que @ nenhum: vira um botão que abre um perfil
///  inexistente, e apaga da tela a informação de que aquele lead não tem
///  Instagram.
const EXTENSOES =
  /\.(php|js|css|html?|json|xml|aspx|jsp|cgi|png|jpe?g|svg|gif|webp|ico)$/i;

function ehUsernamePlausivel(bruto: string): boolean {
  const u = bruto.toLowerCase();
  if (RESERVADOS.has(u)) return false;
  if (u.length < 2) return false;
  // Username do Instagram não termina em ponto nem tem pontos seguidos.
  if (u.startsWith(".") || u.endsWith(".") || u.includes("..")) return false;
  // Sequência só de dígitos costuma ser id de post, não perfil.
  if (/^\d+$/.test(u)) return false;
  // Nome de arquivo: `rsrc.php`, `logo.png`, `bundle.js`.
  if (EXTENSOES.test(u)) return false;
  return true;
}

/// ══════════════════════════════════════════════════════════════
///  ESTE @ TEM CARA DE SER DESTA EMPRESA?
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele: "@clinicax" para a Clínica X é válido; "@joaopessoal123"
///  não deve ser aceito automaticamente. A conferência possível sem abrir
///  o Instagram é comparar o @ com o nome do negócio.
///
///  Isto NÃO descarta ninguém sozinho, e é de propósito:
///  "@autocarro_oficial" para a "Daldão Automóveis" não tem palavra em
///  comum e provavelmente é legítimo. O resultado entra na pontuação do
///  lead, onde pesa junto com os outros sinais, em vez de decidir sozinho.
export function instagramCombinaComNome(
  username: string,
  nomeDoNegocio: string,
): boolean {
  const limpar = (t: string) =>
    t
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const handle = limpar(username);
  const nome = limpar(nomeDoNegocio);
  if (!handle || !nome) return false;

  // Um contém o outro: "@bembonitamodaebeleza" para "Bem Bonita, Moda e
  // Beleza" é o caso mais comum e o mais confiável.
  if (handle.includes(nome) || nome.includes(handle)) return true;

  // Ou alguma palavra de peso do nome aparece no @. Palavras de quatro
  // letras para baixo dariam falso positivo em qualquer coisa.
  return nomeDoNegocio
    .split(/[^\p{L}\p{N}]+/u)
    .map(limpar)
    .filter((p) => p.length >= 5)
    .some((p) => handle.includes(p));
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
