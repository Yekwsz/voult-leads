import type { PerfilSite } from "./diagnostico";
import { avaliarIcp } from "./icp";
import { MOTIVO_FRASE, detectarMotivo } from "./motivo";
import { dorDoLead } from "./nichos";
import { segmentoEmPortugues } from "./segmentos";
import type { Diagnostico, Negocio } from "./tipos";
import { classificarTelefone } from "./whatsapp";

/// ══════════════════════════════════════════════════════════════
///  O ANALISTA: EVIDÊNCIA, OPORTUNIDADE, SOLUÇÃO, ARGUMENTO
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele em 21/09/2026: "Lead, pesquisa, análise, diagnóstico,
///  solução, argumento de valor, mensagem individual. Cada empresa deve ser
///  tratada como um caso próprio", e "uma mensagem, uma oportunidade
///  principal".
///
///  ═══ POR QUE A ESCOLHA DA OPORTUNIDADE NÃO É DA IA ═══
///
///  A escolha sai de regras sobre EVIDÊNCIA, e a IA só entra depois, para
///  escrever e para revisar. Duas razões:
///
///    1. Rastreabilidade. Ele pediu para poder consultar "por que esta
///       mensagem foi escrita" quando a pessoa perguntar "o que vocês viram
///       no meu negócio?". Um raciocínio que vem de regra tem resposta
///       exata; um que vem de modelo pode ser reescrito de outro jeito na
///       próxima chamada.
///    2. Não inventar problema. Ele foi explícito: nada de "vocês estão
///       perdendo clientes" sem evidência. Regra sobre medição não alucina.
///
///  ═══ O QUE ELE PEDIU E O PROGRAMA NÃO CONSEGUE ═══
///
///  A lista dele incluía Google Maps, Google Business Profile, Instagram e
///  Facebook. Nenhum dos quatro é legível por fora: o Instagram bloqueia
///  leitura sem login, o Google só entrega perfil pela API paga (a chave do
///  Places ainda está pendente), e o Facebook exige sessão. Onde o programa
///  não lê, a fonte é a OBSERVAÇÃO que ele digita depois de olhar, e o
///  dossiê diz de onde cada fato veio, para ninguém confundir o que foi
///  lido com o que foi suposto.

export type FonteEvidencia =
  | "busca"
  | "site"
  | "medicao"
  | "google"
  | "observacao";

export type Evidencia = { fato: string; fonte: FonteEvidencia };

export type OportunidadeId =
  | "sem_site"
  | "instagram_sem_site"
  | "site_com_problema"
  | "atendimento"
  | "google_fraco"
  | "site_a_apresentar"
  | "sem_evidencia";

export type Oportunidade = {
  id: OportunidadeId;
  /// Nome curto, para a tela e para as métricas.
  titulo: string;
  /// O que a VOULT faria, em uma frase.
  solucao: string;
  /// O raciocínio, escrito só com o que está nas evidências.
  porque: string;
  /// O argumento de valor: por que isso importa para aquele negócio.
  argumento: string;
  /// Por onde a mensagem entra, para as mensagens não abrirem todas igual.
  entrada: string;
  /// A pergunta simples que fecha a mensagem.
  cta: string;
};

export type Prioridade = "alta" | "media" | "baixa";

export type Dossie = {
  versao: 1;
  empresa: string;
  nicho: string;
  cidade: string;
  uf: string;
  site: string | null;
  instagram: string | null;
  presencaSite: "nenhum" | "nao_abre" | "lido" | "nao_lido";
  evidencias: Evidencia[];
  pontoForte: string | null;
  oportunidade: Oportunidade;
  /// Outras oportunidades, só para a análise interna. A mensagem nunca fala
  /// delas: uma mensagem, uma oportunidade.
  secundarias: string[];
  prioridade: Prioridade;
  /// De 0 a 3, sem aparecer para o cliente.
  criterios: {
    fit: number;
    necessidade: number;
    potencial: number;
    contato: number;
    urgencia: number;
  };
  /// Avisos para ele antes de enviar: rede, pessoa física, telefone só do
  /// mapa, site que não pôde ser lido.
  alertas: string[];
  geradoEm: string;
};

export type ExtrasDoDossie = {
  perfil?: PerfilSite | null;
  observacao?: string | null;
  /// O texto do site diz que é rede? Vem de `sinaisDeRedeNoSite`.
  redePeloSite?: string | null;
};

function segundos(ms: number): string {
  return (ms / 1000).toFixed(1).replace(".", ",");
}

function montarEvidencias(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
  extras: ExtrasDoDossie,
): Evidencia[] {
  const ev: Evidencia[] = [];

  if (!negocio.site) {
    // O "não tem site" é dedução de fontes que quase nunca preenchem esse
    // campo, e já rendeu o "tá mal informado" de quem tinha. Vira "não
    // achei", nunca "não existe".
    ev.push({
      fato: "Não foi encontrado um site do negócio na busca",
      fonte: "busca",
    });
  }

  if (negocio.instagram) {
    ev.push({
      fato: `Tem perfil no Instagram (@${negocio.instagram})`,
      fonte: "busca",
    });
  } else {
    ev.push({ fato: "Instagram não encontrado", fonte: "busca" });
  }

  if (negocio.nota != null && negocio.totalAvaliacoes) {
    ev.push({
      fato: `Nota ${String(negocio.nota).replace(".", ",")} no Google, com ${negocio.totalAvaliacoes} avaliações`,
      fonte: "google",
    });
  }

  if (negocio.site && diagnostico) {
    if (!diagnostico.alcancavel) {
      ev.push({ fato: "O site não abriu quando foi testado", fonte: "medicao" });
    } else {
      if (
        diagnostico.tempoCarregamentoMs !== null &&
        diagnostico.tempoCarregamentoMs > 3000
      ) {
        ev.push({
          fato: `O site levou ${segundos(diagnostico.tempoCarregamentoMs)} segundos para carregar`,
          fonte: "medicao",
        });
      }
      if (diagnostico.temViewport === false) {
        ev.push({
          fato: "O site não se ajusta à tela do celular",
          fonte: "medicao",
        });
      }
      if (diagnostico.temHttps === false) {
        ev.push({
          fato: 'O site aparece como "não seguro" no navegador',
          fonte: "medicao",
        });
      }
      if (diagnostico.temWhatsapp === false) {
        ev.push({
          fato: "O site não tem botão de WhatsApp",
          fonte: "medicao",
        });
      }
      if (
        diagnostico.temTitle === false ||
        diagnostico.temMetaDescription === false
      ) {
        ev.push({
          fato: "A página inicial está sem título ou sem descrição para o Google",
          fonte: "medicao",
        });
      }
    }
  }

  const perfil = extras.perfil;
  if (perfil) {
    const apresentacao = perfil.descricao ?? perfil.titulo;
    if (apresentacao) {
      ev.push({
        fato: `O site se apresenta assim: "${apresentacao}"`,
        fonte: "site",
      });
    }
    if (perfil.secoes.length > 0) {
      ev.push({
        fato: `Seções do site: ${perfil.secoes.slice(0, 6).join("; ")}`,
        fonte: "site",
      });
    }
    for (const t of perfil.trechos.slice(0, 2)) {
      ev.push({ fato: `O site diz: "${t}"`, fonte: "site" });
    }
  }

  const obs = extras.observacao?.trim();
  if (obs) {
    ev.push({ fato: obs.slice(0, 400), fonte: "observacao" });
  }

  return ev;
}

/// ══════════════════════════════════════════════════════════════
///  A OPORTUNIDADE PRINCIPAL, NA ORDEM EM QUE A EVIDÊNCIA MANDA
/// ══════════════════════════════════════════════════════════════
///
///  O que foi MEDIDO no site vem antes do que foi deduzido da busca, e a
///  ausência de site vem antes de tudo quando não há site nenhum. A ordem
///  segue o que é mais fácil de provar e mais fácil de mostrar a quem lê.
function escolherOportunidade(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
  perfil: PerfilSite | null,
): { principal: Oportunidade; secundarias: string[] } {
  const motivo = detectarMotivo(negocio, diagnostico);
  const secundarias: string[] = [];

  if (!negocio.site) {
    if (negocio.instagram) {
      return {
        principal: {
          id: "instagram_sem_site",
          titulo: "Site próprio para quem chega pelo Google e por indicação",
          solucao:
            "Site profissional, ou uma página só, com o básico de SEO local",
          porque:
            "O negócio tem Instagram, mas não foi encontrado um site próprio que reúna os serviços, passe credibilidade e receba quem procura esse serviço no Google.",
          argumento:
            "Transformar a apresentação que já existe no Instagram numa estrutura própria, para quem chega por outro caminho.",
          entrada:
            "Comece pelo Instagram: o que eles já apresentam por lá, sem dizer nada que não esteja nos FATOS.",
          cta: "Se fizer sentido, posso te mostrar em poucos minutos como eu estruturaria isso para vocês.",
        },
        secundarias,
      };
    }
    return {
      principal: {
        id: "sem_site",
        titulo: "Primeira presença própria na busca",
        solucao:
          "Site profissional com SEO local básico e a ficha do negócio no Google",
        porque:
          "Não foi encontrado site nem Instagram do negócio, então quem procura esse serviço na cidade tem pouco onde conhecê-lo melhor.",
        argumento:
          "Dar ao negócio um lugar próprio, com serviços, localização e formas de contato, para quem já está procurando.",
        entrada:
          "Comece pela busca: você procurou esse ramo na cidade e não achou um site deles.",
        cta: "Se fizer sentido, posso mostrar rapidamente uma ideia de como isso ficaria para vocês.",
      },
      secundarias,
    };
  }

  // Tem site.
  if (diagnostico && !diagnostico.alcancavel) {
    return {
      principal: {
        id: "site_com_problema",
        titulo: "Site fora do ar",
        solucao: "Recolocar o site no ar e reconstruí-lo para durar",
        porque: "O site do negócio não abriu quando foi testado.",
        argumento:
          "Quem clica no link e não consegue abrir a página desiste, e o negócio fica sem endereço próprio na internet.",
        entrada:
          "Comece avisando, de forma gentil, que o site não abriu quando você tentou.",
        cta: "Se quiser, posso verificar o que aconteceu e te dizer, sem compromisso.",
      },
      secundarias,
    };
  }

  if (
    motivo === "site_lento" ||
    motivo === "site_sem_mobile" ||
    motivo === "site_sem_https"
  ) {
    return {
      principal: {
        id: "site_com_problema",
        titulo: "Site que trava a experiência de quem chega",
        solucao:
          "Reconstrução do site com foco em velocidade, celular e segurança",
        porque: `Foi medido: ${MOTIVO_FRASE[motivo]}.`,
        argumento:
          "Uma página que abre rápido e funciona no celular facilita para quem já está procurando o serviço.",
        entrada:
          "Comece pelo que foi medido, com o número, sem criticar o negócio.",
        cta: "Se fizer sentido, posso te mostrar em poucos minutos onde está travando e como eu resolveria.",
      },
      secundarias,
    };
  }

  if (motivo === "site_sem_whatsapp") {
    return {
      principal: {
        id: "atendimento",
        titulo: "Contato mais fácil a partir do site",
        solucao: "Botão de WhatsApp no site e um atendimento inicial organizado",
        porque:
          "O site não tem botão de WhatsApp, o que pode dificultar o contato de quem chega até ele.",
        argumento:
          "Quem visita o site e quer falar com o negócio encontra o caminho sem procurar.",
        entrada:
          "Comece pelo caminho de quem visita o site e quer entrar em contato.",
        cta: "Se fizer sentido, posso te mostrar como eu deixaria isso simples para vocês.",
      },
      secundarias,
    };
  }

  if (motivo === "site_sem_seo") {
    return {
      principal: {
        id: "google_fraco",
        titulo: "Aparecer melhor no Google",
        solucao:
          "Otimização da página e do Google para as buscas locais do ramo",
        porque:
          "A página inicial está sem título ou sem descrição para o Google, que é o que aparece quando alguém busca o negócio.",
        argumento:
          "Melhorar a forma como o negócio aparece para quem procura esse serviço na região.",
        entrada:
          "Comece pela busca no Google e pela forma como o negócio aparece.",
        cta: "Se fizer sentido, posso te mostrar em poucos minutos o que eu ajustaria.",
      },
      secundarias,
    };
  }

  // Site abre e não tem problema medido.
  if (perfil) {
    const alvo = perfil.descricao ?? perfil.titulo ?? "o que eles fazem";
    return {
      principal: {
        id: "site_a_apresentar",
        titulo: "Apresentação alinhada à identidade do negócio",
        solucao:
          "Site pensado para apresentar melhor a identidade e o que eles oferecem",
        porque: `O site abre bem e não tem problema técnico medido. A oportunidade é a apresentação: alinhar o site ao que o negócio diz de si (${alvo.slice(0, 120)}).`,
        argumento:
          "Uma apresentação mais alinhada à identidade do negócio reforça a credibilidade e ajuda quem chega a decidir.",
        entrada:
          "Comece pelo que o negócio faz e como ele se apresenta, citando algo específico do site.",
        cta: "Se fizer sentido para vocês, posso mostrar rapidamente uma ideia de como eu imagino o site, sem compromisso.",
      },
      secundarias,
    };
  }

  return {
    principal: {
      id: "sem_evidencia",
      titulo: "Sem evidência suficiente",
      solucao: "Diagnóstico da presença digital",
      porque:
        "O site não pôde ser lido e não há problema medido: a abordagem deve ser neutra.",
      argumento:
        "Entender como o negócio se apresenta hoje antes de propor qualquer coisa.",
      entrada:
        "Comece de forma neutra, dizendo só que estava pesquisando o ramo na cidade.",
      cta: "Se fizer sentido, posso te contar rapidamente o que eu observaria.",
    },
    secundarias,
  };
}

export function montarDossie(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
  extras: ExtrasDoDossie = {},
): Dossie {
  const evidencias = montarEvidencias(negocio, diagnostico, extras);
  const { principal, secundarias } = escolherOportunidade(
    negocio,
    diagnostico,
    extras.perfil ?? null,
  );

  const icp = avaliarIcp(negocio);
  const alertas: string[] = [];

  if (extras.redePeloSite) {
    alertas.push(
      `O próprio site se apresenta como rede ("${extras.redePeloSite}"): provável lead ruim`,
    );
  }
  for (const r of icp.rebaixar) alertas.push(r);
  if (negocio.site && !extras.perfil) {
    alertas.push(
      "O site não pôde ser lido (fora do ar ou carrega tudo por script): sem base para reconhecer o trabalho",
    );
  }

  // ── critérios, de 0 a 3 ──
  const tipoTel = classificarTelefone(negocio.telefone);
  const contato =
    tipoTel === "celular" &&
    negocio.telefoneOrigem &&
    negocio.telefoneOrigem.startsWith("whatsapp")
      ? 3
      : tipoTel === "celular"
        ? 2
        : tipoTel === "fixo"
          ? 1
          : negocio.instagram
            ? 1
            : 0;
  if (tipoTel && negocio.telefoneOrigem === "mapa") {
    alertas.push("Telefone só do cadastro do mapa, sem confirmação da empresa");
  }

  const fit = icp.descartar
    ? 0
    : icp.rebaixar.length > 0
      ? 1
      : icp.ajuste > 0
        ? 3
        : 2;
  const necessidade =
    principal.id === "sem_site" ||
    principal.id === "instagram_sem_site" ||
    principal.id === "site_com_problema"
      ? 3
      : principal.id === "sem_evidencia"
        ? 1
        : 2;
  const criterios = {
    fit,
    necessidade,
    potencial: dorDoLead(negocio.categoria) ? 3 : 2,
    contato,
    urgencia: principal.titulo === "Site fora do ar" ? 3 : 1,
  };

  let prioridade: Prioridade = "media";
  if (
    criterios.fit === 0 ||
    criterios.contato === 0 ||
    criterios.necessidade <= 1 ||
    extras.redePeloSite
  ) {
    prioridade = "baixa";
  } else if (
    criterios.necessidade >= 3 &&
    criterios.contato >= 2 &&
    criterios.fit >= 2
  ) {
    prioridade = "alta";
  }

  const doSite = evidencias.find((e) => e.fonte === "site");
  const notaBoa =
    negocio.nota != null &&
    negocio.nota >= 4.5 &&
    (negocio.totalAvaliacoes ?? 0) >= 30;
  const pontoForte =
    evidencias.find((e) => e.fonte === "observacao")?.fato ??
    (notaBoa
      ? `Boa prova social no Google (${String(negocio.nota).replace(".", ",")}, ${negocio.totalAvaliacoes} avaliações)`
      : doSite
        ? "Se apresenta com clareza no próprio site"
        : negocio.instagram
          ? "Tem presença no Instagram"
          : null);

  return {
    versao: 1,
    empresa: negocio.nome,
    nicho: segmentoEmPortugues(negocio.categoria) || "não identificado",
    cidade: negocio.cidade,
    uf: negocio.uf,
    site: negocio.site,
    instagram: negocio.instagram,
    presencaSite: !negocio.site
      ? "nenhum"
      : diagnostico && !diagnostico.alcancavel
        ? "nao_abre"
        : extras.perfil
          ? "lido"
          : "nao_lido",
    evidencias,
    pontoForte,
    oportunidade: principal,
    secundarias,
    prioridade,
    criterios,
    alertas,
    geradoEm: new Date().toISOString(),
  };
}

/// O "por que esta mensagem foi escrita", pronto para a tela. Quando a
/// pessoa perguntar "o que vocês viram no meu negócio?", é isto que ele lê.
export function porQueDaMensagem(d: Dossie): {
  observacao: string;
  oportunidade: string;
  solucao: string;
  argumento: string;
} {
  const usadas = d.evidencias.filter(
    (e) =>
      e.fonte === "observacao" ||
      e.fonte === "site" ||
      e.fonte === "medicao" ||
      e.fonte === "google",
  );
  const base = usadas.length > 0 ? usadas : d.evidencias;
  return {
    observacao: base
      .slice(0, 3)
      .map((e) => e.fato)
      .join(". "),
    oportunidade: d.oportunidade.porque,
    solucao: d.oportunidade.solucao,
    argumento: d.oportunidade.argumento,
  };
}
