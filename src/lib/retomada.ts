/// ══════════════════════════════════════════════════════════════
///  RETOMADA (04/11/2026)
/// ══════════════════════════════════════════════════════════════
///
///  Pedido do Pietro: uma lista só de quem JÁ conversou (respondeu, viu,
///  encaminhou, ficou de ver), para retomar sem tratar como contato frio.
///  Diferente da aba "Para retomar" da Leads Premium, que agenda o 1º e o 2º
///  retorno por prazo: aqui o filtro é pela situação da conversa, e a
///  mensagem pergunta o que aconteceu desde a última conversa.
///
///  Nenhuma coluna nova no banco. O status segue o que o app já grava
///  (`respondeu`, `reuniao`, `perdeu`), e o que o banco não sabe (quem
///  perguntou preço, quem já recebeu a retomada hoje) fica só neste
///  navegador, como o contador de ligações.

export type FaixaRetomada =
  | "interesse"
  | "preco"
  | "vouver"
  | "visto"
  | "sem"
  | "nao";

export const FAIXAS_RETOMADA: FaixaRetomada[] = [
  "interesse",
  "preco",
  "vouver",
  "visto",
  "sem",
  "nao",
];

export const ROTULO_FAIXA_RETOMADA: Record<FaixaRetomada, string> = {
  interesse: "Demonstrou interesse",
  preco: "Perguntou preço",
  vouver: "Vou ver",
  visto: "Visto sem resposta",
  sem: "Sem resposta",
  nao: "Não",
};

/// Status do banco que entram na lista. "novo" nunca conversou e "fechou" já é cliente.
const FAIXA_DO_STATUS: Record<string, FaixaRetomada> = {
  respondeu: "interesse",
  reuniao: "interesse",
  encaminhou: "vouver",
  visto: "visto",
  enviado: "sem",
  perdeu: "nao",
};

export type LeadRetomada = {
  id: string;
  status: string;
  nicho: string | null;
  avaliacoes: number | null;
  enviado_em: string | null;
  retomado_em: string | null;
  retomadas?: number | null;
};

/// Em qual faixa o lead cai. `perguntouPreco` vem do registro local, porque o
/// banco não guarda isso. Quem já disse não ou ainda não foi contatado não vira
/// "perguntou preço". Devolve null para quem não entra na lista.
export function faixaDaRetomada(
  lead: Pick<LeadRetomada, "status">,
  perguntouPreco = false,
): FaixaRetomada | null {
  const base = FAIXA_DO_STATUS[lead.status];
  if (!base) return null;
  if (perguntouPreco && base !== "nao") return "preco";
  return base;
}

/// Data da última interação registrada: o último retorno ou, sem ele, o envio.
export function ultimaInteracao(lead: LeadRetomada): string | null {
  return lead.retomado_em ?? lead.enviado_em ?? null;
}

/// Mensagem-padrão do Pietro (04/11/2026): uma pergunta, sem pressão, sem preço.
export const MENSAGEM_RETOMADA_PADRAO =
  "Oi, tudo bem? Desde a nossa última conversa, aconteceu alguma coisa que a gente não conseguiu fechar? Queria saber como vocês estão agora. Se fizer sentido, podemos ter uma conversa rápida e simples com o responsável, no horário que for melhor.";

export const MENSAGEM_AGRADECIMENTO =
  "Obrigado pela resposta. Fica registrado, e não vou mais te procurar sobre isso.";

/// ══════════════════════════════════════════════════════════════
///  OFERTA DE FIM DE ANO (23/11/2026)
/// ══════════════════════════════════════════════════════════════
///
///  Pedido do Pietro: site completo por R$ 697 (o normal é R$ 1.200), com
///  domínio e otimização do Google Meu Negócio, até 31/12/2026. Para mudar
///  preço ou data, mude só aqui. Depois de `validaAte` as mensagens voltam
///  sozinhas para a retomada sem preço. O texto diz só o que ele confirmou:
///  nada de hospedagem grátis, mensalidade ou resultado.
export const OFERTA_SITE = {
  preco: 697,
  precoNormal: 1200,
  /// último dia da oferta, AAAA-MM-DD (horário de Brasília)
  validaAte: "2026-12-31",
};

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/// "2026-12-31" vira "31 de dezembro de 2026".
export function dataPorExtenso(iso: string): string {
  const [ano, mes, dia] = iso.split("-").map(Number);
  return `${dia} de ${MESES[mes - 1]} de ${ano}`;
}

/// 1200 vira "R$ 1.200"; 348.5 vira "R$ 348,50".
export function reais(valor: number): string {
  const inteiro = Number.isInteger(valor);
  return `R$ ${valor.toLocaleString("pt-BR", {
    minimumFractionDigits: inteiro ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/// A oferta vale até o fim do dia `validaAte` em Brasília.
export function ofertaVigente(agora: Date = new Date(), oferta = OFERTA_SITE): boolean {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
  return dia <= oferta.validaAte;
}

/// Para quem respondeu, pediu preço, disse "depois" ou marcou conversa.
export function mensagemOfertaInteressado(oferta = OFERTA_SITE): string {
  const ate = dataPorExtenso(oferta.validaAte);
  return `Oi, tudo bem? Aqui é o Pietro, da VOULT. Lembrei da nossa conversa e trouxe uma condição especial: o site completo, que normalmente sai por ${reais(oferta.precoNormal)}, está por ${reais(oferta.preco)} até ${ate}. Já inclui o domínio e a otimização do perfil de vocês no Google Meu Negócio. Ainda faz sentido ter o site pronto antes do fim do ano? Se fizer, me responde aqui que eu te explico os próximos passos.`;
}

/// Para quem recebeu a mensagem e não respondeu.
export function mensagemOfertaSemResposta(oferta = OFERTA_SITE): string {
  const ate = dataPorExtenso(oferta.validaAte);
  const desconto = reais(oferta.precoNormal - oferta.preco);
  return `Oi, tudo bem? Aqui é o Pietro, da VOULT. Te escrevi há um tempo sobre um site para vocês. Hoje, quem procura vocês no Google encontra um site próprio? Até ${ate} o site completo sai por ${reais(oferta.preco)}, ${desconto} a menos que o preço normal de ${reais(oferta.precoNormal)}, já com o domínio e a otimização do perfil no Google Meu Negócio. Se quiser, te mando os detalhes por aqui.`;
}

/// Os dois grupos da retomada: primeiro quem demonstrou interesse, depois
/// quem não respondeu. Quem disse não fica à parte e só recebe agradecimento.
export type GrupoRetomada = "interessados" | "semResposta" | "disseNao";

export const ROTULO_GRUPO_RETOMADA: Record<GrupoRetomada, string> = {
  interessados: "Interessados",
  semResposta: "Sem resposta",
  disseNao: "Disse não",
};

export function grupoDaFaixa(faixa: FaixaRetomada): GrupoRetomada {
  if (faixa === "nao") return "disseNao";
  if (faixa === "visto" || faixa === "sem") return "semResposta";
  return "interessados";
}

/// Mensagem de cada faixa. Com a oferta vigente: interessados e quem pediu
/// preço recebem a oferta; quem não respondeu, a variação com a pergunta;
/// quem disse não, só o agradecimento. Vencida a oferta, volta a retomada
/// sem preço (os preços antigos de 03/11 deixaram de valer).
export function mensagemDaRetomada(faixa: FaixaRetomada, agora: Date = new Date()): string {
  if (faixa === "nao") return MENSAGEM_AGRADECIMENTO;
  if (!ofertaVigente(agora)) return MENSAGEM_RETOMADA_PADRAO;
  return grupoDaFaixa(faixa) === "interessados"
    ? mensagemOfertaInteressado()
    : mensagemOfertaSemResposta();
}

export type ResultadoRetomada = "respondeu" | "marcou" | "nao";

export const ROTULO_RESULTADO: Record<ResultadoRetomada, string> = {
  respondeu: "Respondeu",
  marcou: "Marcou conversa",
  nao: "Não",
};

/// Quanto cada status "avançou" no funil. O resultado nunca faz um lead voltar
/// para trás (quem já tem reunião marcada não vira só "respondeu").
const PESO_STATUS: Record<string, number> = {
  novo: 0,
  enviado: 1,
  visto: 2,
  encaminhou: 3,
  respondeu: 4,
  reuniao: 5,
  fechou: 6,
};

/// Que status gravar para o resultado da retomada. Devolve null quando não
/// há nada a mudar (o status atual já é igual ou mais adiantado).
export function statusDoResultado(
  statusAtual: string,
  resultado: ResultadoRetomada,
): string | null {
  if (statusAtual === "fechou") return null;
  if (resultado === "nao") return statusAtual === "perdeu" ? null : "perdeu";
  const novo = resultado === "marcou" ? "reuniao" : "respondeu";
  if (statusAtual === "perdeu") return novo;
  return (PESO_STATUS[novo] ?? 0) > (PESO_STATUS[statusAtual] ?? 0) ? novo : null;
}

const ORDEM_FAIXA: Record<FaixaRetomada, number> = {
  interesse: 0,
  preco: 1,
  vouver: 2,
  visto: 3,
  sem: 4,
  nao: 5,
};

/// Grupo do nicho para o filtro. O nicho vem livre do banco ("Implantes e
/// odontologia", "Estética avançada"), então agrupa por palavra.
export function grupoDoNicho(nicho: string | null | undefined): string {
  const n = String(nicho ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  if (/veter/.test(n)) return "Veterinária";
  if (/odont|dent|implant|ortodon|protese|endodon|periodon|bucomax/.test(n))
    return "Odontologia";
  if (/fisio/.test(n)) return "Fisioterapia";
  if (/estetic|harmon|massot|depila|biomed|full face|spa|beleza|cabel/.test(n))
    return "Estética";
  if (/oficina|automot|mecanic/.test(n)) return "Oficina";
  if (/imobili/.test(n)) return "Imobiliária";
  if (/escola|educa|ensino/.test(n)) return "Escola";
  return "Outros";
}

/// A fila: só quem entra na lista, na ordem de chance (interesse, preço, vou ver,
/// visto, sem resposta, não); dentro da faixa, quem tem reunião, depois mais
/// retornos já feitos, depois mais avaliações. Sort estável.
export function filaDeRetomada<T extends LeadRetomada>(
  lista: T[],
  precos: Record<string, boolean> = {},
): { lead: T; faixa: FaixaRetomada }[] {
  const itens: { lead: T; faixa: FaixaRetomada }[] = [];
  for (const lead of lista) {
    const faixa = faixaDaRetomada(lead, !!precos[lead.id]);
    if (faixa) itens.push({ lead, faixa });
  }
  return itens.sort(
    (a, b) =>
      ORDEM_FAIXA[a.faixa] - ORDEM_FAIXA[b.faixa] ||
      (b.lead.status === "reuniao" ? 1 : 0) - (a.lead.status === "reuniao" ? 1 : 0) ||
      (b.lead.retomadas ?? 0) - (a.lead.retomadas ?? 0) ||
      (b.lead.avaliacoes ?? 0) - (a.lead.avaliacoes ?? 0),
  );
}

/// A fila da aba: interessados primeiro, depois sem resposta, depois quem
/// disse não; dentro de cada grupo, da interação mais antiga para a mais nova
/// (quem espera há mais tempo vem antes), sem data no fim.
export function filaDaRetomada<T extends LeadRetomada>(
  lista: T[],
  precos: Record<string, boolean> = {},
): { lead: T; faixa: FaixaRetomada; grupo: GrupoRetomada }[] {
  const ORDEM: Record<GrupoRetomada, number> = { interessados: 0, semResposta: 1, disseNao: 2 };
  const tempo = (l: T) => {
    const d = ultimaInteracao(l);
    const t = d ? Date.parse(d) : NaN;
    return Number.isNaN(t) ? Infinity : t;
  };
  return lista
    .map((lead, indice) => {
      const faixa = faixaDaRetomada(lead, !!precos[lead.id]);
      return faixa ? { lead, faixa, grupo: grupoDaFaixa(faixa), indice } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => {
      const ta = tempo(a.lead);
      const tb = tempo(b.lead);
      return (
        ORDEM[a.grupo] - ORDEM[b.grupo] ||
        (ta === tb ? 0 : ta < tb ? -1 : 1) ||
        a.indice - b.indice
      );
    })
    .map(({ lead, faixa, grupo }) => ({ lead, faixa, grupo }));
}

/// ─── Registro local (só neste navegador) ───
export type RegistroRetomada = {
  /// quem perguntou preço (o banco não guarda isso)
  preco: Record<string, boolean>;
  /// quando o Pietro marcou "Enviei" (ISO) e o último resultado marcado
  enviei: Record<string, string>;
  resultado: Record<string, { tipo: ResultadoRetomada; em: string }>;
};

export function registroRetomadaVazio(): RegistroRetomada {
  return { preco: {}, enviei: {}, resultado: {} };
}

const TIPOS_RESULTADO: ResultadoRetomada[] = ["respondeu", "marcou", "nao"];

/// Lê o que estava no localStorage sem confiar nele: formato errado ou texto
/// quebrado volta ao registro vazio, e entradas inválidas são descartadas.
export function lerRegistroRetomada(texto: string | null): RegistroRetomada {
  const vazio = registroRetomadaVazio();
  if (!texto) return vazio;
  try {
    const x = JSON.parse(texto) as Partial<RegistroRetomada> | null;
    if (!x || typeof x !== "object") return vazio;
    const r = registroRetomadaVazio();
    for (const [id, v] of Object.entries(x.preco ?? {})) if (v === true) r.preco[id] = true;
    for (const [id, v] of Object.entries(x.enviei ?? {}))
      if (typeof v === "string") r.enviei[id] = v;
    for (const [id, v] of Object.entries(x.resultado ?? {}))
      if (v && TIPOS_RESULTADO.includes(v.tipo) && typeof v.em === "string")
        r.resultado[id] = { tipo: v.tipo, em: v.em };
    return r;
  } catch {
    return vazio;
  }
}

export type LeadInteressado = LeadRetomada & {
  nome?: string;
  endereco?: string | null;
};

/// Um interessado tem status de conversa ativa ou foi marcado como "Não"
/// nesta aba e está registrado localmente com esse resultado.
export function ehInteressado(
  lead: Pick<LeadRetomada, "id" | "status">,
  forcados: Set<string>,
): boolean {
  return (
    lead.status === "respondeu" ||
    lead.status === "reuniao" ||
    lead.status === "encaminhou" ||
    (lead.status === "perdeu" && forcados.has(lead.id))
  );
}

/// Organiza os interessados pela data da última interação, preservando a
/// ordem original quando as datas forem iguais ou estiverem ausentes.
export function filaDeInteressados<T extends LeadRetomada>(
  lista: T[],
  precos: Record<string, boolean> = {},
  forcados: Set<string> = new Set(),
): { lead: T; faixa: FaixaRetomada }[] {
  return lista
    .map((lead, indice) => ({ lead, indice }))
    .filter(({ lead }) => ehInteressado(lead, forcados))
    .sort((a, b) => {
      const da = ultimaInteracao(a.lead);
      const db = ultimaInteracao(b.lead);
      if (!da && !db) return a.indice - b.indice;
      if (!da) return 1;
      if (!db) return -1;
      const diferenca = new Date(da).getTime() - new Date(db).getTime();
      return (Number.isNaN(diferenca) ? 0 : diferenca) || a.indice - b.indice;
    })
    .map(({ lead }) => ({
      lead,
      faixa: faixaDaRetomada(lead, !!precos[lead.id]) ?? "interesse",
    }));
}

/// Resumo do combinado conforme o status atual do lead.
export function combinadoDoLead(lead: Pick<LeadRetomada, "status">): string {
  if (lead.status === "respondeu") return "Respondeu; a conversa terminou sem fechar.";
  if (lead.status === "reuniao") return "Reunião marcada; ainda não fechou.";
  if (lead.status === "encaminhou")
    return "Encaminhou para quem decide; sem retorno registrado.";
  if (lead.status === "perdeu") return "Disse que não.";
  if (lead.status === "visto") return "Viu a mensagem e não respondeu.";
  if (lead.status === "enviado") return "Recebeu a mensagem e não respondeu.";
  return "";
}

export type EntradaNovoInteressado = {
  usuario_id: string;
  nome: string;
  telefone: string;
  nicho?: string;
  data: string;
  observacao?: string;
  camada: "padrao" | "premium";
};

export type LinhaNovoInteressado = {
  usuario_id: string;
  slug: string;
  nome: string;
  nicho: string | null;
  telefone: string;
  whatsapp: string;
  observacao: string | null;
  status: "respondeu";
  enviado_em: string;
  camada: "padrao" | "premium";
};

/// Valida e monta somente os campos necessários para inserir um interessado.
export function validarNovoInteressado(
  entrada: EntradaNovoInteressado,
):
  | { ok: true; linha: LinhaNovoInteressado }
  | { ok: false; erro: string } {
  const nome = String(entrada?.nome ?? "").trim();
  const telefone = String(entrada?.telefone ?? "").trim();
  const data = String(entrada?.data ?? "");
  if (nome.length < 2) return { ok: false, erro: "Informe um nome com pelo menos 2 letras." };
  if (telefone.replace(/\D/g, "").length < 10)
    return { ok: false, erro: "Informe um telefone com pelo menos 10 dígitos." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(new Date(`${data}T12:00:00-03:00`).getTime()))
    return { ok: false, erro: "Informe uma data válida para a última conversa." };
  if (!entrada.usuario_id) return { ok: false, erro: "Não foi possível identificar o usuário." };
  if (entrada.camada !== "padrao" && entrada.camada !== "premium")
    return { ok: false, erro: "Selecione uma camada válida." };

  const slugNome = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const linha: LinhaNovoInteressado = {
    usuario_id: entrada.usuario_id,
    slug: `interessado-${slugNome}-${Date.now().toString(36)}`,
    nome,
    nicho: String(entrada.nicho ?? "").trim() || null,
    telefone,
    whatsapp: telefone,
    observacao: String(entrada.observacao ?? "").trim() || null,
    status: "respondeu",
    enviado_em: new Date(`${data}T12:00:00-03:00`).toISOString(),
    camada: entrada.camada,
  };
  return { ok: true, linha };
}
