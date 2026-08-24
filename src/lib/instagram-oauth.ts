/// ══════════════════════════════════════════════════════════════
///  INSTAGRAM API WITH INSTAGRAM LOGIN — o que este fluxo faz
/// ══════════════════════════════════════════════════════════════
///
///  Conecta a conta profissional (business/creator) do PRÓPRIO usuário e
///  lê o @ dela. É o método oficial da Meta e não passa pela senha: o
///  usuário autoriza no site do Instagram e volta com um código.
///
///  O QUE ESTE FLUXO NÃO FAZ, e nenhuma API do Instagram faz:
///  - procurar o perfil de outra empresa;
///  - abrir a caixa de mensagem de alguém que nunca escreveu para você.
///  A Instagram Messaging API só responde dentro de uma conversa que a
///  outra pessoa começou. Por isso o @ dos leads é lido do site deles.
///
///  CONFIGURAÇÃO EXTERNA NECESSÁRIA (nada disso existe sem uma conta Meta):
///  1. App em developers.facebook.com com o produto "Instagram".
///  2. INSTAGRAM_APP_ID e INSTAGRAM_APP_SECRET do painel do app.
///  3. INSTAGRAM_REDIRECT_URI idêntica à cadastrada em "OAuth Redirect URIs"
///     — precisa ser HTTPS, então em desenvolvimento exige um túnel.
///  4. A conta do Instagram precisa ser profissional, não pessoal.

export const AUTORIZAR = "https://www.instagram.com/oauth/authorize";
export const TROCAR_TOKEN = "https://api.instagram.com/oauth/access_token";
export const GRAPH = "https://graph.instagram.com";

/// Permissão mínima para descobrir quem é a conta conectada.
const ESCOPO = "instagram_business_basic";

export type CredenciaisInstagram = {
  appId: string;
  appSecret: string;
  redirectUri: string;
};

export function lerCredenciais(): CredenciaisInstagram | null {
  const appId = process.env.INSTAGRAM_APP_ID;
  const appSecret = process.env.INSTAGRAM_APP_SECRET;
  const redirectUri = process.env.INSTAGRAM_REDIRECT_URI;
  if (!appId || !appSecret || !redirectUri) return null;
  return { appId, appSecret, redirectUri };
}

export function urlDeAutorizacao(
  cred: CredenciaisInstagram,
  state: string,
): string {
  const params = new URLSearchParams({
    client_id: cred.appId,
    redirect_uri: cred.redirectUri,
    response_type: "code",
    scope: ESCOPO,
    state,
  });
  return `${AUTORIZAR}?${params}`;
}

export type ContaInstagram = {
  id: string;
  username: string;
  nome: string | null;
};

export async function trocarCodigoPorToken(
  cred: CredenciaisInstagram,
  code: string,
): Promise<string> {
  const corpo = new URLSearchParams({
    client_id: cred.appId,
    client_secret: cred.appSecret,
    grant_type: "authorization_code",
    redirect_uri: cred.redirectUri,
    code,
  });

  const resposta = await fetch(TROCAR_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: corpo,
  });

  if (!resposta.ok) {
    throw new Error(
      `A Meta recusou a troca do código (HTTP ${resposta.status}).`,
    );
  }

  const dados = (await resposta.json()) as { access_token?: string };
  if (!dados.access_token)
    throw new Error("A Meta não devolveu token de acesso.");
  return dados.access_token;
}

export async function lerConta(token: string): Promise<ContaInstagram> {
  const url = `${GRAPH}/me?fields=id,username,name&access_token=${encodeURIComponent(token)}`;
  const resposta = await fetch(url);
  if (!resposta.ok)
    throw new Error(`Não foi possível ler a conta (HTTP ${resposta.status}).`);

  const dados = (await resposta.json()) as {
    id?: string;
    username?: string;
    name?: string;
  };
  if (!dados.id || !dados.username)
    throw new Error("Resposta da Meta sem id ou username.");
  return { id: dados.id, username: dados.username, nome: dados.name ?? null };
}
