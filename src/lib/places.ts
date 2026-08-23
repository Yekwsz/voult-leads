import type { Negocio } from "./tipos";

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";

const CAMPOS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.websiteUri",
  "places.rating",
  "places.userRatingCount",
  "places.addressComponents",
  "nextPageToken",
].join(",");

type ComponenteEndereco = { longText: string; shortText: string; types: string[] };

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

function extrair(componentes: ComponenteEndereco[] | undefined, tipo: string, curto = false): string {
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
      "X-Goog-FieldMask": CAMPOS,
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
    throw new Error(`Places API respondeu ${resposta.status}: ${detalhe.slice(0, 300)}`);
  }

  const dados = (await resposta.json()) as { places?: PlaceBruto[]; nextPageToken?: string };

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
    nota: p.rating ?? null,
    totalAvaliacoes: p.userRatingCount ?? null,
    categoria,
  }));

  return { negocios, proximaPagina: dados.nextPageToken ?? null };
}
