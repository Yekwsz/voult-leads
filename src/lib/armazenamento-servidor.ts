import { avaliarIcp } from "./icp";
import {
  paraBusca,
  paraConfig,
  paraDiagnostico,
  paraHistorico,
  paraLead,
} from "./mapear";
import type {
  LinhaDiagnostico,
  LinhaLead,
  LinhaPerfil,
  LinhaProspeccao,
} from "./mapear";
import { clienteServidor } from "./supabase/servidor";
import type {
  Busca,
  Config,
  DesempenhoAbordagem,
  Diagnostico,
  Lead,
  RegistroHistorico,
} from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  A PRIMEIRA CARGA ACONTECE NO SERVIDOR
/// ══════════════════════════════════════════════════════════════
///
///  A lista chega dentro do HTML, já pronta. A alternativa seria montar a
///  tela vazia e pedir os dados depois de ela aparecer, o que custa uma
///  ida e volta e um instante de tela vazia toda vez que a pessoa abre o
///  painel.
///
///  São três consultas em paralelo mais uma para o diagnóstico, que é
///  cache global e depende dos negócios que os leads apontam. Nenhuma
///  delas depende de filtro escrito à mão para proteger dado: a Row Level
///  Security já limita cada tabela ao dono.

export type EstadoInicial = {
  leads: Lead[];
  historico: RegistroHistorico[];
  config: Config;
  busca: Busca;
  desempenho: DesempenhoAbordagem[];
};

const RESPONDEU = new Set(["respondeu", "em_negociacao", "fechou", "perdeu"]);
const INTERESSADO = new Set(["em_negociacao", "fechou"]);

/// ══════════════════════════════════════════════════════════════
///  QUAL ABORDAGEM FAZ A PESSOA RESPONDER
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele em 21/09/2026: medir a taxa de resposta por tipo de
///  oportunidade, para saber o que funciona em vez de adivinhar. Cada
///  lead contatado conta uma vez, pela mensagem mais recente escrita para
///  ele; quem foi contatado antes do analista existir entra como "sem
///  análise", que é a base de comparação: o modelo antigo.
function medirDesempenho(
  leads: Lead[],
  negocioDoLead: Map<string, string>,
  tipoPorNegocio: Map<string, string>,
): DesempenhoAbordagem[] {
  const porTipo = new Map<string, DesempenhoAbordagem>();
  for (const lead of leads) {
    const estados = Object.values(lead.canais);
    const contatado = estados.some(
      (c) => c.status !== "nao_contatado" && c.status !== "numero_vazio",
    );
    if (!contatado || !lead.id) continue;

    const negocioId = negocioDoLead.get(lead.id);
    const tipo = (negocioId && tipoPorNegocio.get(negocioId)) || "sem_analise";
    const linha = porTipo.get(tipo) ?? {
      tipo,
      enviadas: 0,
      respostas: 0,
      interessados: 0,
    };
    linha.enviadas += 1;
    if (estados.some((c) => RESPONDEU.has(c.status))) linha.respostas += 1;
    if (estados.some((c) => INTERESSADO.has(c.status))) linha.interessados += 1;
    porTipo.set(tipo, linha);
  }
  return [...porTipo.values()].sort((a, b) => b.enviadas - a.enviadas);
}

const CAMPOS_PERFIL = `
  nome, whatsapp_proprio, instagram_username, canal_preferido,
  modelos_customizados, tamanho_texto, contraste_alto, reduzir_movimento,
  busca_cidade, busca_uf, busca_nichos, busca_quantidade, busca_alvo
`;

const CAMPOS_LEAD = `
  id, negocio_id, anotacao, criado_em,
  negocios ( id, place_id, fonte, nome, endereco, cidade, uf, telefone,
             telefone_origem, site, instagram, email, nota, total_avaliacoes, categoria ),
  canais_lead ( canal, identificador, status, contatado_em, retornos, ultimo_retorno_em )
`;

const CAMPOS_DIAGNOSTICO = `
  negocio_id, alcancavel, tempo_carregamento_ms, tem_viewport, tem_whatsapp,
  tem_title, tem_meta_description, tem_https, erro, rodado_em
`;

export async function carregarPainel(
  usuarioId: string,
): Promise<EstadoInicial> {
  const supabase = await clienteServidor();

  const [perfil, leads, prospeccoes, dossies] = await Promise.all([
    supabase
      .from("perfis")
      .select(CAMPOS_PERFIL)
      .eq("id", usuarioId)
      .maybeSingle(),
    supabase
      .from("leads")
      .select(CAMPOS_LEAD)
      .eq("usuario_id", usuarioId)
      // Ordem de entrada: a lista cresce por baixo a cada busca, que é
      // como ela se comportava antes de existir banco.
      .order("criado_em", { ascending: true }),
    supabase
      .from("prospeccoes")
      .select("id, lead_id, lead_nome, canal, status, em")
      .eq("usuario_id", usuarioId)
      .order("em", { ascending: false })
      .limit(500),
    // Só o tipo de cada mensagem, sem o texto: é para a tabela de
    // desempenho, e o dossiê inteiro pesaria na primeira carga.
    supabase
      .from("dossies")
      .select("negocio_id, oportunidade, criado_em")
      .order("criado_em", { ascending: false })
      .limit(2000),
  ]);

  const linhasLead = (leads.data ?? []) as unknown as LinhaLead[];

  // A mensagem mais recente de cada negócio decide o tipo dele.
  const tipoPorNegocio = new Map<string, string>();
  for (const d of (dossies.data ?? []) as {
    negocio_id: string;
    oportunidade: string;
  }[]) {
    if (!tipoPorNegocio.has(d.negocio_id)) {
      tipoPorNegocio.set(d.negocio_id, d.oportunidade);
    }
  }
  const negocioDoLead = new Map(linhasLead.map((l) => [l.id, l.negocio_id]));

  // O diagnóstico não é do lead, é do negócio: dois usuários que encontram
  // a mesma empresa leem a mesma medição, feita uma vez só.
  const negocioIds = [...new Set(linhasLead.map((l) => l.negocio_id))];
  const diagnosticoPorNegocio = new Map<string, Diagnostico>();

  if (negocioIds.length > 0) {
    const { data } = await supabase
      .from("diagnosticos_recentes")
      .select(CAMPOS_DIAGNOSTICO)
      .in("negocio_id", negocioIds);

    for (const linha of (data ?? []) as unknown as LinhaDiagnostico[]) {
      const dono = linhasLead.find((l) => l.negocio_id === linha.negocio_id);
      const placeId = dono?.negocios?.place_id;
      if (placeId) {
        diagnosticoPorNegocio.set(
          linha.negocio_id,
          paraDiagnostico(linha, placeId),
        );
      }
    }
  }

  // ═══════════════════════════════════════════════════════════
  //  O LEAD QUE ENTROU ANTES DOS FILTROS
  // ═══════════════════════════════════════════════════════════
  //
  //  A lista dele tem leads gravados antes do ICP existir: Farm, Farmácias
  //  São João, Bodytech, a OAB de Londrina, um setor da UFPR. Nada é
  //  apagado; o motivo vai junto e a tela esconde esses por padrão, com um
  //  botão para mostrar. Calculado aqui, no servidor, para o classificador
  //  não ir para o navegador.
  const montados = linhasLead
    .map((linha) =>
      paraLead(linha, diagnosticoPorNegocio.get(linha.negocio_id) ?? null),
    )
    .filter((l): l is Lead => l !== null)
    .map((l) => ({ ...l, foraDoPerfil: avaliarIcp(l.negocio).descartar }));

  const placeIdPorLead = new Map(
    linhasLead
      .filter((l) => l.negocios)
      .map((l) => [l.id, l.negocios!.place_id] as const),
  );

  // ═══════════════════════════════════════════════════════════
  //  ERRO ENGOLIDO VIRA GRÁFICO VAZIO SEM EXPLICAÇÃO
  // ═══════════════════════════════════════════════════════════
  //
  //  Ele avisou em 11/09/2026 que o gráfico de contatos por dia não
  //  aparecia. Conferido no banco: 174 registros, todos dele, de 30/08 a
  //  10/09, com a política de acesso correta e as colunas certas.
  //
  //  Ou seja, o dado existe e mesmo assim a tela mostrava catorze barras
  //  no chão. A razão de isso ser indetectável é o `?? []` logo abaixo:
  //  ele transforma consulta que falhou em lista vazia, e lista vazia
  //  desenha um gráfico perfeitamente válido dizendo que ele nunca
  //  contatou ninguém.
  //
  //  Agora o erro aparece no log do servidor, com o motivo. Continua sem
  //  derrubar a tela, porque perder os leads por causa do gráfico seria
  //  pior, mas deixa de ser invisível.
  if (prospeccoes.error) {
    console.warn(
      "Não consegui ler o histórico de prospecções:",
      prospeccoes.error.message,
    );
  }
  if (leads.error) {
    console.warn("Não consegui ler os leads:", leads.error.message);
  }

  const linhaPerfil = (perfil.data ?? null) as unknown as LinhaPerfil | null;

  return {
    leads: montados,
    historico: paraHistorico(
      (prospeccoes.data ?? []) as unknown as LinhaProspeccao[],
      placeIdPorLead,
    ),
    config: paraConfig(linhaPerfil),
    busca: paraBusca(linhaPerfil),
    desempenho: medirDesempenho(montados, negocioDoLead, tipoPorNegocio),
  };
}
