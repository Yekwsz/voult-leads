import { classificarEnderecoSite } from "./endereco-site";
import {
  MOTIVO_LABEL,
  certificadoInvalido,
  detectarMotivo,
  dominioNaoEncontrado,
  leituraBarrada,
  siteNaoAbre,
} from "./motivo";
import type { Diagnostico, Negocio } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  O GANCHO NO CARD
/// ══════════════════════════════════════════════════════════════
///
///  Em 24/09/2026 a lista mostrava "Site fora do ar" para 12 leads cujo
///  domínio nem existia mais, e só um arquivo preparado à mão dizia isso.
///  Ele pediu o app independente de arquivo: o card passa a dizer o gancho
///  que a mensagem vai usar, na mesma ordem em que o analista escolhe a
///  oportunidade (ver `escolherOportunidade` em analista.ts), para ele
///  saber por quem começar sem abrir lead por lead.
///
///  `forte` marca o que é verificável na hora pelo dono: é o que merece a
///  cor de destaque.
export type Gancho = { texto: string; forte: boolean };

export function ganchoDoLead(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
): Gancho {
  if (!negocio.site) {
    return { texto: MOTIVO_LABEL.sem_site, forte: false };
  }
  const endereco = classificarEnderecoSite(negocio.site);
  if (endereco?.tipo === "google_desativado") {
    return { texto: "Site do Google desativado", forte: true };
  }
  if (endereco?.tipo === "gratuito") {
    return {
      texto: `Site em endereço gratuito${endereco.plataforma ? ` (${endereco.plataforma})` : ""}`,
      forte: true,
    };
  }
  if (endereco?.tipo === "plataforma") {
    return {
      texto: `Só página no ${endereco.plataforma ?? "portal"}`,
      forte: true,
    };
  }
  if (dominioNaoEncontrado(diagnostico)) {
    return { texto: "Endereço do site não existe", forte: true };
  }
  if (certificadoInvalido(diagnostico)) {
    return { texto: "Aviso de segurança no site", forte: true };
  }
  if (siteNaoAbre(diagnostico)) {
    return { texto: MOTIVO_LABEL.site_fora_do_ar, forte: true };
  }
  if (leituraBarrada(diagnostico)) {
    return { texto: "Site não pôde ser lido", forte: false };
  }
  const motivo = detectarMotivo(negocio, diagnostico);
  return {
    texto: MOTIVO_LABEL[motivo],
    forte: motivo !== "sem_problema_claro",
  };
}
