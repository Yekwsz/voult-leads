import type { AlvoBusca, CanaisDoLead, CanalId, Lead, Negocio } from "./tipos";
import { classificarTelefone, normalizarTelefone } from "./whatsapp";

/// Monta os canais existentes para um negócio. A chave só aparece quando o
/// canal REALMENTE existe: telefone que não vira número de WhatsApp válido
/// não gera canal, e @ ausente não gera canal. É isso que garante que o
/// card nunca ofereça um botão que não leva a lugar nenhum.
///
/// Telefone fixo era o caso que faltava aqui. Ele passa por
/// `normalizarTelefone` sem problema nenhum, porque é telefone de verdade,
/// e até 2026-08-31 virava canal de WhatsApp: o botão aparecia, o wa.me
/// abria e não havia conta do outro lado. Fixo continua no lead, para
/// ligar, mas não vira canal.
export function montarCanais(
  negocio: Negocio,
  anteriores?: CanaisDoLead,
): CanaisDoLead {
  const canais: CanaisDoLead = {};

  const numero = normalizarTelefone(negocio.telefone);
  if (numero && classificarTelefone(numero) === "celular") {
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
      //
      // O telefone fixo entra pelo mesmo motivo, e passou a precisar de
      // linha própria: desde que fixo deixou de virar canal de WhatsApp,
      // um lead que só tem o fixo não tem canal nenhum e sumiria da
      // lista. Ele é um lead legítimo, dá para ligar, e o card mostra o
      // número dizendo que ali não há WhatsApp.
      return (
        temWhats ||
        temInsta ||
        temEmail ||
        normalizarTelefone(lead.negocio.telefone) !== null
      );
  }
}

/// Um lead já tratado num canal continua intocado no outro — é o que
/// permite abordar por Instagram quem não respondeu no WhatsApp.
export function jaContatado(lead: Lead, canal: CanalId): boolean {
  return (lead.canais[canal]?.status ?? "nao_contatado") !== "nao_contatado";
}

/// ══════════════════════════════════════════════════════════════
///  O MELHOR LEAD PRIMEIRO
/// ══════════════════════════════════════════════════════════════
///
///  Sem ordem, a lista sai como as fontes devolveram, e o melhor contato do
///  dia pode estar na posição 60. "Melhor" aqui não é opinião, é a soma de
///  coisas verificadas:
///
///    não tem site      é exatamente o que se vende, e o argumento já vem
///                      pronto e provado
///    dá para falar     ter WhatsApp é o que separa lead de anotação
///
///  Nota do Google entraria aqui se existisse, mas as fontes gratuitas não
///  devolvem avaliação. Quando o Places voltar, entra como desempate.
export function pontuar(lead: Lead): number {
  let pontos = 0;

  if (!lead.negocio.site) pontos += 4;
  if (lead.canais.whatsapp) pontos += 3;
  if (lead.canais.instagram) pontos += 1;
  if (lead.canais.email) pontos += 1;

  // Site que existe mas está quebrado é quase tão bom quanto não ter site:
  // o dono sabe que tem problema, e dá para provar qual é.
  const d = lead.diagnostico;
  if (d && lead.negocio.site) {
    if (!d.alcancavel) pontos += 3;
    else if ((d.tempoCarregamentoMs ?? 0) > 5000) pontos += 2;
    else if (d.temViewport === false) pontos += 2;
  }

  // Quem já foi abordado sai da frente, sem sumir da lista.
  if (Object.values(lead.canais).some((c) => c.status !== "nao_contatado")) {
    pontos -= 10;
  }

  return pontos;
}

export function ordenarPorPotencial(leads: Lead[]): Lead[] {
  return [...leads].sort((a, b) => {
    const diferenca = pontuar(b) - pontuar(a);
    if (diferenca !== 0) return diferenca;
    // Empate resolvido pelo nome: a mesma busca devolve sempre a mesma
    // ordem, senão a lista dança a cada renderização.
    return a.negocio.nome.localeCompare(b.negocio.nome, "pt-BR");
  });
}
