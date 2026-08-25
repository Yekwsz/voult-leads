import type { Negocio } from "./tipos";

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";

/// ══════════════════════════════════════════════════════════════
///  O FIELD MASK É A CONTA DO MÊS
/// ══════════════════════════════════════════════════════════════
///
///  O Google cobra o Text Search pela FAIXA do campo mais caro que você
///  pede. Não é por chamada nem por resultado — é pelo campo.
///
///    Essentials (só place_id) ....... ilimitado, grátis
///    Pro (nome, endereço, telefone,
///         site) ..................... 5.000 grátis/mês, US$32 / 1.000
///    Enterprise + Atmosphere
///         (+ nota e nº avaliações) .. 1.000 grátis/mês, US$40 / 1.000
///
///  Ou seja: pedir `rating` e `userRatingCount` custa 25% mais caro E
///  derruba a cota gratuita a um quinto. Duas linhas no field mask
///  valendo 4.000 buscas por mês.
///
///  Padrão: Pro. A nota do Google é bom sinal de qualidade do lead, mas
///  não é o que decide a abordagem — o diagnóstico do site é. Quem quiser
///  a nota liga PLACES_INCLUIR_NOTA=true e aceita a conta.
///
///  Conferir antes de mudar:
///  https://developers.google.com/maps/billing-and-pricing/pricing
const CAMPOS_PRO = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.websiteUri",
  "places.addressComponents",
  "nextPageToken",
];

const CAMPOS_ATMOSFERA = ["places.rating", "places.userRatingCount"];

function camposDaRequisicao(): string {
  const incluirNota = process.env.PLACES_INCLUIR_NOTA === "true";
  return (incluirNota ? [...CAMPOS_PRO, ...CAMPOS_ATMOSFERA] : CAMPOS_PRO).join(
    ",",
  );
}

type ComponenteEndereco = {
  longText: string;
  shortText: string;
  types: string[];
};

type PlaceBruto = {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  rating?: number;
  userRatingCount?: number;
  addressComponents?: ComponenteEndereco[];
};

function extrair(
  componentes: ComponenteEndereco[] | undefined,
  tipo: string,
  curto = false,
): string {
  const achado = componentes?.find((c) => c.types.includes(tipo));
  if (!achado) return "";
  return curto ? achado.shortText : achado.longText;
}

export class PlacesSemChave extends Error {
  constructor() {
    super("GOOGLE_PLACES_API_KEY não está configurada");
  }
}

export type ResultadoBusca = {
  negocios: Negocio[];
  proximaPagina: string | null;
};

export async function buscarNegocios(
  categoria: string,
  cidade: string,
  pageToken?: string,
): Promise<ResultadoBusca> {
  const chave = process.env.GOOGLE_PLACES_API_KEY;
  if (!chave) throw new PlacesSemChave();

  const resposta = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": chave,
      "X-Goog-FieldMask": camposDaRequisicao(),
    },
    body: JSON.stringify({
      textQuery: `${categoria} em ${cidade}`,
      languageCode: "pt-BR",
      regionCode: "BR",
      pageSize: 20,
      ...(pageToken ? { pageToken } : {}),
    }),
  });

  if (!resposta.ok) {
    const detalhe = await resposta.text();
    throw new Error(
      `Places API respondeu ${resposta.status}: ${detalhe.slice(0, 300)}`,
    );
  }

  const dados = (await resposta.json()) as {
    places?: PlaceBruto[];
    nextPageToken?: string;
  };

  const negocios: Negocio[] = (dados.places ?? []).map((p) => ({
    placeId: p.id,
    nome: p.displayName?.text ?? "Sem nome",
    endereco: p.formattedAddress ?? "",
    cidade:
      extrair(p.addressComponents, "administrative_area_level_2") ||
      extrair(p.addressComponents, "locality") ||
      cidade,
    uf: extrair(p.addressComponents, "administrative_area_level_1", true),
    telefone: p.nationalPhoneNumber ?? null,
    site: p.websiteUri ?? null,
    // A Places API não devolve redes sociais. O @ entra depois, extraído
    // do site do próprio negócio — ver src/lib/instagram.ts.
    instagram: null,
    email: null,
    nota: p.rating ?? null,
    totalAvaliacoes: p.userRatingCount ?? null,
    categoria,
  }));

  return { negocios, proximaPagina: dados.nextPageToken ?? null };
}
