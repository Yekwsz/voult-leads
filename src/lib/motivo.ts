import type { Diagnostico, Motivo, Negocio } from "./tipos";

export const MOTIVO_LABEL: Record<Motivo, string> = {
  sem_site: "Não tem site",
  site_fora_do_ar: "Site fora do ar",
  site_lento: "Site lento no celular",
  site_sem_mobile: "Site não adapta ao celular",
  site_sem_whatsapp: "Site sem botão de WhatsApp",
  site_sem_https: "Site sem HTTPS",
  site_sem_seo: "Site sem título/descrição no Google",
  sem_problema_claro: "Sem problema evidente",
};

/// Descrição em primeira pessoa, para entrar direto na mensagem de abordagem.
export const MOTIVO_FRASE: Record<Motivo, string> = {
  // ═══════════════════════════════════════════════════════════
  //  "TÁ MAL INFORMADO"
  // ═══════════════════════════════════════════════════════════
  //
  //  Resposta literal de um lead em 2026-09-02. A mensagem afirmava
  //  "vocês ainda não têm site", e a Barra Floripa Surf School tinha:
  //  ela respondeu mandando o próprio link.
  //
  //  O erro não está no dado, está na afirmação. O sistema sabe que a
  //  FONTE não trouxe site nenhum, e isso não é a mesma coisa que a
  //  empresa não ter site: o OpenStreetMap é preenchido por voluntários,
  //  e site é campo que quase ninguém preenche.
  //
  //  A frase nova diz só o que se sabe, e funciona melhor como abertura:
  //  quem não tem site confirma, e quem tem responde com o link, o que é
  //  uma conversa começada em vez de uma porta fechada.
  //
  //  A frase entra depois de "Vi que", então precisa ser o que se
  //  observou, e não o que se concluiu: "vi que não encontrei" fica
  //  esquisito, e "vi que vocês não têm" é o que estava errado.
  sem_site: "vocês não aparecem com um site na busca",
  site_fora_do_ar: "o site de vocês não está abrindo",
  site_lento: "o site de vocês demora pra abrir no celular",
  site_sem_mobile: "o site de vocês não se ajusta à tela do celular",
  site_sem_whatsapp: "o site de vocês não tem um botão de WhatsApp",
  site_sem_https: 'o site de vocês aparece como "não seguro" no navegador',
  site_sem_seo: "o site de vocês está sem título e descrição pro Google",
  sem_problema_claro: "dá pra melhorar a presença de vocês no Google",
};

/// Acima disso o site conta como lento. A medição sai de São Paulo (a
/// função roda em gru1), perto do que vive um cliente daqui, e só vale
/// depois de repetida: ver "UMA MEDIÇÃO SÓ NÃO PROVA LENTIDÃO" em
/// `diagnostico.ts`.
export const LENTO_MS = 3000;

/// O erro que `diagnosticarSite` grava quando o endereço do site não existe
/// no DNS. Mora aqui, e não em `diagnostico.ts`, porque aquele arquivo usa
/// `node:dns`, e o analista, que precisa desta constante, vai para o
/// navegador junto com a tela.
export const ERRO_DOMINIO = "Domínio não encontrado";

/// O certificado do https é inválido de um jeito que a pessoa também vê:
/// o navegador mostra "Sua conexão não é particular" no lugar do site.
export const ERRO_CERTIFICADO = "Certificado de segurança inválido";

/// O programa foi barrado, mas uma pessoa provavelmente abre o site sem
/// problema: proteção contra robô (Cloudflare, "visitas demais") ou
/// certificado sem a cadeia completa, que o Chrome completa sozinho.
export const ERRO_BLOQUEIO = "Bloqueado para leitura automática";
export const ERRO_CADEIA = "Certificado incompleto";

export function dominioNaoEncontrado(
  diagnostico: Diagnostico | null | undefined,
): boolean {
  return Boolean(
    diagnostico && !diagnostico.alcancavel && diagnostico.erro === ERRO_DOMINIO,
  );
}

export function certificadoInvalido(
  diagnostico: Diagnostico | null | undefined,
): boolean {
  return Boolean(
    diagnostico &&
      !diagnostico.alcancavel &&
      diagnostico.erro === ERRO_CERTIFICADO,
  );
}

/// Quando o programa não consegue ler, isso não prova nada: nem que o site
/// está no ar, nem que não está. Nenhuma frase para o lead sai daqui.
export function leituraBarrada(
  diagnostico: Diagnostico | null | undefined,
): boolean {
  return Boolean(
    diagnostico &&
      !diagnostico.alcancavel &&
      (diagnostico.erro === ERRO_BLOQUEIO || diagnostico.erro === ERRO_CADEIA),
  );
}

/// "O site não abre" só quando é isso que uma pessoa também veria.
export function siteNaoAbre(
  diagnostico: Diagnostico | null | undefined,
): boolean {
  return Boolean(
    diagnostico &&
      !diagnostico.alcancavel &&
      !leituraBarrada(diagnostico) &&
      !certificadoInvalido(diagnostico),
  );
}

/// Ordem de prioridade: o problema mais fácil de provar e mais fácil de vender vem primeiro.
export function detectarMotivo(
  negocio: Negocio,
  diagnostico: Diagnostico | null,
): Motivo {
  if (!negocio.site) return "sem_site";
  if (!diagnostico) return "sem_problema_claro";
  if (leituraBarrada(diagnostico)) return "sem_problema_claro";
  // O aviso "Sua conexão não é particular" é o "não seguro" mais visível
  // que existe, e não é o mesmo que o site não abrir.
  if (certificadoInvalido(diagnostico)) return "site_sem_https";
  if (!diagnostico.alcancavel) return "site_fora_do_ar";
  if (
    diagnostico.tempoCarregamentoMs !== null &&
    diagnostico.tempoCarregamentoMs > LENTO_MS
  ) {
    return "site_lento";
  }
  if (diagnostico.temViewport === false) return "site_sem_mobile";
  if (diagnostico.temHttps === false) return "site_sem_https";
  if (diagnostico.temWhatsapp === false) return "site_sem_whatsapp";
  if (
    diagnostico.temTitle === false ||
    diagnostico.temMetaDescription === false
  ) {
    return "site_sem_seo";
  }
  return "sem_problema_claro";
}
