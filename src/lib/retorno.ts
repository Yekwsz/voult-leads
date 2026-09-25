import type { OportunidadeId } from "./analista";
import {
  certificadoInvalido,
  dominioNaoEncontrado,
  siteNaoAbre,
} from "./motivo";
import { nomeCurto } from "./nome-curto";
import type { Diagnostico } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  A SEGUNDA MENSAGEM, PARA QUEM NÃO RESPONDEU
/// ══════════════════════════════════════════════════════════════
///
///  Até 23/09/2026 a "fila de retorno" existia só como filtro: ao abrir um
///  lead dela, o modal escrevia de novo uma mensagem de PRIMEIRO contato,
///  com apresentação e tudo, para quem já tinha recebido uma. Eram 194
///  leads de WhatsApp nessa situação.
///
///  O texto do primeiro retorno é o que ele mandou em 23/09/2026 e que fez
///  a Banana Verde responder ("Tens algum site de vocês pra mostrar?"). O
///  segundo é o último, e diz que é o último. Nenhum dos dois passa pela
///  IA: são curtos, a cota da Groq é pouca, e o que precisa mudar de um
///  lead para o outro é só o assunto, que vem do dossiê.

/// A oferta do mês, que entra no primeiro retorno enquanto vale. Depois
/// da data, a linha some sozinha: oferta vencida em mensagem é mentira.
/// Para trocar a oferta, é aqui.
export const OFERTA_ATUAL: { texto: string; ate: string; percentual: number } | null = {
  texto: "quem fechar até o dia 31 de outubro tem 20% de desconto no site",
  ate: "2026-10-31",
  /// O mesmo desconto em número, para o passo do preço da conversa
  /// (`src/lib/conversa.ts`) fazer a conta sem repetir a regra.
  percentual: 20,
};

/// A oferta, enquanto vale. Vale até o fim do dia, no horário de Brasília.
export function ofertaVigente(agora: Date = new Date()) {
  if (!OFERTA_ATUAL) return null;
  const fim = new Date(`${OFERTA_ATUAL.ate}T23:59:59-03:00`);
  return agora <= fim ? OFERTA_ATUAL : null;
}

function ofertaValida(agora: Date): string | null {
  return ofertaVigente(agora)?.texto ?? null;
}

/// Do que a primeira mensagem falava, dito em poucas palavras.
function assunto(
  oportunidade: OportunidadeId | null,
  titulo: string | null,
  nome: string,
): { primeiro: string; ultimo: string } {
  switch (oportunidade) {
    case "sem_site":
    case "instagram_sem_site":
      return { primeiro: `um site para a ${nome}`, ultimo: "ter um site" };
    case "sem_dominio":
      return {
        primeiro: "o site de vocês com endereço próprio",
        ultimo: "um site com endereço próprio",
      };
    case "site_com_problema":
      return titulo === "Site do Google que saiu do ar"
        ? {
            primeiro: "o link de site de vocês no Google, que não abre mais",
            ultimo: "resolver o site",
          }
        : titulo === "Site fora do ar"
          ? {
              primeiro: "o site de vocês, que não estava abrindo",
              ultimo: "resolver o site",
            }
          : titulo === "Endereço do site não encontrado"
            ? {
                primeiro: "o endereço do site de vocês, que não está abrindo",
                ultimo: "colocar o site de volta no ar",
              }
            : titulo === "Aviso de segurança ao abrir o site"
              ? {
                  primeiro:
                    "o aviso de segurança que aparece ao abrir o site de vocês",
                  ultimo: "resolver o aviso do site",
                }
              : { primeiro: "o site de vocês", ultimo: "melhorar o site" };
    case "site_parado":
      return {
        primeiro: "a atualização do site de vocês",
        ultimo: "atualizar o site",
      };
    case "atendimento":
      return {
        primeiro: "o contato pelo WhatsApp no site de vocês",
        ultimo: "facilitar o contato pelo site",
      };
    case "google_fraco":
      return {
        primeiro: "como o site de vocês aparece no Google",
        ultimo: "melhorar como vocês aparecem no Google",
      };
    default:
      return { primeiro: "o site de vocês", ultimo: "um site novo" };
  }
}

/// ══════════════════════════════════════════════════════════════
///  SEM DOSSIÊ, O ASSUNTO SAI DO DIAGNÓSTICO
/// ══════════════════════════════════════════════════════════════
///
///  Quem foi abordado antes de 21/09/2026 não tem dossiê, e o retorno
///  falava só de "o site de vocês". Em 24/09/2026, 10 desses leads tinham
///  o site fora do ar (domínio morto, quase todos). O modelo antigo da
///  primeira mensagem dizia justamente "o site de vocês não está abrindo",
///  então o retorno pode voltar a esse assunto sem inventar nada. Fora
///  desses dois casos (sem site, site que não abre), fica o genérico.
export function assuntoSemDossie(
  site: string | null,
  diagnostico: Diagnostico | null | undefined,
): { oportunidade: OportunidadeId; titulo: string } | null {
  if (!site) return { oportunidade: "sem_site", titulo: "Primeiro site do negócio" };
  if (dominioNaoEncontrado(diagnostico)) {
    return { oportunidade: "site_com_problema", titulo: "Endereço do site não encontrado" };
  }
  if (siteNaoAbre(diagnostico)) {
    return { oportunidade: "site_com_problema", titulo: "Site fora do ar" };
  }
  return null;
}

/// ══════════════════════════════════════════════════════════════
///  "TESTEI DE NOVO HOJE"
/// ══════════════════════════════════════════════════════════════
///
///  Em 24/09/2026 os retornos dos 10 leads com o domínio morto foram
///  escritos à mão, num arquivo, com uma frase que o app não sabia
///  escrever: "Testei de novo hoje e o endereço X continua fora do ar".
///  Ele pediu o app independente de arquivo, então agora o modal confere o
///  site na hora em que o retorno é aberto (`/api/reconferir`) e a frase
///  sai daqui, só com o que a conferência de agora mostrou.
export type SituacaoSite = "dominio" | "nao_abre" | "certificado" | "abre";
export type VerificacaoSite = { situacao: SituacaoSite; host: string | null };

/// Proteção contra robô não entra: o programa não sabe se o site abre, e
/// então não diz nada.
export function situacaoDoSite(d: Diagnostico): SituacaoSite | null {
  if (dominioNaoEncontrado(d)) return "dominio";
  if (certificadoInvalido(d)) return "certificado";
  if (siteNaoAbre(d)) return "nao_abre";
  return d.alcancavel ? "abre" : null;
}

/// "Continua" só quando a primeira mensagem já falava do site fora do ar;
/// senão o problema é notícia nova e o verbo é "está".
function fraseDaConferencia(
  v: VerificacaoSite | null | undefined,
  continua: boolean,
): string | null {
  if (!v) return null;
  switch (v.situacao) {
    case "dominio":
      return `Testei de novo hoje e o endereço ${v.host ?? "do site"} ${continua ? "continua" : "está"} fora do ar: o navegador diz que o servidor não foi encontrado.`;
    case "nao_abre":
      return `Testei de novo hoje e o site ${continua ? "continua sem abrir" : "não abriu"}.`;
    case "certificado":
      return `Testei de novo hoje e o navegador ${continua ? "continua mostrando" : "mostra"} um aviso de segurança no lugar do site.`;
    default:
      return null;
  }
}

const FALAVA_DO_SITE_FORA = new Set([
  "Site fora do ar",
  "Endereço do site não encontrado",
  "Site do Google que saiu do ar",
  "Aviso de segurança ao abrir o site",
]);

export type DadosDoRetorno = {
  numero: 1 | 2;
  nomeNegocio: string;
  remetente: string;
  empresa: string;
  /// Do dossiê da primeira mensagem, quando existe. Os leads abordados
  /// antes de 21/09/2026 não têm, e o assunto fica genérico.
  oportunidade?: OportunidadeId | null;
  tituloOportunidade?: string | null;
  /// Dias desde o último toque. Até uma semana é "esses dias"; mais que
  /// isso, "há um tempo" (em 24/09 havia retornos de 18 dias).
  diasDesdeContato?: number | null;
  /// O site conferido agora, na abertura do retorno.
  verificacao?: VerificacaoSite | null;
  agora?: Date;
};

export function mensagemDeRetorno(d: DadosDoRetorno): string {
  const nome = nomeCurto(d.nomeNegocio);
  const { primeiro, ultimo } = assunto(
    d.oportunidade ?? null,
    d.tituloOportunidade ?? null,
    nome,
  );
  const quem = d.remetente || "[seu nome]";
  const daVoult = d.empresa ? `, da ${d.empresa}` : "";

  if (d.numero === 1) {
    const oferta = ofertaValida(d.agora ?? new Date());
    const quando =
      d.diasDesdeContato != null && d.diasDesdeContato > 7
        ? "há um tempo"
        : "esses dias";
    const conferido = fraseDaConferencia(
      d.verificacao,
      FALAVA_DO_SITE_FORA.has(d.tituloOportunidade ?? ""),
    );
    return [
      `Oi, tudo bem? Aqui é o ${quem}${daVoult}.`,
      conferido
        ? `Te mandei uma mensagem ${quando} sobre ${primeiro}. ${conferido}`
        : `Te mandei uma mensagem ${quando} sobre ${primeiro} e acho que ela se perdeu por aí.`,
      oferta
        ? `Estou com uma condição especial esse mês: ${oferta}. Se quiser, te mando uma prévia de como ficaria, sem compromisso.`
        : "Se quiser, te mando uma prévia de como ficaria, sem compromisso. E se não for o momento, sem problema também.",
    ].join("\n\n");
  }

  // O @ e o site só entram quando quem assina é a VOULT: para outra
  // empresa o programa não sabe o perfil dela.
  const ondeAchar =
    d.empresa.trim().toUpperCase() === "VOULT"
      ? ", ou olhar o @voult.br no Instagram"
      : "";
  return [
    `Oi! ${quem}${daVoult}, de novo.`,
    `Não quero incomodar, então essa é a minha última mensagem. Se em algum momento vocês pensarem em ${ultimo}, é só me chamar por aqui${ondeAchar}.`,
    "Obrigado pela atenção e sucesso para vocês!",
  ].join("\n\n");
}
