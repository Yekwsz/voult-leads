import { clienteNavegador } from "./supabase/navegador";
import { leadParaEntrada, negocioParaEntrada } from "./mapear";
import type {
  Busca,
  CanalId,
  Config,
  Lead,
  RegistroHistorico,
  StatusCanal,
} from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  ONDE OS DADOS MORAM
/// ══════════════════════════════════════════════════════════════
///
///  No banco, por conta. Antes moravam em `localStorage`, o que significava
///  três coisas ruins: presos a um navegador, perdidos se a pessoa limpasse
///  o site, e visíveis para quem mais usasse aquele computador.
///
///  A leitura inicial acontece no servidor (armazenamento-servidor.ts) e
///  chega pronta na primeira renderização. Este arquivo cuida do que muda
///  depois: status de canal, histórico e preferências.
///
///  Quem garante que ninguém enxerga a lista do outro NÃO é este arquivo:
///  é a Row Level Security do Postgres. Aqui é só a chamada.

// ── Status de canal ───────────────────────────────────────────

/// Marca o canal de um lead. `contatadoEm` guarda a data do primeiro
/// contato e não é reescrito a cada mudança de status: a pergunta que
/// importa é "quando falei com essa pessoa", não "quando mexi na ficha".
export async function salvarCanal(
  leadId: string,
  canal: CanalId,
  status: StatusCanal,
  contatadoEm: string | null,
) {
  const { error } = await clienteNavegador()
    .from("canais_lead")
    .update({ status, contatado_em: contatadoEm })
    .eq("lead_id", leadId)
    .eq("canal", canal);

  if (error) throw new Error(error.message);
}

/// Mais um retorno enviado neste canal. A fila de retorno conta os dias a
/// partir de `ultimo_retorno_em` e para depois do segundo.
export async function registrarRetorno(
  leadId: string,
  canal: CanalId,
  retornos: number,
  quando: string,
) {
  const { error } = await clienteNavegador()
    .from("canais_lead")
    .update({ retornos, ultimo_retorno_em: quando })
    .eq("lead_id", leadId)
    .eq("canal", canal);

  if (error) throw new Error(error.message);
}

/// A mensagem que saiu de verdade, com as mudanças que ele fez à mão. É o
/// que o retorno vai lembrar ("te mandei uma mensagem sobre..."), e é o
/// que ele consulta quando a pessoa responde "o que você viu no meu
/// negócio?".
export async function marcarDossieEnviado(dossieId: string, texto: string) {
  const { error } = await clienteNavegador()
    .from("dossies")
    .update({
      enviada_em: new Date().toISOString(),
      mensagem_enviada: texto.slice(0, 4000),
    })
    .eq("id", dossieId);

  if (error) throw new Error(error.message);
}

/// O histórico é acrescentado, nunca reescrito: é o registro do que foi
/// feito, e é o que evita abordar a mesma pessoa duas vezes.
export async function registrarProspeccao(
  usuarioId: string,
  registro: {
    leadId: string;
    leadNome: string;
    canal: CanalId;
    status: StatusCanal;
  },
): Promise<RegistroHistorico | null> {
  const { data, error } = await clienteNavegador()
    .from("prospeccoes")
    .insert({
      usuario_id: usuarioId,
      lead_id: registro.leadId,
      lead_nome: registro.leadNome,
      canal: registro.canal,
      status: registro.status,
    })
    .select("id, em")
    .single();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return {
    id: data.id as string,
    placeId: "",
    leadNome: registro.leadNome,
    canal: registro.canal,
    status: registro.status,
    em: data.em as string,
  };
}

export async function salvarAnotacao(leadId: string, anotacao: string) {
  const { error } = await clienteNavegador()
    .from("leads")
    .update({ anotacao })
    .eq("id", leadId);

  if (error) throw new Error(error.message);
}

// ── Preferências e última busca ───────────────────────────────

function perfilDaConfig(config: Config) {
  return {
    nome: config.remetente,
    empresa: config.empresa,
    profissao: config.profissao,
    servico: config.servico,
    whatsapp_proprio: config.whatsappProprio,
    instagram_username: config.instagramUsername,
    canal_preferido: config.canalPreferido,
    modelos_customizados: config.modelosCustomizados,
    tamanho_texto: config.tamanhoTexto,
    contraste_alto: config.contrasteAlto,
    reduzir_movimento: config.reduzirMovimento,
    mostrar_carregamento: config.mostrarCarregamento,
  };
}

function perfilDaBusca(busca: Busca) {
  return {
    busca_cidade: busca.cidade,
    busca_uf: busca.uf,
    busca_nichos: busca.nichos,
    busca_quantidade: busca.quantidade,
    busca_alvo: busca.alvo,
  };
}

/// ══════════════════════════════════════════════════════════════
///  UMA GRAVAÇÃO POR PAUSA, NÃO UMA POR TECLA
/// ══════════════════════════════════════════════════════════════
///
///  A tela de configurações chama isto a cada tecla digitada. Em
///  localStorage era de graça; contra o banco, viraria uma requisição por
///  letra. O atraso junta as alterações e manda uma vez só.
///
///  A gravação também é forçada quando a aba some, senão o que foi
///  digitado nos últimos instantes ia embora junto com ela.
let pendente: Record<string, unknown> | null = null;
let usuarioPendente: string | null = null;
let relogio: ReturnType<typeof setTimeout> | null = null;
let ouvindoSaida = false;

async function enviarPerfil() {
  if (!pendente || !usuarioPendente) return;

  const campos = pendente;
  const usuarioId = usuarioPendente;
  pendente = null;
  usuarioPendente = null;

  const { error } = await clienteNavegador()
    .from("perfis")
    .update(campos)
    .eq("id", usuarioId);

  if (error) {
    console.warn("Não consegui salvar as preferências:", error.message);
  }
}

function agendarPerfil(usuarioId: string, campos: Record<string, unknown>) {
  pendente = { ...(pendente ?? {}), ...campos };
  usuarioPendente = usuarioId;

  if (relogio) clearTimeout(relogio);
  relogio = setTimeout(() => void enviarPerfil(), 700);

  if (!ouvindoSaida && typeof window !== "undefined") {
    ouvindoSaida = true;
    window.addEventListener("pagehide", () => void enviarPerfil());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") void enviarPerfil();
    });
  }
}

export function salvarConfig(usuarioId: string, config: Config) {
  agendarPerfil(usuarioId, perfilDaConfig(config));
}

export function salvarBusca(usuarioId: string, busca: Busca) {
  agendarPerfil(usuarioId, perfilDaBusca(busca));
}

/// Canal descoberto DEPOIS da busca não existe no banco: o @ do lead sai
/// do site dele, que só é aberto no diagnóstico, e a essa altura o lead já
/// foi gravado. Esta chamada acrescenta o que falta e, de propósito, não
/// encosta no status do canal que já estava lá.
export async function sincronizarCanais(leads: Lead[]) {
  const comId = leads.filter((l) => l.id);
  if (comId.length === 0) return;

  const { error } = await clienteNavegador().rpc("sincronizar_leads", {
    entradas: comId.map(leadParaEntrada),
  });
  if (error) throw new Error(error.message);
}

// ── Lista trazida de fora ─────────────────────────────────────

/// ══════════════════════════════════════════════════════════════
///  CSV IMPORTADO TAMBÉM PRECISA DE LUGAR NO BANCO
/// ══════════════════════════════════════════════════════════════
///
///  O identificador que o importador gera é `manual-nome-linha`, que é
///  igual para duas pessoas que importem a mesma empresa na mesma linha
///  do arquivo. Como `negocios` é global, isso faria uma lista sobrescrever
///  a outra. O id da conta entra no meio para que cada importação seja
///  dela e de mais ninguém.
export async function gravarLeadsImportados(
  usuarioId: string,
  leads: Lead[],
): Promise<Lead[]> {
  const proprios = leads.map((lead) => ({
    ...lead,
    negocio: {
      ...lead.negocio,
      placeId: lead.negocio.placeId.startsWith("manual-")
        ? `manual-${usuarioId}-${lead.negocio.placeId.slice(7)}`
        : lead.negocio.placeId,
    },
  }));

  const supabase = clienteNavegador();

  const { error: erroNegocios } = await supabase.rpc("registrar_negocios", {
    entradas: proprios.map((l) => negocioParaEntrada(l.negocio, "importado")),
  });
  if (erroNegocios) throw new Error(erroNegocios.message);

  const { data: vinculos, error: erroLeads } = await supabase.rpc(
    "sincronizar_leads",
    { entradas: proprios.map(leadParaEntrada) },
  );
  if (erroLeads) throw new Error(erroLeads.message);

  const idPorPlace = new Map<string, string>(
    ((vinculos ?? []) as { chave: string; id_lead: string }[]).map((v) => [
      v.chave,
      v.id_lead,
    ]),
  );

  return proprios.map((lead) => ({
    ...lead,
    id: idPorPlace.get(lead.negocio.placeId) ?? null,
  }));
}

// ── O que ficou no navegador ──────────────────────────────────

const CHAVE_LEADS = "voult-leads:leads";
const CHAVE_HISTORICO = "voult-leads:historico";
const CHAVE_CONFIG = "voult-leads:config";
const CHAVE_BUSCA = "voult-leads:busca";
const CHAVE_MIGRADO = "voult-leads:migrado";

function lerDoNavegador<T>(chave: string, padrao: T): T {
  if (typeof window === "undefined") return padrao;
  try {
    const bruto = localStorage.getItem(chave);
    return bruto === null ? padrao : (JSON.parse(bruto) as T);
  } catch {
    return padrao;
  }
}

/// ══════════════════════════════════════════════════════════════
///  TRAZER O TRABALHO FEITO, E SÓ ELE
/// ══════════════════════════════════════════════════════════════
///
///  Quem já usava o sistema tem leads guardados no navegador. Só que
///  aqueles leads nasceram com o defeito que esta versão conserta: a
///  cidade era copiada do que a pessoa digitou, então existem registros
///  que dizem "Porto Alegre" e são de outra cidade.
///
///  Jogar isso no cache global contaminaria a lista de todo mundo. Então
///  vem só o que não dá para refazer: os leads que já foram abordados,
///  com o histórico deles. Lead intocado é uma busca de dez segundos, e a
///  busca agora confere a cidade.
export async function migrarDoNavegador(usuarioId: string): Promise<Lead[]> {
  if (typeof window === "undefined") return [];
  if (localStorage.getItem(CHAVE_MIGRADO)) return [];

  const leads = lerDoNavegador<Lead[]>(CHAVE_LEADS, []);
  const historico = lerDoNavegador<RegistroHistorico[]>(CHAVE_HISTORICO, []);
  const config = lerDoNavegador<Partial<Config> | null>(CHAVE_CONFIG, null);
  const busca = lerDoNavegador<Partial<Busca> | null>(CHAVE_BUSCA, null);

  const supabase = clienteNavegador();

  // Preferências vêm sempre: não têm nada a ver com o defeito da cidade.
  const camposPerfil: Record<string, unknown> = {};
  if (config) {
    if (typeof config.remetente === "string")
      camposPerfil.nome = config.remetente;
    if (typeof config.whatsappProprio === "string")
      camposPerfil.whatsapp_proprio = config.whatsappProprio;
    if (config.modelosCustomizados)
      camposPerfil.modelos_customizados = config.modelosCustomizados;
    if (config.tamanhoTexto) camposPerfil.tamanho_texto = config.tamanhoTexto;
    if (typeof config.contrasteAlto === "boolean")
      camposPerfil.contraste_alto = config.contrasteAlto;
    if (typeof config.reduzirMovimento === "boolean")
      camposPerfil.reduzir_movimento = config.reduzirMovimento;
  }
  if (busca) {
    if (typeof busca.cidade === "string")
      camposPerfil.busca_cidade = busca.cidade;
    if (typeof busca.uf === "string") camposPerfil.busca_uf = busca.uf;
    if (Array.isArray(busca.nichos)) camposPerfil.busca_nichos = busca.nichos;
  }
  if (Object.keys(camposPerfil).length > 0) {
    await supabase.from("perfis").update(camposPerfil).eq("id", usuarioId);
  }

  const tratados = leads.filter((lead) =>
    Object.values(lead.canais ?? {}).some(
      (c) => c && c.status !== "nao_contatado",
    ),
  );

  if (tratados.length === 0) {
    localStorage.setItem(CHAVE_MIGRADO, new Date().toISOString());
    return [];
  }

  const { error: erroNegocios } = await supabase.rpc("registrar_negocios", {
    entradas: tratados.map((l) => negocioParaEntrada(l.negocio, "navegador")),
  });
  if (erroNegocios) throw new Error(erroNegocios.message);

  const { data: vinculos, error: erroLeads } = await supabase.rpc(
    "sincronizar_leads",
    { entradas: tratados.map(leadParaEntrada) },
  );
  if (erroLeads) throw new Error(erroLeads.message);

  const idPorPlace = new Map<string, string>(
    ((vinculos ?? []) as { chave: string; id_lead: string }[]).map((v) => [
      v.chave,
      v.id_lead,
    ]),
  );

  // O status de cada canal, que `sincronizar_leads` de propósito não toca.
  for (const lead of tratados) {
    const leadId = idPorPlace.get(lead.negocio.placeId);
    if (!leadId) continue;

    for (const [canal, estado] of Object.entries(lead.canais ?? {})) {
      if (!estado || estado.status === "nao_contatado") continue;
      await supabase
        .from("canais_lead")
        .update({ status: estado.status, contatado_em: estado.contatadoEm })
        .eq("lead_id", leadId)
        .eq("canal", canal);
    }
  }

  const registros = historico
    .filter((r) => idPorPlace.has(r.placeId))
    .map((r) => ({
      usuario_id: usuarioId,
      lead_id: idPorPlace.get(r.placeId)!,
      lead_nome: r.leadNome,
      canal: r.canal,
      status: r.status,
      em: r.em,
    }));

  if (registros.length > 0) {
    await supabase.from("prospeccoes").insert(registros);
  }

  localStorage.setItem(CHAVE_MIGRADO, new Date().toISOString());

  // Volta com o id do banco em cada um: é o que permite a tela mostrar os
  // leads migrados na hora, sem recarregar a página.
  return tratados
    .filter((lead) => idPorPlace.has(lead.negocio.placeId))
    .map((lead) => ({
      ...lead,
      id: idPorPlace.get(lead.negocio.placeId)!,
    }));
}
