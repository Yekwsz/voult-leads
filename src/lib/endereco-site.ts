/// ══════════════════════════════════════════════════════════════
///  O QUE O ENDEREÇO DO SITE JÁ DIZ, ANTES DE ABRIR A PÁGINA
/// ══════════════════════════════════════════════════════════════
///
///  Olhando os 120 sites gravados no banco dele em 23/09/2026, o campo
///  "site" nem sempre era um site da empresa:
///
///    negocio.site / business.site   o site gratuito do Google, que o
///                                   Google desativou em 2024. O
///                                   "Venturini Advogados" recebeu uma
///                                   mensagem dizendo que o site "não
///                                   abriu", e o motivo era esse.
///    moishele.wixsite.com           site no endereço gratuito do Wix
///    costuraajus-...manus.space     página gerada por IA, sem domínio
///    autocarro.com.br/daldao        página dentro de um portal de carros
///    crossfit.com/gym/14409/...     página de unidade no site da rede
///    progepe.ufpr.br/...            setor de uma universidade federal
///    oablondrina.org.br             a OAB
///
///  Cada um pede uma leitura diferente. O endereço gratuito é o argumento
///  mais concreto que existe para um site novo, e a instituição nem é
///  lead. Tudo isso se sabe só pelo endereço, sem abrir nada.

export type TipoEnderecoSite =
  /// Domínio da própria empresa. O caso normal.
  | "proprio"
  /// negocio.site e business.site: desativados pelo Google em 2024.
  | "google_desativado"
  /// Subdomínio de construtor gratuito ou página de links.
  | "gratuito"
  /// Página do negócio dentro de outra plataforma (iFood, Doctoralia,
  /// portal de carros, Airbnb).
  | "plataforma"
  /// Página de unidade dentro do site de uma rede ou franquia.
  | "franquia"
  /// Órgão público, universidade, entidade de classe.
  | "institucional";

export type EnderecoSite = {
  tipo: TipoEnderecoSite;
  /// Nome da plataforma, para a frase: "Wix", "iFood", "Google".
  plataforma: string | null;
  /// Host sem "www.", para mostrar e comparar.
  host: string;
};

const GRATUITOS: readonly [RegExp, string][] = [
  [/\.wixsite\.com$/, "Wix"],
  [/\.(wixstudio\.io|editorx\.io)$/, "Wix"],
  [/\.webnode\.(page|com|com\.br)$/, "Webnode"],
  [/^sites\.google\.com$/, "Google Sites"],
  [/\.blogspot\.com(\.br)?$/, "Blogger"],
  [/\.wordpress\.com$/, "WordPress.com"],
  [/\.weebly\.com$/, "Weebly"],
  [/\.(jimdosite|jimdofree|jimdo)\.com$/, "Jimdo"],
  [/\.site123\.me$/, "Site123"],
  [/\.carrd\.co$/, "Carrd"],
  [/\.godaddysites\.com$/, "GoDaddy"],
  [/\.ueniweb\.com$/, "Ueni"],
  [/\.squarespace\.com$/, "Squarespace"],
  [/\.manus\.space$/, "Manus"],
  [/\.lovable\.app$/, "Lovable"],
  [/\.vercel\.app$/, "Vercel"],
  [/\.netlify\.app$/, "Netlify"],
  [/\.github\.io$/, "GitHub"],
  [/\.webflow\.io$/, "Webflow"],
  [/\.framer\.(website|ai|app)$/, "Framer"],
  [/(^|\.)my\.canva\.site$/, "Canva"],
  [/\.tilda\.ws$/, "Tilda"],
  [/\.(mystrikingly|strikingly)\.com$/, "Strikingly"],
  [/\.yolasite\.com$/, "Yola"],
  [/\.notion\.site$/, "Notion"],
  [/\.glide\.page$/, "Glide"],
  [/\.bubbleapps\.io$/, "Bubble"],
  [/\.webador\.com(\.br)?$/, "Webador"],
  [/\.lojavirtualnuvem\.com\.br$/, "Nuvemshop"],
  [/\.(mercadoshops|lojaintegrada)\.com\.br$/, "loja virtual gratuita"],
  // Páginas de links: não são site, e `ehSiteProprio` já tira as mais
  // conhecidas (Linktree, Beacons). Estas escapavam.
  [/(^|\.)(taplink\.cc|linkme\.bio|lnk\.bio|solo\.to|msha\.ke|campsite\.bio|linklist\.bio|linkr\.bio|bio\.site|linkbio\.co|contate\.me)$/, "página de links"],
];

const PLATAFORMAS: readonly [RegExp, string][] = [
  [/(^|\.)ifood\.com\.br$/, "iFood"],
  [/(^|\.)goomer\.(app|com\.br)$/, "Goomer"],
  [/(^|\.)anota\.ai$/, "Anota AI"],
  [/(^|\.)cardapioweb\.com$/, "Cardápio Web"],
  [/(^|\.)menudino\.com$/, "MenuDino"],
  [/(^|\.)instadelivery\.com\.br$/, "Instadelivery"],
  [/(^|\.)aiqfome\.com$/, "aiqfome"],
  [/(^|\.)deliverymuch\.com\.br$/, "Delivery Much"],
  [/(^|\.)saipos\.com$/, "Saipos"],
  [/(^|\.)doctoralia\.com\.br$/, "Doctoralia"],
  [/(^|\.)boaconsulta\.com$/, "BoaConsulta"],
  [/(^|\.)autocarro\.com\.br$/, "Autocarro"],
  [/(^|\.)webmotors\.com\.br$/, "Webmotors"],
  [/(^|\.)mercadolivre\.com\.br$/, "Mercado Livre"],
  [/(^|\.)olx\.com\.br$/, "OLX"],
  [/(^|\.)airbnb\.com(\.br)?$/, "Airbnb"],
  [/(^|\.)booking\.com$/, "Booking"],
  [/(^|\.)sympla\.com\.br$/, "Sympla"],
  [/(^|\.)getninjas\.com\.br$/, "GetNinjas"],
  [/(^|\.)elo7\.com\.br$/, "Elo7"],
  [/(^|\.)shopee\.com\.br$/, "Shopee"],
  [/^(g\.page|maps\.app\.goo\.gl|goo\.gl)$/, "Google Maps"],
];

/// Domínio de órgão público, universidade ou entidade sem fins lucrativos.
const INSTITUCIONAL =
  /(\.(gov|edu|org|jus|mp|leg|mil)\.br$)|((^|\.)(uf[a-z]{1,6}|unb|usp|unicamp|unesp|utfpr|unipampa|furg|unila|ifrs|ifsc|ifpr|ifsul|ifc|ifsp|ifmg)\.br$)/;

/// Caminho de página de unidade dentro do site de uma rede:
/// "crossfit.com/gym/14409/crossfit-illustris", "pakua.com/school/pantanal".
const CAMINHO_DE_UNIDADE =
  /^\/(gym|gyms|school|schools|unidade|unidades|filial|filiais|franquia|franquias|franqueado|lojas?|studios?|academias?|clinicas?|centros?)\/[^/]+/i;

function hostDe(site: string): { host: string; caminho: string } | null {
  try {
    const url = new URL(/^https?:\/\//i.test(site) ? site : `https://${site}`);
    return {
      host: url.hostname.toLowerCase().replace(/^www\./, ""),
      caminho: url.pathname,
    };
  } catch {
    return null;
  }
}

export function classificarEnderecoSite(site: string | null | undefined): EnderecoSite | null {
  if (!site) return null;
  const partes = hostDe(site.trim());
  if (!partes) return null;
  const { host, caminho } = partes;

  if (/(^|\.)(negocio|business)\.site$/.test(host)) {
    return { tipo: "google_desativado", plataforma: "Google", host };
  }
  if (INSTITUCIONAL.test(host)) {
    return { tipo: "institucional", plataforma: null, host };
  }
  for (const [padrao, nome] of GRATUITOS) {
    if (padrao.test(host)) return { tipo: "gratuito", plataforma: nome, host };
  }
  for (const [padrao, nome] of PLATAFORMAS) {
    if (padrao.test(host)) return { tipo: "plataforma", plataforma: nome, host };
  }
  if (CAMINHO_DE_UNIDADE.test(caminho)) {
    return { tipo: "franquia", plataforma: null, host };
  }
  return { tipo: "proprio", plataforma: null, host };
}

/// A frase curta do que o endereço mostra. Com o endereço, para o dossiê e
/// a tela; sem ele, para o que vai à IA: no teste de 23/09/2026 ela copiou
/// "(moishele.wixsite.com)" com parênteses para dentro da mensagem.
export function fraseDoEndereco(
  e: EnderecoSite,
  comEndereco = true,
): string | null {
  const onde = comEndereco ? `, em ${e.host}` : "";
  switch (e.tipo) {
    case "google_desativado":
      return `O link de site da empresa é do site gratuito do Google${onde}, que o Google desativou em 2024`;
    case "gratuito":
      return e.plataforma === "página de links"
        ? `O link de site da empresa é uma página de links${onde}, e não um site`
        : `O site está num endereço gratuito do ${e.plataforma}${onde}, sem domínio próprio`;
    case "plataforma":
      return `A página que aparece como site é o perfil da empresa dentro do ${e.plataforma}`;
    case "franquia":
      return `O site é uma página de unidade dentro do site de uma rede${onde}`;
    case "institucional":
      return `O site é de uma instituição${onde}`;
    default:
      return null;
  }
}
