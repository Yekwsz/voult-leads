import { TAMANHOS_TEXTO } from "./tipos";
import { classificarTelefone } from "./whatsapp";
import type {
  Busca,
  CanaisDoLead,
  CanalId,
  Config,
  Diagnostico,
  Lead,
  Negocio,
  OrigemTelefone,
  RegistroHistorico,
  StatusCanal,
  TamanhoTexto,
} from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  A FRONTEIRA ENTRE O BANCO E A TELA
/// ══════════════════════════════════════════════════════════════
///
///  De um lado, linhas em snake_case, como o Postgres gosta. Do outro, os
///  tipos que a interface já usava antes do banco existir. Toda a tradução
///  acontece aqui e em nenhum outro lugar: é isso que permitiu trocar o
///  localStorage pelo banco sem reescrever a interface.
///
///  Nada aqui inventa dado. Campo ausente vira `null` e a tela mostra a
///  ausência, porque lead sem telefone precisa aparecer sem telefone.

export type LinhaNegocio = {
  id: string;
  place_id: string;
  fonte: string;
  nome: string;
  endereco: string;
  cidade: string;
  uf: string;
  telefone: string | null;
  telefone_origem?: string | null;
  site: string | null;
  instagram: string | null;
  email: string | null;
  nota: number | null;
  total_avaliacoes: number | null;
  categoria: string;
};

export type LinhaCanal = {
  canal: CanalId;
  identificador: string;
  status: StatusCanal;
  contatado_em: string | null;
  retornos?: number | null;
  ultimo_retorno_em?: string | null;
};

/// O que é comum aos três canais: status, primeiro contato e retornos.
function estadoDaLinha(linha: LinhaCanal) {
  return {
    status: linha.status,
    contatadoEm: linha.contatado_em,
    retornos: linha.retornos ?? 0,
    ultimoRetornoEm: linha.ultimo_retorno_em ?? null,
  };
}

export type LinhaLead = {
  id: string;
  negocio_id: string;
  anotacao: string | null;
  criado_em: string;
  negocios: LinhaNegocio | null;
  canais_lead: LinhaCanal[] | null;
};

export type LinhaDiagnostico = {
  negocio_id: string;
  alcancavel: boolean;
  tempo_carregamento_ms: number | null;
  tem_viewport: boolean | null;
  tem_whatsapp: boolean | null;
  tem_title: boolean | null;
  tem_meta_description: boolean | null;
  tem_https: boolean | null;
  erro: string | null;
  rodado_em: string;
};

export type LinhaProspeccao = {
  id: string;
  lead_id: string | null;
  lead_nome: string;
  canal: CanalId;
  status: StatusCanal;
  em: string;
};

export type LinhaPerfil = {
  nome: string | null;
  empresa: string | null;
  profissao: string | null;
  servico: string | null;
  whatsapp_proprio: string | null;
  instagram_username: string | null;
  canal_preferido: string | null;
  modelos_customizados: Record<string, string> | null;
  tamanho_texto: string | null;
  contraste_alto: boolean | null;
  reduzir_movimento: boolean | null;
  mostrar_carregamento: boolean | null;
  busca_cidade: string | null;
  busca_uf: string | null;
  busca_nichos: string[] | null;
  busca_quantidade: number | null;
  busca_alvo: string | null;
};

// ── Banco para a tela ─────────────────────────────────────────

export function paraNegocio(linha: LinhaNegocio): Negocio {
  return {
    placeId: linha.place_id,
    nome: linha.nome,
    endereco: linha.endereco,
    cidade: linha.cidade,
    uf: linha.uf,
    telefone: linha.telefone,
    telefoneOrigem: (linha.telefone_origem as OrigemTelefone | null | undefined) ?? null,
    site: linha.site,
    instagram: linha.instagram,
    email: linha.email,
    nota: linha.nota,
    totalAvaliacoes: linha.total_avaliacoes,
    categoria: linha.categoria,
  };
}

export function paraDiagnostico(
  linha: LinhaDiagnostico,
  placeId: string,
): Diagnostico {
  return {
    placeId,
    alcancavel: linha.alcancavel,
    tempoCarregamentoMs: linha.tempo_carregamento_ms,
    temViewport: linha.tem_viewport,
    temWhatsapp: linha.tem_whatsapp,
    temTitle: linha.tem_title,
    temMetaDescription: linha.tem_meta_description,
    temHttps: linha.tem_https,
    rodadoEm: linha.rodado_em,
    ...(linha.erro ? { erro: linha.erro } : {}),
  };
}

/// A chave só existe quando o canal existe, igual a `montarCanais`: é o que
/// garante que o card nunca ofereça um botão que não leva a lugar nenhum.
export function paraCanais(linhas: LinhaCanal[] | null): CanaisDoLead {
  const canais: CanaisDoLead = {};

  for (const linha of linhas ?? []) {
    if (!linha.identificador) continue;

    if (linha.canal === "whatsapp") {
      // Os leads buscados antes de 2026-08-31 têm canal de WhatsApp
      // gravado em cima de telefone fixo, porque até aquele dia
      // `montarCanais` aceitava qualquer número. Eles continuam no banco, e
      // sem este filtro o botão quebrado voltaria a aparecer na próxima vez
      // que a lista fosse carregada. Filtrar na leitura conserta o passado
      // sem mexer numa linha sequer do banco.
      if (classificarTelefone(linha.identificador) !== "celular") continue;
      canais.whatsapp = {
        numero: linha.identificador,
        ...estadoDaLinha(linha),
      };
    } else if (linha.canal === "instagram") {
      canais.instagram = {
        username: linha.identificador,
        ...estadoDaLinha(linha),
      };
    } else if (linha.canal === "email") {
      canais.email = {
        endereco: linha.identificador,
        ...estadoDaLinha(linha),
      };
    }
  }

  return canais;
}

export function paraLead(
  linha: LinhaLead,
  diagnostico: Diagnostico | null,
): Lead | null {
  // Sem o negócio embutido não existe lead. Acontece se a consulta esquecer
  // o join: melhor sumir com a linha do que montar um card sem nome.
  if (!linha.negocios) return null;

  return {
    id: linha.id,
    negocio: paraNegocio(linha.negocios),
    diagnostico,
    canais: paraCanais(linha.canais_lead),
    anotacao: linha.anotacao ?? "",
  };
}

export function paraHistorico(
  linhas: LinhaProspeccao[],
  placeIdPorLead: Map<string, string>,
): RegistroHistorico[] {
  return linhas.map((linha) => ({
    id: linha.id,
    placeId: linha.lead_id ? (placeIdPorLead.get(linha.lead_id) ?? "") : "",
    leadNome: linha.lead_nome,
    canal: linha.canal,
    status: linha.status,
    em: linha.em,
  }));
}

export function paraConfig(linha: LinhaPerfil | null): Config {
  const preferido = linha?.canal_preferido;
  const tamanho = linha?.tamanho_texto;

  return {
    remetente: linha?.nome ?? "",
    empresa: linha?.empresa ?? "",
    profissao: linha?.profissao ?? "",
    servico: linha?.servico ?? "",
    whatsappProprio: linha?.whatsapp_proprio ?? "",
    instagramUsername: linha?.instagram_username ?? null,
    canalPreferido:
      preferido === "whatsapp" || preferido === "instagram"
        ? preferido
        : "perguntar",
    modelosCustomizados: linha?.modelos_customizados ?? {},
    // O banco já recusa valor fora da lista, mas a checagem fica: valor
    // estranho aqui vira atributo estranho no <html> e prende a pessoa num
    // tamanho de texto que nenhum botão desfaz.
    tamanhoTexto: TAMANHOS_TEXTO.includes(tamanho as TamanhoTexto)
      ? (tamanho as TamanhoTexto)
      : "normal",
    contrasteAlto: linha?.contraste_alto === true,
    reduzirMovimento: linha?.reduzir_movimento === true,
    // Só é falso quando a coluna diz false. Perfil antigo, gravado antes
    // da coluna existir, vem null e cai no padrão ligado.
    mostrarCarregamento: linha?.mostrar_carregamento !== false,
  };
}

export function paraBusca(linha: LinhaPerfil | null): Busca {
  const alvo = linha?.busca_alvo;

  return {
    cidade: linha?.busca_cidade ?? "",
    uf: linha?.busca_uf ?? "",
    nichos: linha?.busca_nichos ?? [],
    quantidade: linha?.busca_quantidade ?? 20,
    alvo:
      alvo === "whatsapp" || alvo === "instagram" || alvo === "ambos"
        ? alvo
        : "qualquer",
  };
}

// ── Tela para o banco ─────────────────────────────────────────

/// Formato que `registrar_negocios` aceita. A fonte viaja junto porque
/// dizer de onde veio o dado é obrigação da Política de Privacidade.
export function negocioParaEntrada(negocio: Negocio, fonte: string) {
  return {
    place_id: negocio.placeId,
    fonte,
    nome: negocio.nome,
    endereco: negocio.endereco,
    cidade: negocio.cidade,
    uf: negocio.uf,
    telefone: negocio.telefone,
    telefone_origem: negocio.telefone ? (negocio.telefoneOrigem ?? null) : null,
    site: negocio.site,
    instagram: negocio.instagram,
    email: negocio.email,
    nota: negocio.nota,
    total_avaliacoes: negocio.totalAvaliacoes,
    categoria: negocio.categoria,
  };
}

/// Formato que `sincronizar_leads` aceita.
export function leadParaEntrada(lead: Lead) {
  const canais: { canal: CanalId; identificador: string }[] = [];

  if (lead.canais.whatsapp) {
    canais.push({
      canal: "whatsapp",
      identificador: lead.canais.whatsapp.numero,
    });
  }
  if (lead.canais.instagram) {
    canais.push({
      canal: "instagram",
      identificador: lead.canais.instagram.username,
    });
  }
  if (lead.canais.email) {
    canais.push({ canal: "email", identificador: lead.canais.email.endereco });
  }

  return { place_id: lead.negocio.placeId, canais };
}

/// Formato que `registrar_diagnosticos` aceita. O @ vai junto porque quem
/// encontra é o diagnóstico, lendo o site do próprio negócio.
export function diagnosticoParaEntrada(
  diagnostico: Diagnostico,
  instagram: string | null,
  email: string | null,
  telefone: string | null,
  telefoneOrigem: OrigemTelefone | null = null,
) {
  return {
    place_id: diagnostico.placeId,
    alcancavel: diagnostico.alcancavel,
    tempo_carregamento_ms: diagnostico.tempoCarregamentoMs,
    tem_viewport: diagnostico.temViewport,
    tem_whatsapp: diagnostico.temWhatsapp,
    tem_title: diagnostico.temTitle,
    tem_meta_description: diagnostico.temMetaDescription,
    tem_https: diagnostico.temHttps,
    erro: diagnostico.erro ?? null,
    instagram,
    email,
    telefone,
    telefone_origem: telefone ? telefoneOrigem : null,
  };
}
