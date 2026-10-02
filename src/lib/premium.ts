/// Regras puras da aba Leads Premium, separadas do componente para terem teste.

/// A mensagem tem o lugar do vídeo marcado com [vídeo]: o texto de antes vai
/// primeiro, o vídeo no meio e o fechamento depois, na ordem em que ele manda.
/// Sem a marca, tudo é "antes" e não há fechamento. Desde a versão 2 das
/// mensagens (29/09) elas vão inteiras, e o vídeo segue logo depois.
export function partesDaMensagem(mensagem: string | null) {
  const [antes, depois = ""] = String(mensagem ?? "").split(/\s*\[vídeo\]\s*/);
  return { antes: antes.trim(), depois: depois.trim() };
}

/// Link que abre o WhatsApp do Pietro já na conversa, com o texto escrito.
/// Só dígitos no número: "(51) 99592-3078" ou "+55 51..." viram o mesmo link.
export function linkWhatsPremium(numero: string | null, texto: string) {
  const n = String(numero ?? "").replace(/\D/g, "");
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

/// Retomada (pedido de 02/10): para quem já recebeu a primeira mensagem e não
/// respondeu. Mesma estrutura para todos, variando o nome e o elogio, que é
/// sempre um fato real do lugar (avaliações, equipe, espaço) guardado no banco.
/// Profissional sozinha recebe "você"; clínica com equipe recebe "vocês".
export function mensagemDeRetomada(lead: {
  nome: string;
  elogio?: string | null;
  solo?: boolean | null;
  artigo?: string | null;
}) {
  // "o Dr. Haroldo", "o CEO", "a Devita": o artigo vem do banco, padrão "a".
  const nome = `${lead.artigo === "o" ? "o" : "a"} ${lead.nome}`;
  const voces = lead.solo ? "você" : "vocês";
  const lugar = lead.solo
    ? "o seu trabalho e a forma como você atende"
    : "o lugar de vocês e a forma como vocês trabalham";
  const elogio = (lead.elogio ?? "").trim().replace(/\.$/, "");
  const abertura = `Oi, tudo bem? Aqui é o Pietro, da VOULT. Mandei uma mensagem para ${voces} uns dias atrás sobre um site para ${nome}, mas acho que ela se perdeu no meio das outras.`;
  const meio = elogio
    ? `${elogio}. Com uma presença dessas, ${nome} merece um site à altura. Por isso eu quis oferecer o meu trabalho: gostei muito de ${lugar}.`
    : `Eu quis oferecer o meu trabalho porque gostei muito de ${lugar}, e um site à altura ia mostrar isso para quem ainda não conhece ${nome}.`;
  return `${abertura}\n\n${meio}\n\nMontei uma demonstração de como ficaria o site. Posso te mandar o vídeo de novo? E se quiser ver outra ideia, faço uma demonstração personalizada com o que ${lead.solo ? "você tiver" : "vocês tiverem"} em mente, sem compromisso.`;
}

/// Na aba, quem ainda não recebeu nada fica em cima (Iniciar contato) e quem
/// já recebeu desce (Retomar), mantendo a ordem de chegada dentro de cada grupo.
export function ordenarPremium<T extends { status: string }>(lista: T[]) {
  return [
    ...lista.filter((l) => l.status === "novo"),
    ...lista.filter((l) => l.status !== "novo"),
  ];
}

export type AbaPremium = "contatar" | "retomar";
export type OrdemPremium = "chegada" | "alfabetica";

/// Abas da tela (pedido de 02/10): "Para contatar" mostra os novos (e, se ele
/// quiser, também os já contatados); "Retomar" mostra só quem recebeu a
/// primeira mensagem e ainda não respondeu. A ordem alfabética ajuda a achar o
/// vídeo certo na pasta, que também fica em ordem de nome.
export function filtrarPremium<T extends { status: string; nome: string }>(
  lista: T[],
  opcoes: {
    aba: AbaPremium;
    ocultarContatados: boolean;
    ordem: OrdemPremium;
    busca?: string;
  },
) {
  // Busca pelo nome sem diferenciar acento nem maiúscula: "clinica" acha "Clínica".
  const semAcento = (t: string) =>
    t
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const termo = semAcento((opcoes.busca ?? "").trim());
  const naBusca = termo
    ? lista.filter((l) => semAcento(l.nome).includes(termo))
    : lista;
  const naAba =
    opcoes.aba === "retomar"
      ? naBusca.filter((l) => l.status === "enviado")
      : opcoes.ocultarContatados
        ? naBusca.filter((l) => l.status === "novo")
        : ordenarPremium(naBusca);
  if (opcoes.ordem === "alfabetica")
    return [...naAba].sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
    );
  return naAba;
}

/// Saúde (dentista, implante, biomedicina, harmonização) é setor regulado:
/// na tabela da VOULT o site institucional entra em R$ 6.000, e não R$ 4.500.
export function ehSaude(nicho: string | null) {
  return /odont|dent|implant|biomed|harmoniz/i.test(nicho ?? "");
}

export type Resposta = { situacao: string; texto: string };

const reais = (n: number) => `R$ ${n.toLocaleString("pt-BR")}`;

/// O que responder depois da primeira mensagem, já com o nome do lugar e o
/// preço certo. Preço só aparece quando perguntam: na primeira mensagem ele
/// faz a pessoa sumir antes de ver o valor. Valores da tabela da VOULT
/// (memória voult-tabela-de-precos): site completo, página única, Google
/// Meu Negócio; 50% para começar e 50% antes de ir ao ar.
export function roteiroDeResposta(lead: {
  nome: string;
  nicho: string | null;
}): Resposta[] {
  const saude = ehSaude(lead.nicho);
  const site = saude ? 6000 : 4500;
  const quem = saude ? "pacientes" : "clientes";
  const nome = lead.nome;
  return [
    {
      situacao: "Perguntou o preço",
      texto: `O site completo, como o da demonstração, fica em ${reais(site)}: identidade própria, os tratamentos, as avaliações, o mapa e o agendamento direto no WhatsApp, pronto para aparecer no Google. Se preferir começar menor, uma página única sai por ${reais(2200)}. Posso te mostrar em 15 minutos o que entra em cada opção? Pode ser por chamada de vídeo ou pessoalmente, aí na ${nome}.`,
    },
    {
      situacao: "Gostou e quer saber mais",
      texto: `Que bom! Para ajustar a demonstração ao que vocês precisam, me conta rapidinho: quais tratamentos vocês mais querem atrair? Hoje a maior parte dos ${quem} chega por indicação, pelo Instagram ou pelo Google? Com isso eu te mostro a proposta numa conversa de 15 minutos. Qual o melhor horário para você?`,
    },
    {
      situacao: "Disse que já tem Instagram",
      texto: `O Instagram de vocês mostra bem o dia a dia. O site entra num momento diferente: quando a pessoa pesquisa no Google e ainda não conhece a ${nome}. Ali ela decide pelo que encontra. Os dois juntos funcionam melhor: o Instagram cria relação e o site transforma quem está procurando em agendamento.`,
    },
    {
      situacao: "Disse que vai pensar",
      texto: `Claro, fique à vontade. Posso te chamar na quinta para saber o que achou? Se aparecer qualquer dúvida antes, é só me mandar aqui.`,
    },
    {
      situacao: "Achou caro ou quer algo mais simples",
      texto: `Entendo. Dá para começar pelo perfil do Google: eu deixo o perfil da ${nome} completo, com fotos, serviços, horários e respostas, por ${reais(700)}. Já ajuda a aparecer mais nas buscas de Canoas, e o site entra depois, quando fizer sentido.`,
    },
    {
      situacao: "Disse que não tem interesse",
      texto: `Sem problema, obrigado por ver! Se quiser, te mando 3 ajustes simples no perfil do Google de vocês, sem custo, que já ajudam a aparecer mais nas buscas. Posso mandar?`,
    },
    {
      situacao: "Perguntou quem é você ou desconfiou",
      texto: `Sou o Pietro, da VOULT, aqui de Canoas. Faço sites e automações para negócios locais, e os trabalhos estão em www.voult.net.br. Vi a ${nome} no Google e montei a demonstração por conta própria, sem compromisso. Se preferir, passo aí para conversar pessoalmente.`,
    },
    {
      situacao: "Não respondeu (2 dias depois)",
      texto: `Oi! Passando só para saber se conseguiu ver o vídeo da demonstração do site da ${nome}. Se quiser, ajusto alguma coisa nela para você ver como ficaria.`,
    },
    {
      situacao: "Não respondeu (6 dias depois, a última)",
      texto: `Oi! Última mensagem para não te incomodar: se um dia fizer sentido ter o site, a demonstração da ${nome} fica guardada aqui. E se quiser 3 dicas rápidas para o perfil do Google de vocês aparecer mais, é só me responder.`,
    },
    {
      situacao: "Fechou",
      texto: `Perfeito! Os próximos passos: eu te mando a proposta com tudo o que entra; o pagamento é 50% para começar e 50% antes de o site ir ao ar; e vocês me mandam fotos, logo e a lista de tratamentos. Com o material em mãos, o site fica pronto em 2 a 3 semanas. Posso te mandar a proposta hoje?`,
    },
  ];
}
