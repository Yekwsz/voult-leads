import type { AlvoBusca, CanaisDoLead, CanalId, Lead, Negocio } from "./tipos";
import { normalizarTelefone } from "./whatsapp";

/// Monta os canais existentes para um negócio. A chave só aparece quando o
/// canal REALMENTE existe: telefone que não vira número de WhatsApp válido
/// não gera canal, e @ ausente não gera canal. É isso que garante que o
/// card nunca ofereça um botão que não leva a lugar nenhum.
export function montarCanais(
  negocio: Negocio,
  anteriores?: CanaisDoLead,
): CanaisDoLead {
  const canais: CanaisDoLead = {};

  const numero = normalizarTelefone(negocio.telefone);
  if (numero) {
    canais.whatsapp = anteriores?.whatsapp
      ? { ...anteriores.whatsapp, numero }
      : { numero, status: "nao_contatado", contatadoEm: null };
  }

  if (negocio.instagram) {
    canais.instagram = anteriores?.instagram
      ? { ...anteriores.instagram, username: negocio.instagram }
      : {
          username: negocio.instagram,
          status: "nao_contatado",
          contatadoEm: null,
        };
  }

  if (negocio.email) {
    canais.email = anteriores?.email
      ? { ...anteriores.email, endereco: negocio.email }
      : {
          endereco: negocio.email,
          status: "nao_contatado",
          contatadoEm: null,
        };
  }

  return canais;
}

export function canaisDisponiveis(lead: Lead): CanalId[] {
  const lista: CanalId[] = [];
  if (lead.canais.whatsapp) lista.push("whatsapp");
  if (lead.canais.instagram) lista.push("instagram");
  if (lead.canais.email) lista.push("email");
  return lista;
}

/// Filtro do objetivo da busca (seção "Gerar lista"): quem procura leads
/// para abordar por Instagram não quer ver quem só tem telefone.
export function atendeAlvo(lead: Lead, alvo: AlvoBusca): boolean {
  const temWhats = Boolean(lead.canais.whatsapp);
  const temInsta = Boolean(lead.canais.instagram);
  const temEmail = Boolean(lead.canais.email);

  switch (alvo) {
    case "whatsapp":
      return temWhats;
    case "instagram":
      return temInsta;
    case "ambos":
      return temWhats && temInsta;
    case "qualquer":
      // O e-mail entra aqui: sem isso, um lead que só tem e-mail seria
      // encontrado pela busca e sumiria da lista, que é o pior dos mundos.
      return temWhats || temInsta || temEmail;
  }
}

/// Um lead já tratado num canal continua intocado no outro — é o que
/// permite abordar por Instagram quem não respondeu no WhatsApp.
export function jaContatado(lead: Lead, canal: CanalId): boolean {
  return (lead.canais[canal]?.status ?? "nao_contatado") !== "nao_contatado";
}
