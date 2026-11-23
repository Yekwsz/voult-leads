import { classificarTelefone, normalizarTelefone } from "./whatsapp";

export { normalizarTelefone as normalizarTelefoneBr };

/// ══════════════════════════════════════════════════════════════
///  O DONO PELO CNPJ
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele em 09/11/2026: o telefone do mapa cai em chatbot ou
///  secretária, e quem fecha é o dono. O cadastro do CNPJ é público e traz
///  o quadro de sócios (QSA), o telefone e o e-mail que a própria empresa
///  declarou à Receita.
///
///  O site da Receita tem captcha e não é tocado. Os dados vêm das APIs
///  abertas que espelham a base pública: BrasilAPI e, se ela falhar,
///  minhareceita.org (mesmo formato de resposta).
///
///  LGPD: é dado público de empresa, usado para contato comercial B2B. O
///  CPF do sócio nunca é lido (a API já devolve mascarado) e o número que
///  sobra no fim da razão social do MEI é cortado antes de qualquer
///  gravação.

export type Socio = { nome: string; qualificacao: string };

export type DadosCnpj = {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  situacao: string;
  municipio: string;
  uf: string;
  cep: string;
  logradouro: string;
  numero: string;
  telefones: string[];
  email: string | null;
  socios: Socio[];
  /// Descrição da atividade principal (CNAE), para conferir o ramo.
  atividade: string;
  /// MEI ou empresário individual: o dono é a própria razão social.
  individual: boolean;
  /// "MICRO EMPRESA", "EMPRESA DE PEQUENO PORTE", "DEMAIS" ou vazio.
  porte: string;
};

/// O que o negócio já tem e que serve para conferir o CNPJ.
export type NegocioParaCnpj = {
  nome: string;
  endereco: string;
  cidade: string;
  uf: string;
  telefone: string | null;
  /// Ramo do lead ("Odontologia"), quando se sabe.
  ramo?: string | null;
};

// ─── CNPJ ────────────────────────────────────────────────────

export function validarCnpj(bruto: string): boolean {
  const d = bruto.replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const digito = (base: string) => {
    let peso = base.length === 12 ? 5 : 6;
    let soma = 0;
    for (const c of base) {
      soma += Number(c) * peso;
      peso = peso === 2 ? 9 : peso - 1;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(d.slice(0, 12));
  const d2 = digito(d.slice(0, 12) + d1);
  return d.endsWith(`${d1}${d2}`);
}

/// CNPJs válidos no texto, sem repetir, na ordem em que aparecem. Aceita
/// "28.833.734/0001-70" e os 14 dígitos colados; o dígito verificador
/// descarta número de pedido e telefone que só parecem CNPJ.
export function extrairCnpjs(texto: string): string[] {
  const achados: string[] = [];
  const padrao = /(?<!\d)(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})(?!\d)/g;
  for (const m of texto.matchAll(padrao)) {
    const d = m[1].replace(/\D/g, "");
    if (validarCnpj(d) && !achados.includes(d)) achados.push(d);
  }
  return achados;
}

// ─── Resposta da API ─────────────────────────────────────────

type Bruto = Record<string, unknown>;
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/// "FELIPE CHARCZUK VIANA" vira "Felipe Charczuk Viana". O número no fim da
/// razão social do MEI é o CPF do dono: sai aqui, antes de tudo.
export function nomeLegivel(bruto: string): string {
  const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
  return bruto
    .replace(/[\d./*-]+/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((p, i) =>
      i > 0 && PARTICULAS.has(p) ? p : p[0].toUpperCase() + p.slice(1),
    )
    .join(" ");
}

/// BrasilAPI e minhareceita devolvem o mesmo formato. Os campos de CPF
/// (`cnpj_cpf_do_socio`, `cpf_representante_legal`) não são lidos.
export function mapearRespostaCnpj(json: unknown): DadosCnpj | null {
  if (!json || typeof json !== "object") return null;
  const r = json as Bruto;
  const cnpj = String(r.cnpj ?? "").replace(/\D/g, "");
  if (!validarCnpj(cnpj)) return null;

  const telefones = [r.ddd_telefone_1, r.ddd_telefone_2]
    .map((t) => normalizarTelefone(texto(t) || null))
    .filter((t): t is string => !!t)
    .filter((t, i, todos) => todos.indexOf(t) === i);

  const socios: Socio[] = (Array.isArray(r.qsa) ? (r.qsa as Bruto[]) : [])
    .map((s) => ({
      nome: nomeLegivel(texto(s.nome_socio)),
      qualificacao: texto(s.qualificacao_socio),
    }))
    .filter((s) => s.nome);

  const natureza = texto(r.natureza_juridica).toLowerCase();
  const individual =
    r.opcao_pelo_mei === true || natureza.includes("(individual)");

  const email = texto(r.email).toLowerCase();
  return {
    cnpj,
    razaoSocial: texto(r.razao_social),
    nomeFantasia: texto(r.nome_fantasia),
    situacao: texto(r.descricao_situacao_cadastral).toUpperCase(),
    municipio: texto(r.municipio),
    uf: texto(r.uf).toUpperCase(),
    cep: String(r.cep ?? "").replace(/\D/g, ""),
    logradouro: texto(r.logradouro),
    numero: texto(r.numero),
    telefones,
    email: email.includes("@") ? email : null,
    socios,
    atividade: texto(r.cnae_fiscal_descricao),
    individual,
    porte: texto(r.porte).toUpperCase(),
  };
}

/// Terceira fonte (23/11/2026): a API aberta da CNPJá (open.cnpja.com), usada
/// quando a BrasilAPI e a minhareceita estão fora do ar (as duas deram 503
/// juntas). Formato diferente, mesmo resultado.
export function mapearRespostaCnpja(json: unknown): DadosCnpj | null {
  if (!json || typeof json !== "object") return null;
  const r = json as Bruto;
  const cnpj = String(r.taxId ?? "").replace(/\D/g, "");
  if (!validarCnpj(cnpj)) return null;
  const empresa = (r.company ?? {}) as Bruto;
  const endereco = (r.address ?? {}) as Bruto;
  const de = (v: unknown, campo: string) => texto(((v ?? {}) as Bruto)[campo]);
  const telefones = (Array.isArray(r.phones) ? (r.phones as Bruto[]) : [])
    .map((p) => normalizarTelefone(`${texto(p.area)}${texto(p.number)}`))
    .filter((t): t is string => !!t)
    .filter((t, i, todos) => todos.indexOf(t) === i);
  const socios: Socio[] = (Array.isArray(empresa.members) ? (empresa.members as Bruto[]) : [])
    .map((m) => ({ nome: nomeLegivel(de(m.person, "name")), qualificacao: de(m.role, "text") }))
    .filter((x) => x.nome);
  const sigla = de(empresa.size, "acronym").toUpperCase();
  const porte = sigla === "ME" ? "MICRO EMPRESA" : sigla === "EPP" ? "EMPRESA DE PEQUENO PORTE" : sigla;
  const primeiroEmail = Array.isArray(r.emails) ? (r.emails[0] as Bruto | undefined) : undefined;
  const email = texto(primeiroEmail?.address).toLowerCase();
  return {
    cnpj,
    razaoSocial: texto(empresa.name),
    nomeFantasia: texto(r.alias),
    situacao: de(r.status, "text").toUpperCase(),
    municipio: texto(endereco.city),
    uf: texto(endereco.state).toUpperCase(),
    cep: String(endereco.zip ?? "").replace(/\D/g, ""),
    logradouro: texto(endereco.street),
    numero: texto(endereco.number),
    telefones,
    email: email.includes("@") ? email : null,
    socios,
    atividade: de(r.mainActivity, "text"),
    individual:
      de(empresa.nature, "text").toLowerCase().includes("(individual)") ||
      ((empresa.simei ?? {}) as Bruto).optant === true,
    porte,
  };
}

// ─── Quem é o dono ───────────────────────────────────────────

function prioridade(qualificacao: string): number {
  const q = normalizar(qualificacao);
  if (q.includes("administrador") || q.includes("titular") || q.includes("empresario")) return 0;
  if (q.includes("presidente") || q.includes("diretor")) return 1;
  if (q.includes("socio")) return 2;
  return 3;
}

/// O sócio cujo nome aparece no nome do negócio ("Dra. Iguiane Fontana")
/// vem antes; depois, o administrador antes do sócio.
export function donoDoCnpj(dados: DadosCnpj, nomeNegocio = ""): Socio | null {
  if (dados.socios.length > 0) {
    const doNegocio = new Set(palavras(nomeEssencial(nomeNegocio)));
    const emComum = (s: Socio) =>
      palavras(s.nome).filter((p) => p.length >= 4 && doNegocio.has(p)).length;
    return [...dados.socios].sort(
      (a, b) =>
        emComum(b) - emComum(a) ||
        prioridade(a.qualificacao) - prioridade(b.qualificacao),
    )[0];
  }
  if (dados.individual) {
    const nome = nomeLegivel(dados.razaoSocial);
    if (nome) return { nome, qualificacao: "Titular" };
  }
  return null;
}

// ─── Qual CNPJ é deste negócio ───────────────────────────────

const VAZIAS = new Set([
  "de", "da", "do", "das", "dos", "e", "the", "ltda", "me", "epp",
  "eireli", "sa", "cia", "comercio", "comercial", "servicos", "dr", "dra",
]);

/// "Sofia Horn | Dentista Lajeado | Tratamento de canal" vira "Sofia Horn".
/// O nome do Google vem cheio de palavra-chave depois de "|" ou " - ", e
/// isso nem está no CNPJ nem ajuda a busca.
export function nomeEssencial(nome: string): string {
  const primeiro = nome.split(/\s*\|\s*|\s+[-–—]\s+/)[0].trim();
  return primeiro || nome.trim();
}

function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function palavras(s: string): string[] {
  return normalizar(s)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 2 && !VAZIAS.has(p));
}

/// De 0 a 1: quanto do nome do negócio aparece no nome fantasia ou na
/// razão social.
export function semelhancaNome(nome: string, dados: DadosCnpj): number {
  const doNegocio = [...new Set(palavras(nomeEssencial(nome)))];
  if (doNegocio.length === 0) return 0;
  const doCnpj = new Set(palavras(`${dados.nomeFantasia} ${dados.razaoSocial}`));
  return doNegocio.filter((p) => doCnpj.has(p)).length / doNegocio.length;
}

/// De 0 a 1: o CEP, ou a rua e o número da Receita, no endereço do mapa.
export function semelhancaEndereco(endereco: string, dados: DadosCnpj): number {
  const alvo = normalizar(endereco);
  // CEP terminado em 000 é o da cidade inteira (Flores da Cunha, 95270-000):
  // não diz que é o mesmo lugar.
  const cepProprio = dados.cep.length === 8 && !dados.cep.endsWith("000");
  if (cepProprio && alvo.replace(/\D/g, "").includes(dados.cep)) return 1;
  // "Avenida Guilherme Schell" e "Av. Guilherme Schell" são a mesma rua.
  const TIPOS = /^(rua|r|avenida|av|travessa|tv|estrada|rodovia|alameda|praca|largo)$/;
  const rua = palavras(dados.logradouro).filter((p) => !TIPOS.test(p));
  if (rua.length === 0) return 0;
  const doEndereco = new Set(palavras(endereco));
  if (!rua.every((p) => doEndereco.has(p))) return 0;
  const numero = dados.numero.replace(/\D/g, "");
  return numero && new RegExp(`(^|\\D)${numero}(\\D|$)`).test(alvo) ? 1 : 0.6;
}

/// O ramo do lead e a atividade do CNPJ têm um radical em comum
/// ("Odontologia" e "Atividade odontológica"). Sem ramo ou sem atividade,
/// não dá para dizer que não é, e passa.
export function mesmoRamo(ramo: string | null | undefined, atividade: string): boolean {
  const radicais = (t: string) =>
    new Set(palavras(t).filter((p) => p.length >= 5).map((p) => p.slice(0, 5)));
  const doRamo = radicais(ramo ?? "");
  const daAtividade = radicais(atividade);
  if (doRamo.size === 0 || daAtividade.size === 0) return true;
  return [...doRamo].some((r) => daAtividade.has(r));
}

export function mesmaCidade(negocio: NegocioParaCnpj, dados: DadosCnpj): boolean {
  const a = normalizar(negocio.cidade).trim();
  const b = normalizar(dados.municipio).trim();
  if (!a || a !== b) return false;
  return !negocio.uf || !dados.uf || negocio.uf.toUpperCase() === dados.uf;
}

/// De onde o CNPJ veio, do mais confiável para o menos.
///   informado  ele colou no card: basta a cidade igual e a empresa ativa
///   site       rodapé do site da empresa: algo em comum (nome ou rua),
///              senão é o CNPJ da agência que fez o site
///   busca      busca na web: metade do nome, ou parte dele com o endereço
export type FonteCnpj = "informado" | "site" | "busca";

export function pontuarCandidato(
  negocio: NegocioParaCnpj,
  dados: DadosCnpj,
  fonte: FonteCnpj = "busca",
): number {
  if (!mesmaCidade(negocio, dados) || dados.situacao !== "ATIVA") return 0;
  const nome = semelhancaNome(negocio.nome, dados);
  const endereco = semelhancaEndereco(negocio.endereco, dados);
  const pontos = 0.6 * nome + 0.3 * endereco + 0.1;
  // Nome só em parte (um sobrenome) com atividade de outro ramo é outra
  // empresa: "Sofia Horn" dentista e "Hoppe & Horn Advocacia" no mesmo
  // prédio; "Carolina Gavazzoni" e o "Matadouro Gavazzoni".
  if (fonte !== "informado" && nome < 1 && !mesmoRamo(negocio.ramo, dados.atividade)) return 0;
  if (fonte === "informado") return Math.max(pontos, PONTOS_MINIMOS);
  if (fonte === "site" && (nome > 0 || endereco > 0)) return Math.max(pontos, PONTOS_MINIMOS);
  if (nome >= 0.5 || (nome > 0 && endereco === 1)) return pontos;
  return 0;
}

export const PONTOS_MINIMOS = 0.55;

export type Candidato = { dados: DadosCnpj; fonte: FonteCnpj };
export type Escolha = Candidato & { pontos: number };

export function escolherCnpj(
  negocio: NegocioParaCnpj,
  candidatos: Candidato[],
): Escolha | null {
  let melhor: Escolha | null = null;
  for (const c of candidatos) {
    const pontos = pontuarCandidato(negocio, c.dados, c.fonte);
    if (pontos >= PONTOS_MINIMOS && (!melhor || pontos > melhor.pontos)) {
      melhor = { ...c, pontos };
    }
  }
  return melhor;
}

// ─── Telefone do cadastro ────────────────────────────────────

/// O celular do cadastro vence o fixo. Vira o principal só quando é
/// celular (abre WhatsApp) e é outro número, diferente do atendimento.
export function decidirTelefone(
  atual: string | null,
  telefones: string[],
): { donoTelefone: string | null; virarPrincipal: boolean } {
  const celular = telefones.find((t) => classificarTelefone(t) === "celular");
  const donoTelefone = celular ?? telefones[0] ?? null;
  const virarPrincipal =
    !!celular && normalizarTelefone(atual) !== normalizarTelefone(celular);
  return { donoTelefone, virarPrincipal };
}

// ─── Rede ────────────────────────────────────────────────────

type Buscar = typeof fetch;

const CACHE_MS = 24 * 3_600_000;
const cache = new Map<string, { em: number; dados: DadosCnpj | null }>();

/// Uma consulta por vez, com 400 ms entre elas: a BrasilAPI devolve 429
/// em rajada.
let fila: Promise<unknown> = Promise.resolve();
function emFila<T>(tarefa: () => Promise<T>): Promise<T> {
  const proxima = fila.then(tarefa, tarefa);
  const pausa = () => new Promise((r) => setTimeout(r, 400));
  fila = proxima.then(pausa, pausa);
  return proxima;
}

async function pedirJson(
  url: string,
  buscar: Buscar,
): Promise<unknown | "nao_existe" | null> {
  try {
    const r = await buscar(url, {
      signal: AbortSignal.timeout(8_000),
      headers: { Accept: "application/json", "User-Agent": "voult-leads" },
    });
    if (r.status === 404) return "nao_existe";
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export async function consultarCnpj(
  cnpj: string,
  buscar: Buscar = fetch,
): Promise<DadosCnpj | null> {
  const d = cnpj.replace(/\D/g, "");
  if (!validarCnpj(d)) return null;
  const guardado = cache.get(d);
  if (guardado && Date.now() - guardado.em < CACHE_MS) return guardado.dados;

  const dados = await emFila(async () => {
    const brasil = await pedirJson(`https://brasilapi.com.br/api/cnpj/v1/${d}`, buscar);
    if (brasil === "nao_existe") return null;
    const mapeado = brasil ? mapearRespostaCnpj(brasil) : null;
    if (mapeado) return mapeado;
    const reserva = await pedirJson(`https://minhareceita.org/${d}`, buscar);
    const daReserva = reserva && reserva !== "nao_existe" ? mapearRespostaCnpj(reserva) : null;
    if (daReserva) return daReserva;
    const cnpja = await pedirJson(`https://open.cnpja.com/office/${d}`, buscar);
    return cnpja && cnpja !== "nao_existe" ? mapearRespostaCnpja(cnpja) : null;
  });
  // Falha de rede não fica no cache: só resposta de verdade.
  if (dados) cache.set(d, { em: Date.now(), dados });
  return dados;
}

/// Chaves das APIs de busca. Só APIs oficiais: raspar a página de
/// resultados do Bing ou do DuckDuckGo esbarra na proteção contra robô
/// (medido em 09/11/2026: DuckDuckGo devolve desafio, Bing devolve
/// resultados sem relação), e contornar isso não é caminho.
export type ChavesBusca = {
  /// Serper (Google Search), a mesma que os scripts de lead já usam.
  serper?: string;
  /// Brave Search API, plano grátis de 2.000 por mês.
  brave?: string;
};

/// CNPJs que a busca na web associa ao nome e à cidade. Serper primeiro;
/// Brave se a Serper não trouxer nada. Sem chave nenhuma, não busca.
export async function cnpjsNaWeb(
  negocio: NegocioParaCnpj,
  chaves: ChavesBusca = {},
  buscar: Buscar = fetch,
): Promise<string[]> {
  const termo = `${nomeEssencial(negocio.nome)} ${negocio.cidade} CNPJ`;
  const pedidos: (() => Promise<Response>)[] = [];
  if (chaves.serper) {
    pedidos.push(() =>
      buscar("https://google.serper.dev/search", {
        method: "POST",
        signal: AbortSignal.timeout(8_000),
        headers: { "X-API-KEY": chaves.serper!, "Content-Type": "application/json" },
        body: JSON.stringify({ q: termo, gl: "br", hl: "pt-br", num: 10 }),
      }),
    );
  }
  if (chaves.brave) {
    pedidos.push(() =>
      buscar(
        `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(termo)}&country=br&search_lang=pt-br&count=10`,
        {
          signal: AbortSignal.timeout(8_000),
          headers: { Accept: "application/json", "X-Subscription-Token": chaves.brave! },
        },
      ),
    );
  }
  for (const pedir of pedidos) {
    try {
      const r = await pedir();
      if (!r.ok) continue;
      const achados = extrairCnpjs(textoDaPagina(await r.text())).slice(0, 5);
      if (achados.length > 0) return achados;
    } catch {
      // A próxima fonte tenta.
    }
  }
  return [];
}

/// HTML para texto corrido: sem script, sem tags, entidades comuns trocadas.
export function textoDaPagina(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");
}

/// ══════════════════════════════════════════════════════════════
///  CHANCE DE FALAR DIRETO COM O DONO (23/11/2026)
/// ══════════════════════════════════════════════════════════════
///
///  Pedido do Pietro: os telefones caem em recepção e chatbot. A chance sobe
///  quando o negócio é do tamanho de uma pessoa (MEI, empresário individual,
///  um sócio só, microempresa) e o telefone do cadastro é celular, e cai em
///  empresa grande, onde o número do cadastro costuma ser de recepção.
export type ChanceDono = { pontos: number; nivel: "alta" | "media" | "baixa"; motivos: string[] };

export function chanceDeFalarComDono(
  dados: DadosCnpj,
  donoTelefone: string | null,
  nomeNegocio = "",
): ChanceDono {
  let pontos = 0;
  const motivos: string[] = [];
  if (dados.individual) {
    pontos += 40;
    motivos.push("MEI ou empresário individual");
  } else if (dados.socios.length === 1) {
    pontos += 25;
    motivos.push("um sócio só");
  } else if (dados.socios.length === 2) {
    pontos += 15;
    motivos.push("dois sócios");
  }
  if (dados.porte.includes("MICRO")) {
    pontos += 15;
    motivos.push("microempresa");
  } else if (dados.porte.includes("PEQUENO")) {
    pontos += 5;
    motivos.push("empresa de pequeno porte");
  } else if (dados.porte.includes("DEMAIS")) {
    pontos -= 25;
    motivos.push("empresa grande, número provavelmente de recepção");
  }
  if (donoTelefone && classificarTelefone(donoTelefone) === "celular") {
    pontos += 25;
    motivos.push("celular no cadastro");
  } else if (donoTelefone) {
    motivos.push("telefone do cadastro é fixo");
  }
  const dono = donoDoCnpj(dados, nomeNegocio);
  const doNegocio = new Set(palavras(nomeEssencial(nomeNegocio)));
  if (dono && palavras(dono.nome).some((p) => p.length >= 4 && doNegocio.has(p))) {
    pontos += 10;
    motivos.push("o nome do dono está no nome do negócio");
  }
  pontos = Math.max(0, Math.min(100, pontos));
  return { pontos, nivel: pontos >= 70 ? "alta" : pontos >= 40 ? "media" : "baixa", motivos };
}

export type ResultadoDono =
  | { achou: false; motivo: "sem_cnpj" | "nao_bateu" }
  | {
      achou: true;
      cnpj: string;
      razaoSocial: string;
      situacao: string;
      dono: Socio | null;
      telefones: string[];
      email: string | null;
      donoTelefone: string | null;
      virarPrincipal: boolean;
      pontos: number;
      fonte: FonteCnpj;
      chance: ChanceDono;
    };

export type OpcoesDono = {
  /// HTML da página inicial do site da empresa, se houver.
  htmlSite?: string | null;
  /// CNPJ que ele colou no card.
  cnpjInformado?: string | null;
  /// Chaves das APIs de busca na web.
  chaves?: ChavesBusca;
  buscar?: Buscar;
};

/// O caminho inteiro: o CNPJ colado, o do rodapé do site e o da busca na
/// web, nessa ordem de confiança; consulta cada um e fica com o que bate.
export async function acharDono(
  negocio: NegocioParaCnpj,
  opcoes: OpcoesDono = {},
): Promise<ResultadoDono> {
  const buscar = opcoes.buscar ?? fetch;
  const fila: { cnpj: string; fonte: FonteCnpj }[] = [];
  const por = (lista: string[], fonte: FonteCnpj) => {
    for (const cnpj of lista)
      if (!fila.some((f) => f.cnpj === cnpj)) fila.push({ cnpj, fonte });
  };
  por(extrairCnpjs(opcoes.cnpjInformado ?? "").slice(0, 1), "informado");
  if (opcoes.htmlSite) por(extrairCnpjs(textoDaPagina(opcoes.htmlSite)).slice(0, 3), "site");
  // A busca paga cota: só quando o colado e o site não bastaram.
  if (fila.length === 0) por(await cnpjsNaWeb(negocio, opcoes.chaves, buscar), "busca");
  if (fila.length === 0) return { achou: false, motivo: "sem_cnpj" };

  const candidatos: Candidato[] = [];
  for (const f of fila) {
    const dados = await consultarCnpj(f.cnpj, buscar);
    if (dados) candidatos.push({ dados, fonte: f.fonte });
  }

  const escolha = escolherCnpj(negocio, candidatos);
  if (!escolha) return { achou: false, motivo: "nao_bateu" };
  const { dados } = escolha;
  const telefone = decidirTelefone(negocio.telefone, dados.telefones);
  const chance = chanceDeFalarComDono(dados, telefone.donoTelefone, negocio.nome);
  // Empresa grande: o celular do cadastro raramente é do dono, então não
  // vira o WhatsApp do lead.
  if (dados.porte.includes("DEMAIS")) telefone.virarPrincipal = false;
  return {
    achou: true,
    cnpj: dados.cnpj,
    razaoSocial: dados.razaoSocial,
    situacao: dados.situacao,
    dono: donoDoCnpj(dados, negocio.nome),
    telefones: dados.telefones,
    email: dados.email,
    ...telefone,
    pontos: Math.round(escolha.pontos * 100) / 100,
    fonte: escolha.fonte,
    chance,
  };
}

// ─── Lead da lista (leads_premium) ───────────────────────────

/// "R. Dr. Montaury, 419 - Centro, Flores da Cunha - RS, 95270-000, Brasil"
/// vira { cidade: "Flores da Cunha", uf: "RS" }. É o formato do Google
/// Maps que a lista guarda.
export function cidadeDoEndereco(
  endereco: string | null,
): { cidade: string; uf: string } | null {
  if (!endereco) return null;
  const achados = [...endereco.matchAll(/(?:^|,)\s*([^,]+?)\s+-\s+([A-Z]{2})\s*(?=,|$)/g)];
  const ultimo = achados.at(-1);
  if (!ultimo) return null;
  return { cidade: ultimo[1].trim(), uf: ultimo[2] };
}

export type LeadParaDono = {
  telefone: string | null;
  whatsapp: string | null;
  status: string;
  aberto_em: string | null;
};

export type MudancaDono = {
  cnpj: string | null;
  dono_nome: string | null;
  dono_qualificacao: string | null;
  dono_telefone: string | null;
  dono_email: string | null;
  dono_buscado_em: string;
  /// "alta: MEI ou empresário individual, celular no cadastro"
  dono_chance: string | null;
  whatsapp?: string;
  telefone?: string;
  telefone_origem?: "receita";
  telefone_atendimento?: string | null;
};

/// O que gravar no lead. O celular do dono só vira o WhatsApp do lead
/// enquanto ninguém falou com ele: conversa aberta ou mensagem enviada
/// ficam no número em que começaram, e o dono aparece no card do mesmo
/// jeito.
export function mudancaDoDono(
  lead: LeadParaDono,
  r: ResultadoDono,
  agora: string,
): MudancaDono {
  if (!r.achou) {
    return {
      cnpj: null,
      dono_nome: null,
      dono_qualificacao: null,
      dono_telefone: null,
      dono_email: null,
      dono_buscado_em: agora,
      dono_chance: null,
    };
  }
  const base: MudancaDono = {
    cnpj: r.cnpj,
    dono_nome: r.dono?.nome ?? null,
    dono_qualificacao: r.dono?.qualificacao ?? null,
    dono_telefone: r.donoTelefone,
    dono_email: r.email,
    dono_buscado_em: agora,
    dono_chance: `${r.chance.nivel}: ${r.chance.motivos.join(", ")}`,
  };
  const atual = lead.whatsapp || lead.telefone;
  const virar =
    !!r.donoTelefone &&
    classificarTelefone(r.donoTelefone) === "celular" &&
    normalizarTelefone(atual) !== normalizarTelefone(r.donoTelefone) &&
    r.virarPrincipal &&
    lead.status === "novo" &&
    !lead.aberto_em;
  if (!virar) return base;
  const n = normalizarTelefone(r.donoTelefone)!;
  return {
    ...base,
    whatsapp: n,
    telefone: `+55 ${n.slice(2, 4)} ${n.slice(4, 9)}-${n.slice(9)}`,
    telefone_origem: "receita",
    telefone_atendimento: lead.telefone,
  };
}
