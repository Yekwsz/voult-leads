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

/// Retomada, versão de 09/10 (análise das conversas reais): curta, com UMA
/// pergunta fácil de responder e uma coisa nova a oferecer (ver o site
/// funcionando no celular). No máximo 2 retornos: cada mensagem sem resposta
/// conta no limite mensal do WhatsApp e aumenta o risco de denúncia.
/// 1º retorno: 2 dias depois. 2º (o último): 5 a 6 dias depois.
/// Quando há `decisor` ("a Dra. Fernanda", com artigo e minúscula, porque também
/// entra no meio das frases do roteiro), a pergunta é se ela viu.
export function mensagemDeRetomada(
  lead: {
    nome: string;
    solo?: boolean | null;
    artigo?: string | null;
    decisor?: string | null;
  },
  numero: 1 | 2 = 1,
) {
  // "o Dr. Haroldo", "o consultório", "a Devita": o artigo vem do banco, padrão "a".
  const nome = `${lead.artigo === "o" ? "o" : "a"} ${lead.nome}`;
  const de = `${lead.artigo === "o" ? "do" : "da"} ${lead.nome}`;
  const quem = lead.decisor?.trim();
  if (numero === 1) {
    const viu = quem
      ? `${quem[0].toUpperCase()}${quem.slice(1)} conseguiu ver o vídeo do site ${de}?`
      : lead.solo
        ? `Conseguiu ver o vídeo do site que montei para você?`
        : `Conseguiram ver o vídeo do site ${de}?`;
    return `Oi, tudo bem? ${viu}\n\nSe quiser, deixo ele funcionando para ${lead.solo ? "você ver" : "vocês verem"} no celular, sem compromisso. Posso?`;
  }
  return `Oi! Última mensagem, para não incomodar: o site ${de} continua guardado aqui. Se um dia fizer sentido, é só responder esta mensagem que eu deixo ele no ar em 7 dias. Obrigado pela atenção, e sucesso para ${nome}!`;
}

/// Status que ainda pedem retorno de quem prospecta.
export const PEDEM_RETORNO = ["enviado", "visto", "encaminhou"];

/// Status de quem respondeu alguma coisa (até o "não" conta como resposta).
export const RESPONDERAM = [
  "respondeu",
  "encaminhou",
  "reuniao",
  "fechou",
  "perdeu",
];

export type VarianteInicial = "elogio" | "nome";

/// Primeira mensagem, versão 5 (09/10), a legenda que vai junto com o vídeo.
/// O dado do funil mostrou que 49 de 72 nem abriram a conversa: o que decide é
/// a primeira linha, a única que aparece na notificação e na lista do WhatsApp.
/// Por isso o elogio com número real vem logo na primeira linha ("elogio") ou
/// o nome de quem decide ("nome", só quando se sabe quem é). Depois, pedido do
/// Pietro: os benefícios do site, e uma pergunta no fim.
export function mensagemInicial(
  lead: {
    nome: string;
    curto?: string | null;
    artigo?: string | null;
    solo?: boolean | null;
    decisor?: string | null;
    nota?: number | string | null;
    avaliacoes?: number | null;
    link_atual?: string | null;
  },
  variante: VarianteInicial = "elogio",
) {
  const curto = lead.curto?.trim() || lead.nome;
  const de = `${lead.artigo === "o" ? "do" : "da"} ${curto}`;
  const quem = lead.decisor?.trim() || "";
  const nota =
    lead.nota != null ? Number(lead.nota).toFixed(1).replace(".", ",") : "";
  const temNumeros = !!lead.avaliacoes && !!nota;
  const link = (lead.link_atual ?? "").toLowerCase();
  const hoje = /instagram/.test(link)
    ? "o link do Google leva para o Instagram"
    : /p[aá]gina de links|linktree/.test(link)
      ? "o link do Google leva para uma página de links"
      : /nenhum site|sem site/.test(link)
        ? lead.solo
          ? "o seu perfil no Google aparece sem site"
          : "o perfil de vocês no Google aparece sem site"
        : "";
  const hojeFrase = hoje ? ` Hoje ${hoje}.` : "";

  if (lead.solo) {
    // "a Dra. Tássila" vira "Dra. Tássila" no vocativo
    const vocativo = quem.replace(/^(a|o)\s+/i, "");
    const oi = vocativo ? `Oi, ${vocativo}, tudo bem?` : "Oi, tudo bem?";
    const viu = temNumeros
      ? `Vi as ${lead.avaliacoes} avaliações nota ${nota} que você tem no Google e montei um site para você. Está no vídeo.`
      : `Vi o seu trabalho no Google e montei um site para você. Está no vídeo.`;
    return [
      `${oi} ${viu}`,
      `Com esse nível de trabalho, você merece aparecer bem: com um site, quem pesquisa no Google te encontra, vê os tratamentos e os resultados, confia mais e já chama no WhatsApp.${hojeFrase}`,
      `Sou o Pietro, da VOULT, de Canoas. Se gostar, deixo o site funcionando no seu celular, sem compromisso. Posso?`,
    ].join("\n\n");
  }

  // clínica: quem lê é a recepção, então o pedido é passar para quem decide
  const plural = / ou | e /.test(quem);
  // "o Dr. Iago ou a Dra. Allana": basta um homem no grupo para ser "eles"
  const pronome = plural
    ? /(^|\s)o\s+Dr/i.test(quem)
      ? "eles"
      : "elas"
    : /^o\s/i.test(quem)
      ? "ele"
      : "ela";
  const usarNome = variante === "nome" && !!quem;
  const abertura = usarNome
    ? `Oi, tudo bem? Esta mensagem é para ${quem}: montei um site para ${lead.artigo === "o" ? "o" : "a"} ${curto}, está no vídeo.`
    : temNumeros
      ? `Oi, tudo bem? Vi as ${lead.avaliacoes} avaliações nota ${nota} ${de} no Google e montei um site para vocês. Está no vídeo.`
      : `Oi, tudo bem? Vi o trabalho ${de} no Google e montei um site para vocês. Está no vídeo.`;
  const elogio =
    usarNome && temNumeros
      ? `São ${lead.avaliacoes} avaliações nota ${nota} no Google. `
      : "";
  const pedido = usarNome
    ? `Consegue passar para ${pronome}? Se ${pronome} ${plural ? "gostarem" : "gostar"}, deixo o site funcionando no celular, sem compromisso.`
    : quem
      ? `Consegue mostrar para ${quem}? Se ${pronome} ${plural ? "gostarem" : "gostar"}, deixo o site funcionando no celular, sem compromisso.`
      : `Consegue mostrar para quem decide sobre isso? Se gostarem, deixo o site funcionando no celular, sem compromisso.`;
  return [
    abertura,
    `${elogio}Um trabalho com essa nota merece aparecer bem: com um site, quem pesquisa no Google encontra vocês, vê os tratamentos e o espaço, confia mais e já chama no WhatsApp.${hojeFrase}`,
    `Sou o Pietro, da VOULT, de Canoas. ${pedido}`,
  ].join("\n\n");
}

/// Qual versão cada lead recebe: metade "nome", metade "elogio", fixo pelo id
/// (abrir a tela de novo não troca a versão). Sem decisor conhecido, "elogio".
export function varianteDoLead(lead: {
  id: string;
  decisor?: string | null;
  solo?: boolean | null;
}): VarianteInicial {
  if (lead.solo || !lead.decisor?.trim()) return "elogio";
  let h = 0;
  for (const c of lead.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 2 === 0 ? "nome" : "elogio";
}

/// Dentista ou estética: no funil de 09/10, dentistas abriram 44% e
/// responderam 22%; estética abriu 22% e respondeu 5%.
export function segmentoDoNicho(nicho: string | null) {
  return /odont|dent|implant|periodont|pr[oó]tese|ortodont|bucomaxilo/i.test(
    nicho ?? "",
  )
    ? "Dentistas"
    : "Estética e outros";
}

/// Quando a primeira mensagem saiu, no horário de Brasília.
export function periodoDoEnvio(iso: string | null) {
  if (!iso) return "sem data";
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const dia = partes.find((p) => p.type === "weekday")?.value ?? "";
  const hora = Number(partes.find((p) => p.type === "hour")?.value ?? 0);
  if (dia === "Sat" || dia === "Sun") return "fim de semana";
  if (hora < 12) return "dia útil, manhã";
  if (hora < 17) return "dia útil, tarde";
  return "dia útil, depois das 17h";
}

export type LinhaFunil = {
  grupo: string;
  enviados: number;
  abriram: number;
  responderam: number;
};

/// O funil cortado por um critério (nicho, horário, versão da mensagem), para
/// ver onde a prospecção funciona. Só conta quem já recebeu a primeira mensagem.
export function funilPorGrupo<T extends { status: string }>(
  lista: T[],
  grupoDe: (l: T) => string,
): LinhaFunil[] {
  const mapa = new Map<string, LinhaFunil>();
  for (const l of lista) {
    if (l.status === "novo") continue;
    const g = grupoDe(l);
    const linha = mapa.get(g) ?? {
      grupo: g,
      enviados: 0,
      abriram: 0,
      responderam: 0,
    };
    linha.enviados++;
    if (l.status !== "enviado") linha.abriram++;
    if (RESPONDERAM.includes(l.status)) linha.responderam++;
    mapa.set(g, linha);
  }
  return [...mapa.values()].sort((a, b) => b.enviados - a.enviados);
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
export type VideoPremium = "com" | "sem" | "todos";

/// A observação de alguns leads começa com "[Prioridade A]", "B" ou "C".
function pesoPrioridade(observacao: string | null | undefined) {
  const m = /^\s*\[Prioridade ([ABC])\]/i.exec(observacao ?? "");
  return m ? m[1].toUpperCase().charCodeAt(0) - 65 : 3;
}

export function filtrarPremium<
  T extends {
    status: string;
    nome: string;
    video_url?: string | null;
    observacao?: string | null;
  },
>(
  lista: T[],
  opcoes: {
    aba: AbaPremium;
    ocultarContatados: boolean;
    ordem: OrdemPremium;
    busca?: string;
    video?: VideoPremium;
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
  // Retomar: quem não viu, quem viu e não respondeu, e quem encaminhou para o
  // responsável (falta falar com quem decide).
  const naAba =
    opcoes.aba === "retomar"
      ? naBusca.filter((l) => PEDEM_RETORNO.includes(l.status))
      : opcoes.ocultarContatados
        ? naBusca.filter((l) => l.status === "novo")
        : ordenarPremium(naBusca);
  // O filtro de vídeo vale só para quem ainda será contatado; em Retomar
  // todos aparecem, com ou sem vídeo.
  const v = opcoes.aba === "contatar" ? (opcoes.video ?? "todos") : "todos";
  const noVideo =
    v === "com"
      ? naAba.filter((l) => l.video_url)
      : v === "sem"
        ? naAba.filter((l) => !l.video_url)
        : naAba;
  const ordenada =
    opcoes.ordem === "alfabetica"
      ? [...noVideo].sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
        )
      : noVideo;
  // Sem vídeo: Prioridade A, depois B, depois C, depois os sem marca
  // (sort estável: dentro de cada grupo vale a ordem escolhida).
  return v === "sem"
    ? [...ordenada].sort(
        (a, b) => pesoPrioridade(a.observacao) - pesoPrioridade(b.observacao),
      )
    : ordenada;
}

/// Saúde (dentista, implante, biomedicina, harmonização) é setor regulado:
/// na tabela da VOULT o site institucional entra em R$ 6.000, e não R$ 4.500.
export function ehSaude(nicho: string | null) {
  return /odont|dent|implant|biomed|harmoniz/i.test(nicho ?? "");
}

export type Resposta = { situacao: string; texto: string };

/// O que responder depois da primeira mensagem, já com o nome do lugar.
/// Versão de 09/10, tirada das conversas reais: 5 das 9 respostas foram da
/// recepção, uma pediu o preço e sumiu, uma pediu por e-mail. Toda resposta
/// termina com UM próximo passo (um nome, um horário, um sim), porque as
/// conversas morreram quando a última mensagem foi "fico no aguardo".
/// Preço atual da VOULT para o site do Leads Premium (memória
/// voult-mensagem-premium-v3): R$ 1.200, metade na aprovação e metade na
/// entrega, no ar em até 7 dias; os 3 primeiros meses de manutenção por
/// conta da VOULT e depois R$ 120 por mês.
export function roteiroDeResposta(lead: {
  nome: string;
  nicho: string | null;
  decisor?: string | null;
}): Resposta[] {
  const nome = lead.nome;
  const quem = lead.decisor?.trim() || "a pessoa responsável";
  return [
    {
      situacao: "A recepção vai passar para o responsável",
      texto: `Perfeito, muito obrigado! Qual o nome de quem decide? Se puder me passar o contato, eu mando direto o vídeo com uma mensagem curta, assim ninguém precisa repassar nada.`,
    },
    {
      situacao: "Passaram o contato do responsável (mande junto com o vídeo)",
      texto: `Oi, tudo bem? Sou o Pietro, da VOULT, aqui de Canoas. A recepção da ${nome} me passou o seu contato. Montei uma ideia de site para a ${nome}, olha no vídeo.\n\nSe gostar, deixo ele funcionando para você ver no celular, sem compromisso. Posso?`,
    },
    {
      situacao: "Perguntou o preço",
      texto: `O site completo, como o do vídeo, fica R$ 1.200, com domínio no nome de vocês, hospedagem e botão de WhatsApp, pronto para aparecer no Google e no ar em até 7 dias. É metade na aprovação e metade só quando estiver no ar. Os 3 primeiros meses de manutenção são por minha conta; depois, R$ 120 por mês cobrem hospedagem, domínio e qualquer ajuste.\n\nQuer que eu deixe a versão funcionando para vocês verem no celular antes de decidir?`,
    },
    {
      situacao: "Perguntou da manutenção",
      texto: `Os 3 primeiros meses são por minha conta. Depois, são R$ 120 por mês, que cobrem a hospedagem, o domínio e qualquer ajuste que vocês pedirem: trocar foto, incluir um tratamento, mudar um horário. Vocês não precisam mexer em nada.`,
    },
    {
      situacao: "Pediu para mandar por e-mail",
      texto: `Claro! Mando ainda hoje o vídeo e um resumo da proposta. Qual o melhor e-mail? E para quem eu endereço?`,
    },
    {
      situacao: "Mandou por e-mail (avisar no WhatsApp)",
      texto: `Enviei agora para o e-mail, com o vídeo e o resumo. Posso te chamar na quinta para saber o que ${quem} achou?`,
    },
    {
      situacao: "Vão avaliar ou disse que vai pensar",
      texto: `Combinado! Posso te chamar na quinta para saber o que acharam? Se ajudar na decisão, deixo a versão funcionando para ${quem} navegar no celular antes, sem compromisso.`,
    },
    {
      situacao: "Gostou e quer saber mais",
      texto: `Que bom! Para ajustar ao que vocês precisam: quais tratamentos vocês mais querem atrair? Com isso eu te mostro a proposta numa ligação de 10 minutos. Qual o melhor horário amanhã?`,
    },
    {
      situacao: "Disse que nunca pensou em ter site",
      texto: `É bem comum! Hoje quem pesquisa no Google encontra a nota da ${nome}, mas o link leva para o Instagram ou para lugar nenhum. O site é onde a pessoa vê o espaço, os tratamentos e as avaliações, e já chama no WhatsApp. Posso deixar o de vocês funcionando para verem como fica no celular?`,
    },
    {
      situacao: "Disse que já tem Instagram",
      texto: `O Instagram de vocês mostra bem o dia a dia. O site entra num momento diferente: quando a pessoa pesquisa no Google e ainda não conhece a ${nome}. Os dois juntos funcionam melhor: o Instagram cria relação e o site transforma quem está procurando em agendamento.`,
    },
    {
      situacao: "Achou caro",
      texto: `Entendo. O pagamento é metade na aprovação e metade só quando o site estiver no ar e vocês tiverem gostado. Se preferir começar com algo mais simples, consigo fazer uma página única por um valor menor. Quer que eu te passe as duas opções?`,
    },
    {
      situacao: "Disse que não tem interesse",
      texto: `Sem problema, obrigado por ver! Se quiser, te mando 3 ajustes simples no perfil do Google de vocês, sem custo, que já ajudam a aparecer mais nas buscas. Posso mandar?`,
    },
    {
      situacao: "Perguntou quem é você ou desconfiou",
      texto: `Sou o Pietro, da VOULT, aqui de Canoas. Faço sites para clínicas e negócios da região, e os trabalhos estão em www.voult.net.br. Vi a ${nome} no Google e montei a demonstração por conta própria, sem compromisso. Se preferir, passo aí para conversar pessoalmente.`,
    },
    {
      situacao: "Fechou",
      texto: `Perfeito! Os próximos passos: te mando agora o Pix da primeira metade (R$ 600), vocês me mandam o logo, as fotos que quiserem e a lista de tratamentos, e o site fica no ar em até 7 dias. A segunda metade é só quando estiver no ar. Pode ser?`,
    },
  ];
}
