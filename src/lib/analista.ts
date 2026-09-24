import type { PerfilSite } from "./diagnostico";
import {
  classificarEnderecoSite,
  fraseDoEndereco,
  type EnderecoSite,
  type TipoEnderecoSite,
} from "./endereco-site";
import { avaliarIcp } from "./icp";
import {
  LENTO_MS,
  MOTIVO_FRASE,
  certificadoInvalido,
  detectarMotivo,
  dominioNaoEncontrado,
  leituraBarrada,
  siteNaoAbre,
} from "./motivo";
import { dorDoLead } from "./nichos";
import { ramoDoNegocio } from "./segmentos";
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
///
///  ═══ O QUE MUDOU EM 23/09/2026 ═══
///
///  As 32 mensagens gravadas até ali mostraram dois defeitos. Quase toda
///  empresa com site caía em "apresentação alinhada à identidade", com o
///  argumento "reforça a credibilidade e ajuda quem chega a decidir", e a
///  IA copiava essa frase. E o jargão "SEO local básico" ia direto para o
///  dono de um salão.
///
///  Agora o analista olha mais: o endereço do site (gratuito, do Google
///  desativado, dentro de plataforma), o ano do rodapé, a página "em
///  construção", o título genérico, os serviços listados. E cada
///  oportunidade tem mais de um argumento, escolhido pelo nome da empresa,
///  todos em palavras que o dono usaria.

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
  | "sem_dominio"
  | "site_com_problema"
  | "site_parado"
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
  versao: 1 | 2;
  empresa: string;
  nicho: string;
  cidade: string;
  uf: string;
  site: string | null;
  instagram: string | null;
  presencaSite: "nenhum" | "nao_abre" | "lido" | "nao_lido";
  /// De que tipo é o endereço do site: próprio, gratuito, plataforma.
  enderecoSite?: TipoEnderecoSite | null;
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

/// O mesmo negócio recebe sempre a mesma variante, e negócios diferentes
/// recebem variantes diferentes. Sorteio puro faria o texto mudar a cada
/// vez que ele abrisse o lead, sem ganho nenhum.
function variante<T>(lista: readonly T[], semente: string): T {
  let h = 7;
  for (const c of semente) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return lista[h % lista.length];
}

/// "a, b e c", do jeito que se fala.
function emLista(itens: string[]): string {
  if (itens.length <= 1) return itens[0] ?? "";
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

/// O ano do rodapé só vira argumento quando é velho de verdade: dois anos
/// é descuido comum, três ou mais já é página parada.
function anoAntigo(perfil: PerfilSite | null | undefined): number | null {
  const ano = perfil?.sinais?.anoRodape ?? null;
  if (ano === null) return null;
  const atual = new Date().getFullYear();
  return ano <= atual - 3 ? ano : null;
}

/// Ausência só é afirmada quando a página chegou legível. Ver
/// `textoSuficiente` em `diagnostico.ts`.
function semWhatsappComprovado(
  diagnostico: Diagnostico | null,
  perfil: PerfilSite | null | undefined,
): boolean {
  if (!perfil?.sinais?.textoSuficiente) return false;
  return diagnostico?.temWhatsapp === false && !perfil.sinais.temLinkWhatsapp;
}

function montarEvidencias(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
  extras: ExtrasDoDossie,
  endereco: EnderecoSite | null,
): Evidencia[] {
  const ev: Evidencia[] = [];
  const perfil = extras.perfil ?? null;

  if (!negocio.site) {
    // O "não tem site" é dedução de fontes que quase nunca preenchem esse
    // campo, e já rendeu o "tá mal informado" de quem tinha. Vira "não
    // achei", nunca "não existe".
    ev.push({
      fato: "Não foi encontrado um site do negócio na busca",
      fonte: "busca",
    });
  }

  const doEndereco = endereco ? fraseDoEndereco(endereco) : null;
  if (doEndereco) ev.push({ fato: doEndereco, fonte: "busca" });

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
    if (dominioNaoEncontrado(diagnostico)) {
      // É a tela que o dono vê se abrir o próprio link, no Chrome e no
      // Safari: "o servidor não foi encontrado".
      ev.push({
        fato: `Ao abrir o endereço do site${endereco ? ` (${endereco.host})` : ""}, o navegador avisa que o servidor não foi encontrado`,
        fonte: "medicao",
      });
    } else if (certificadoInvalido(diagnostico)) {
      ev.push({
        fato: "Ao abrir o site, o navegador mostra um aviso de que a conexão não é segura, no lugar da página",
        fonte: "medicao",
      });
    } else if (leituraBarrada(diagnostico)) {
      // O programa foi barrado (proteção contra robô, certificado que só o
      // programa recusa). Isso não prova nada sobre o site.
    } else if (!diagnostico.alcancavel) {
      ev.push({ fato: "O site não abriu quando foi testado", fonte: "medicao" });
    } else {
      if (
        diagnostico.tempoCarregamentoMs !== null &&
        diagnostico.tempoCarregamentoMs > LENTO_MS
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
      if (semWhatsappComprovado(diagnostico, perfil)) {
        ev.push({
          fato: perfil?.sinais.temLinkTelefone
            ? "O site não tem link de WhatsApp"
            : "O site não tem link de WhatsApp nem toque para ligar pelo celular",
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
    if (perfil.ofertas?.length) {
      ev.push({
        fato: `O site lista: ${perfil.ofertas.slice(0, 8).join("; ")}`,
        fonte: "site",
      });
    }
    for (const t of perfil.trechos.slice(0, 2)) {
      ev.push({ fato: `O site diz: "${t}"`, fonte: "site" });
    }
    const s = perfil.sinais;
    if (s?.emConstrucao) {
      ev.push({
        fato: 'A página do site mostra um aviso de "em construção" ou de manutenção',
        fonte: "site",
      });
    }
    const ano = anoAntigo(perfil);
    if (ano) {
      ev.push({ fato: `O rodapé do site ainda mostra © ${ano}`, fonte: "site" });
    }
    if (s?.tituloGenerico) {
      ev.push({
        fato: `O título da página, que é o que aparece no Google, é só "${s.tituloGenerico}"`,
        fonte: "site",
      });
    }
    if (s?.descricaoPadrao) {
      ev.push({
        fato: "A descrição que aparece no Google é o texto padrão da plataforma do site",
        fonte: "site",
      });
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
///  O que se vê no endereço e o que foi MEDIDO no site vêm antes do que foi
///  deduzido da busca, e a ausência de site vem antes de tudo quando não há
///  site nenhum. A ordem segue o que é mais fácil de provar e mais fácil de
///  mostrar a quem lê: um link que não abre ganha de um título genérico.
function escolherOportunidade(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
  perfil: PerfilSite | null,
  endereco: EnderecoSite | null,
): { principal: Oportunidade; secundarias: string[] } {
  const motivo = detectarMotivo(negocio, diagnostico);
  const semente = negocio.nome;
  const candidatas: Oportunidade[] = [];

  if (!negocio.site) {
    if (negocio.instagram) {
      candidatas.push({
        id: "instagram_sem_site",
        titulo: "Site para quem chega fora do Instagram",
        solucao:
          "Um site próprio que reúne o que o Instagram já mostra, com endereço, serviços e WhatsApp",
        porque:
          "O negócio tem Instagram, mas não foi encontrado um site próprio na busca.",
        argumento: variante(
          [
            "Quem procura no Google ou recebe uma indicação encontra tudo num lugar só, sem precisar ter Instagram.",
            "O que vocês já mostram no Instagram vira uma página própria, fácil de mandar para quem pergunta.",
            "Quem pesquisa o nome de vocês no Google cai numa página de vocês, e não só num perfil de rede social.",
          ],
          semente,
        ),
        entrada:
          "Comece pelo Instagram: o que eles já mostram por lá, sem dizer nada que não esteja nos FATOS.",
        cta: "Se fizer sentido, posso te mostrar como eu organizaria isso num site para vocês.",
      });
    } else {
      candidatas.push({
        id: "sem_site",
        titulo: "Primeiro site do negócio",
        solucao:
          "Um site simples e profissional, com os serviços, o endereço e o WhatsApp, que aparece para quem procura o ramo na cidade",
        porque: "Não foi encontrado site nem Instagram do negócio na busca.",
        argumento: variante(
          [
            "Quem ouve falar de vocês e procura o nome no Google encontra um lugar com tudo: o que vocês fazem, onde ficam e como chamar.",
            "Um endereço próprio para mandar a quem pergunta, em vez de explicar tudo de novo por mensagem.",
            "Quem pesquisa o serviço na cidade passa a ter onde conhecer vocês antes de ligar.",
          ],
          semente,
        ),
        entrada:
          "Comece pela busca: você procurou o ramo na cidade e não achou um site deles.",
        cta: variante(
          [
            "Se fizer sentido, posso te mostrar uma ideia de como ficaria o site de vocês.",
            "Se quiserem, eu mando por aqui uma ideia de como eu faria a página de vocês, sem compromisso.",
          ],
          semente,
        ),
      });
    }
  } else {
    // ── O endereço, antes de abrir a página ──
    if (endereco?.tipo === "google_desativado") {
      candidatas.push({
        id: "site_com_problema",
        titulo: "Site do Google que saiu do ar",
        solucao:
          "Um site novo, com endereço próprio, no lugar do site gratuito do Google",
        porque:
          "O link de site da empresa é do site gratuito do Google, que o Google desativou em 2024, e a página não abre mais.",
        argumento: variante(
          [
            "Quem encontra vocês no Google e toca em \"site\" cai numa página que não existe mais.",
            "O botão de site no Google hoje leva a uma página vazia, e um site com endereço próprio resolve isso de vez.",
          ],
          semente,
        ),
        entrada:
          "Comece avisando, com gentileza, que o link de site que aparece no Google não abre, e diga o motivo: o Google desativou esses sites gratuitos.",
        cta: "Se quiser, te explico rapidinho o que aconteceu e como eu resolveria.",
      });
    }

    if (endereco?.tipo === "gratuito" || endereco?.tipo === "plataforma") {
      const plataforma = endereco.plataforma ?? "outra plataforma";
      candidatas.push({
        id: "sem_dominio",
        titulo: "Site com endereço próprio",
        solucao:
          "Um site com o nome de vocês no endereço, com os serviços e o WhatsApp",
        porque: `${fraseDoEndereco(endereco, false)}.`,
        argumento:
          endereco.tipo === "plataforma"
            ? variante(
                [
                  `Um site com o nome de vocês, para quem procura vocês direto, além da página no ${plataforma}.`,
                  `Uma página que é de vocês, com as informações do jeito de vocês, e não só o perfil dentro do ${plataforma}.`,
                ],
                semente,
              )
            : variante(
                [
                  "Um endereço com o nome de vocês é mais fácil de lembrar, de mandar para quem pergunta e de encontrar no Google.",
                  "Quem recebe o link já reconhece o nome de vocês no endereço, antes mesmo de abrir.",
                  "Com endereço próprio, o site fica de vocês de verdade, sem depender de um plano gratuito.",
                ],
                semente,
              ),
        entrada:
          "Comece pelo endereço do site: diga, com leveza, o que você reparou nele.",
        cta: "Se fizer sentido, posso te mostrar como ficaria o site de vocês com um endereço próprio.",
      });
    }

    // ── O que foi medido ──
    if (dominioNaoEncontrado(diagnostico) && endereco?.tipo !== "google_desativado") {
      // Mais forte que "fora do ar": não é o servidor que caiu numa hora
      // ruim, é o endereço que não leva a lugar nenhum, e continua assim
      // até alguém fazer alguma coisa. O motivo não é afirmado: registro
      // vencido é o mais comum, mas não é o único.
      candidatas.push({
        id: "site_com_problema",
        titulo: "Endereço do site não encontrado",
        solucao:
          "Recuperar o endereço do site, ou registrar um novo, e colocar o site de volta no ar",
        porque: `Ao abrir ${endereco?.host ?? "o endereço do site"}, o navegador avisa que o servidor não foi encontrado: o endereço não leva a site nenhum.`,
        argumento: variante(
          [
            "Quem recebe o link ou toca em \"site\" para conhecer vocês encontra uma tela de erro, e não o trabalho de vocês.",
            "Muitas vezes é só o registro do endereço ou a hospedagem que deixou de ser renovada, e isso tem solução.",
          ],
          semente,
        ),
        entrada:
          "Comece avisando, com gentileza, que você tentou abrir o site e o navegador disse que o servidor não foi encontrado. Não afirme o motivo; no máximo diga que isso costuma acontecer quando o registro do endereço ou a hospedagem não é renovada.",
        cta: "Se quiser, posso ver o que aconteceu com o endereço e te dizer como resolver, sem compromisso.",
      });
    } else if (certificadoInvalido(diagnostico) && endereco?.tipo !== "google_desativado") {
      candidatas.push({
        id: "site_com_problema",
        titulo: "Aviso de segurança ao abrir o site",
        solucao:
          "Colocar um certificado de segurança válido, para o site abrir direto e aparecer como seguro",
        porque:
          "Ao abrir o site, o navegador mostra um aviso de que a conexão não é segura, no lugar da página.",
        argumento: variante(
          [
            "Quem toca no link vê um alerta de segurança antes de ver o trabalho de vocês.",
            "Com o certificado certo, o site abre direto, sem o alerta, e aparece como seguro no navegador.",
          ],
          semente,
        ),
        entrada:
          "Comece avisando, com gentileza, que ao abrir o site apareceu um aviso de segurança do navegador no lugar da página.",
        cta: "Se quiser, te explico rapidinho o que é e como eu resolveria.",
      });
    } else if (siteNaoAbre(diagnostico) && endereco?.tipo !== "google_desativado") {
      candidatas.push({
        id: "site_com_problema",
        titulo: "Site fora do ar",
        solucao: "Recolocar o site no ar e deixá-lo pronto para não cair de novo",
        porque: "O site do negócio não abriu quando foi testado.",
        argumento: variante(
          [
            "Quem toca no link do site e não consegue abrir desiste antes de conhecer o trabalho de vocês.",
            "Hoje o link do site não leva a lugar nenhum, e isso costuma ter conserto rápido.",
          ],
          semente,
        ),
        entrada:
          "Comece avisando, de forma gentil, que o site não abriu quando você tentou.",
        cta: "Se quiser, posso verificar o que aconteceu e te dizer, sem compromisso.",
      });
    }

    if (perfil?.sinais?.emConstrucao) {
      candidatas.push({
        id: "site_parado",
        titulo: "Site em construção",
        solucao: "Terminar o site e colocar no ar uma versão completa",
        porque:
          'A página do site mostra um aviso de "em construção" ou de manutenção.',
        argumento: variante(
          [
            "Quem chega pelo Google encontra o aviso de construção em vez do que vocês fazem.",
            "Com a página completa no ar, o link passa a mostrar o trabalho de vocês para quem procura.",
          ],
          semente,
        ),
        entrada:
          'Comece dizendo que visitou o site e viu o aviso de "em construção".',
        cta: "Se fizer sentido, posso te mostrar uma ideia de como a página ficaria pronta.",
      });
    }

    // Um texto para cada problema medido. Até 24/09/2026 os três dividiam
    // o mesmo, e a mensagem do site "não seguro" fechava com "onde está
    // travando", que não era o problema.
    if (motivo === "site_lento") {
      candidatas.push({
        id: "site_com_problema",
        titulo: "Site lento para abrir",
        solucao: "Refazer o site para abrir rápido, principalmente no celular",
        porque: `Foi medido: ${MOTIVO_FRASE[motivo]}.`,
        argumento: variante(
          [
            "Uma página que abre rápido facilita para quem está procurando o serviço naquela hora.",
            "Quem abre o site pelo celular vê tudo em poucos segundos, sem ficar esperando a página carregar.",
          ],
          semente,
        ),
        entrada:
          "Comece pelo que foi medido, com o número de segundos, sem criticar o negócio.",
        cta: "Se fizer sentido, posso te mostrar em poucos minutos onde está travando e como eu resolveria.",
      });
    } else if (motivo === "site_sem_mobile") {
      candidatas.push({
        id: "site_com_problema",
        titulo: "Site que não se ajusta ao celular",
        solucao: "Refazer o site para funcionar bem na tela do celular",
        porque: `Foi medido: ${MOTIVO_FRASE[motivo]}.`,
        argumento: variante(
          [
            "Quem abre o site pelo celular lê tudo sem precisar dar zoom nem arrastar a tela para o lado.",
            "Com o site ajustado ao celular, quem chega pelo Google entende o que vocês fazem sem esforço.",
          ],
          semente,
        ),
        entrada:
          "Comece dizendo que abriu o site pelo celular e ele não se ajustou à tela, sem criticar o negócio.",
        cta: "Se fizer sentido, posso te mostrar como eu deixaria o site de vocês no celular.",
      });
    } else if (
      motivo === "site_sem_https" &&
      // O certificado inválido já tem oportunidade própria, logo acima.
      !certificadoInvalido(diagnostico)
    ) {
      candidatas.push({
        id: "site_com_problema",
        titulo: "Site que aparece como não seguro",
        solucao:
          "Colocar o site no endereço seguro (https), para o navegador parar de mostrar \"não seguro\"",
        porque: `Foi medido: ${MOTIVO_FRASE[motivo]}.`,
        argumento: variante(
          [
            "Quem abre o site vê o cadeado de site seguro, e não o aviso de \"não seguro\" do lado do endereço.",
            "Com o site no endereço seguro, o navegador para de mostrar o aviso de \"não seguro\" para quem visita.",
          ],
          semente,
        ),
        entrada:
          "Comece dizendo que, ao abrir o site, o navegador mostrou \"não seguro\" ao lado do endereço, sem criticar o negócio.",
        cta: "Se fizer sentido, posso te mostrar em poucos minutos o que eu ajustaria para o site aparecer como seguro.",
      });
    }

    const ano = anoAntigo(perfil);
    if (ano) {
      candidatas.push({
        id: "site_parado",
        titulo: `Site sem atualização aparente desde ${ano}`,
        solucao: "Um site atualizado, com o que o negócio oferece hoje",
        porque: `O rodapé do site ainda mostra © ${ano}.`,
        argumento: variante(
          [
            "Um site novo, com o que vocês oferecem hoje, tira a impressão de página parada que um ano antigo no rodapé passa.",
            "Quem visita o site percebe na hora que a empresa está ativa e cuidando da própria página.",
          ],
          semente,
        ),
        entrada:
          "Comece pelo detalhe do rodapé com o ano antigo, de forma leve, como quem reparou sem querer apontar erro.",
        cta: "Se fizer sentido, posso te mostrar uma ideia de como eu atualizaria o site de vocês.",
      });
    }

    if (semWhatsappComprovado(diagnostico, perfil)) {
      candidatas.push({
        id: "atendimento",
        titulo: "Contato a um toque pelo celular",
        solucao:
          "Botão de WhatsApp no site e um primeiro atendimento que responde na hora",
        porque: perfil?.sinais.temLinkTelefone
          ? "O site não tem link de WhatsApp."
          : "O site não tem link de WhatsApp nem toque para ligar pelo celular.",
        argumento: variante(
          [
            "Quem está no site pelo celular e quer falar com vocês chama com um toque, sem precisar copiar número.",
            "O cliente que já decidiu falar com vocês encontra o contato sem procurar.",
          ],
          semente,
        ),
        entrada:
          "Comece pelo caminho de quem visita o site pelo celular e quer falar com eles.",
        cta: "Se fizer sentido, posso te mostrar como eu deixaria esse contato mais simples.",
      });
    }

    const tituloGenerico = perfil?.sinais?.tituloGenerico;
    if (
      motivo === "site_sem_seo" ||
      tituloGenerico ||
      perfil?.sinais?.descricaoPadrao
    ) {
      candidatas.push({
        id: "google_fraco",
        titulo: "Como o site aparece no Google",
        solucao:
          "Ajustar o título, a descrição e a página para o Google mostrar o nome e o serviço de vocês nas buscas da cidade",
        porque: tituloGenerico
          ? `O título que aparece no Google para o site é só "${tituloGenerico}".`
          : perfil?.sinais?.descricaoPadrao
            ? "A descrição que aparece no Google é o texto padrão da plataforma, e não fala do negócio."
            : "A página inicial está sem título ou sem descrição para o Google, que é o que aparece quando alguém busca o negócio.",
        argumento: variante(
          [
            "Quem pesquisa o serviço na cidade vê, já no resultado do Google, o nome e o que vocês fazem.",
            "O resultado no Google é a primeira coisa que o cliente lê sobre vocês, antes mesmo de abrir o site.",
          ],
          semente,
        ),
        entrada:
          "Comece pelo que aparece no Google quando alguém procura o negócio.",
        cta: "Se fizer sentido, posso te mostrar em poucos minutos o que eu ajustaria.",
      });
    }

    // ── Nada medido: a apresentação do que eles vendem ──
    if (perfil) {
      const ofertas = (perfil.ofertas ?? []).slice(0, 3);
      candidatas.push({
        id: "site_a_apresentar",
        titulo: "Mostrar melhor o que o negócio oferece",
        solucao: ofertas.length
          ? `Uma página que apresenta ${emLista(ofertas)} de um jeito que o cliente entenda rápido e chame no WhatsApp`
          : "Uma página que mostra o que o negócio faz de um jeito que o cliente entenda rápido e chame no WhatsApp",
        porque:
          "O site abre bem e não tem problema técnico medido. A oportunidade é a forma de mostrar o que eles oferecem.",
        argumento: variante(
          [
            "Cada serviço com uma explicação curta, foto e um botão de contato ajuda quem está comparando a escolher e chamar.",
            "Quem chega pelo celular entende em poucos segundos o que vocês fazem e como pedir.",
            "Organizar o que vocês oferecem por serviço deixa fácil para o cliente achar o que procura e falar com vocês.",
          ],
          semente,
        ),
        entrada: ofertas.length
          ? "Comece por um ou dois dos serviços ou produtos que o site lista, ditos com as suas palavras."
          : "Comece pelo que o negócio faz, citando algo específico do site com as suas palavras.",
        // É a oportunidade mais comum: no controle de 24/09/2026, 4 de 8
        // mensagens fechavam com a mesma frase. Texto igual para muitos
        // números é o que o WhatsApp trata como disparo em massa.
        cta: variante(
          [
            "Se fizer sentido para vocês, posso mostrar uma ideia de como eu imagino o site, sem compromisso.",
            "Se quiserem, eu monto uma prévia de como ficaria e mando por aqui, sem compromisso.",
            "Posso te mandar uma ideia visual de como eu organizaria isso? Sem compromisso nenhum.",
          ],
          semente,
        ),
      });
    }
  }

  if (candidatas.length === 0) {
    candidatas.push({
      id: "sem_evidencia",
      titulo: "Sem evidência suficiente",
      solucao: "Um olhar sobre como o negócio aparece hoje na internet",
      porque:
        "O site não pôde ser lido e não há problema medido: a abordagem deve ser neutra.",
      argumento:
        "Entender como o negócio se apresenta hoje antes de propor qualquer coisa.",
      entrada:
        "Comece de forma neutra, dizendo só que estava pesquisando o ramo na cidade.",
      cta: "Se fizer sentido, posso te contar rapidamente o que eu observaria.",
    });
  }

  const [principal, ...resto] = candidatas;
  return {
    principal,
    // A apresentação só é secundária quando existe algo melhor; como
    // candidata "de sobra" ela não diz nada.
    secundarias: resto
      .filter((o) => o.id !== "site_a_apresentar")
      .map((o) => o.titulo),
  };
}

/// A leitura do site para o dossiê é uma segunda medição do tempo, feita
/// agora, e o diagnóstico pode ter até 30 dias. Vale o menor dos dois: o
/// dono vai conferir abrindo o site, e é contra o melhor tempo dele que a
/// frase "o site demora para abrir" precisa se sustentar.
export function comTempoConfirmado(
  diagnostico: Diagnostico | null,
  perfil: PerfilSite | null | undefined,
): Diagnostico | null {
  const agora = perfil?.tempoMs;
  if (!diagnostico || diagnostico.tempoCarregamentoMs === null || agora == null) {
    return diagnostico;
  }
  return {
    ...diagnostico,
    tempoCarregamentoMs: Math.min(diagnostico.tempoCarregamentoMs, agora),
  };
}

export function montarDossie(
  negocio: Negocio,
  diagnosticoGuardado: Diagnostico | null,
  extras: ExtrasDoDossie = {},
): Dossie {
  const diagnostico = comTempoConfirmado(diagnosticoGuardado, extras.perfil);
  const endereco = classificarEnderecoSite(negocio.site);
  const evidencias = montarEvidencias(negocio, diagnostico, extras, endereco);
  const { principal, secundarias } = escolherOportunidade(
    negocio,
    diagnostico,
    extras.perfil ?? null,
    endereco,
  );

  const icp = avaliarIcp(negocio);
  const alertas: string[] = [];

  if (icp.descartar) {
    alertas.push(`Fora do perfil de cliente: ${icp.descartar}`);
  }
  if (extras.redePeloSite) {
    alertas.push(
      `O próprio site se apresenta como rede ("${extras.redePeloSite}"): provável lead ruim`,
    );
  }
  for (const r of icp.rebaixar) alertas.push(r);
  if (negocio.site && !extras.perfil && endereco?.tipo !== "google_desativado") {
    alertas.push(
      leituraBarrada(diagnostico)
        ? "O site barrou a leitura automática (proteção contra robô): o programa não sabe se ele está bom ou ruim, então a mensagem não fala do site"
        : "O site não pôde ser lido (fora do ar ou carrega tudo por script): sem base para reconhecer o trabalho",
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
    principal.id === "sem_dominio" ||
    principal.id === "site_com_problema" ||
    principal.id === "site_parado"
      ? 3
      : principal.id === "sem_evidencia"
        ? 1
        : 2;
  const criterios = {
    fit,
    necessidade,
    potencial: dorDoLead(negocio.categoria) ? 3 : 2,
    contato,
    urgencia:
      principal.titulo === "Site fora do ar" ||
      principal.titulo === "Site do Google que saiu do ar" ||
      principal.titulo === "Endereço do site não encontrado" ||
      principal.titulo === "Aviso de segurança ao abrir o site"
        ? 3
        : 1,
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
      : extras.perfil?.ofertas?.length
        ? `Oferece ${emLista(extras.perfil.ofertas.slice(0, 3))}`
        : doSite
          ? "Se apresenta com clareza no próprio site"
          : negocio.instagram
            ? "Tem presença no Instagram"
            : null);

  return {
    versao: 2,
    empresa: negocio.nome,
    nicho: ramoDoNegocio(negocio) || "não identificado",
    cidade: negocio.cidade,
    uf: negocio.uf,
    site: negocio.site,
    instagram: negocio.instagram,
    presencaSite: !negocio.site
      ? "nenhum"
      : siteNaoAbre(diagnostico) ||
          certificadoInvalido(diagnostico) ||
          endereco?.tipo === "google_desativado"
        ? "nao_abre"
        : extras.perfil
          ? "lido"
          : "nao_lido",
    enderecoSite: endereco?.tipo ?? null,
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
