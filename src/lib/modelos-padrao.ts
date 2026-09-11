import type { ModeloMensagem } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  COMO ESTES TEXTOS SÃO ESCRITOS
/// ══════════════════════════════════════════════════════════════
///
///  Reescritos em 2026-09-02, depois de duas conversas reais azedarem.
///  Ele leu as mensagens que saíram e disse: tira a cara de IA.
///
///  O que dava essa cara, e que sumiu daqui:
///
///    abertura dupla      "Olá, X! Tudo bem?" seguido de "Sou fulano, da
///                        tal". Duas linhas antes de dizer a que veio
///    apresentação antes  quem escreve de verdade começa pelo NEGÓCIO da
///    da observação       pessoa, não por si mesmo. A observação vem
///                        primeiro; o nome vem depois, e curto
///    catálogo            listar serviços é anúncio, não conversa
///    a mesma muleta      "Se fizer sentido" em todos os modelos entrega
///                        que é gabarito. Cada um fecha de um jeito
///    exclamação demais   uma por mensagem é simpatia, três é vendedor
///
///  O que ficou, porque é dele e funciona:
///
///    sem travessão       pedido explícito, para o texto soar falado
///    observação real     nunca "reparei que vocês precisam de site". Só
///                        o que foi medido naquele negócio
///    fecha em diagnóstico sem custo, nunca em reunião e nunca em preço
///
///  Variáveis: {nome_empresa}, {nome_responsavel}, {segmento}, {cidade},
///  {motivo}, {tempo_carregamento}, {remetente}, {minha_empresa},
///  {minha_profissao}, {meu_servico}
///
///  {nome_responsavel} só é preenchido quando o usuário anotou o nome à
///  mão. Nem a fonte nem o site trazem isso de forma confiável, e chutar o
///  nome de uma pessoa na primeira mensagem é o jeito mais rápido de
///  queimar o contato.
export const MODELOS_PADRAO: ModeloMensagem[] = [
  // ── WhatsApp ────────────────────────────────────────────────
  {
    id: "wpp-sem-site",
    canal: "whatsapp",
    titulo: "Sem site",
    motivo: "sem_site",
    corpo: `Oi! Aqui é a {nome_empresa}?

Procurei {segmento} em {cidade} e cheguei em vocês, só que {motivo}. Quem procura por esse serviço na região acaba achando primeiro quem aparece.

Sou {remetente}, da {minha_empresa}, trabalho com {minha_profissao} aqui mesmo.

Quer que eu dê uma olhada e te mostre o que a concorrência está fazendo pra aparecer? Não cobro nada por isso.`,
  },
  {
    id: "wpp-site-lento",
    canal: "whatsapp",
    titulo: "Site lento",
    motivo: "site_lento",
    corpo: `Oi! Vi o site da {nome_empresa} e abri agora pelo celular pra ver como estava.

Ele levou {tempo_carregamento} pra carregar. Nesse tempo boa parte das pessoas já fechou e voltou pro Google.

Sou {remetente}, da {minha_empresa}.

Consigo te mostrar rapidinho onde está travando. Quer que eu mande?`,
  },
  {
    id: "wpp-site-fora",
    canal: "whatsapp",
    titulo: "Site fora do ar",
    motivo: "site_fora_do_ar",
    corpo: `Oi! Tentei abrir o site da {nome_empresa} hoje e ele não carregou.

Achei melhor avisar, porque já vi isso ficar semanas assim sem o dono perceber, e quem clica no link vai direto pro concorrente.

Sou {remetente}, da {minha_empresa}.

Se quiser, vejo o que houve e te falo. É rápido e não cobro.`,
  },
  {
    id: "wpp-sem-mobile",
    canal: "whatsapp",
    titulo: "Não adapta ao celular",
    motivo: "site_sem_mobile",
    corpo: `Oi! Abri o site da {nome_empresa} no celular e ele não se ajusta à tela, precisa dar zoom pra conseguir ler.

E é do celular que vem quase todo mundo que procura {segmento} em {cidade}.

Sou {remetente}, da {minha_empresa}.

Posso te mandar um print de como está aparecendo, se quiser ver com os próprios olhos.`,
  },
  {
    id: "wpp-generico",
    canal: "whatsapp",
    titulo: "Genérico",
    motivo: "sem_problema_claro",
    corpo: `Oi! Vocês são a {nome_empresa}, de {cidade}, né?

Estava procurando {segmento} na região e acabei chegando em vocês.

Sou {remetente}, da {minha_empresa}, e {meu_servico}.

Se em algum momento fizer sentido, é só me chamar aqui. Fico à vontade.`,
  },

  // ── Instagram ───────────────────────────────────────────────
  //
  // Mais curto que o WhatsApp de propósito: DM longa de perfil
  // desconhecido some na aba de solicitações sem ser lida.
  {
    id: "ig-sem-site",
    canal: "instagram",
    titulo: "Sem site",
    motivo: "sem_site",
    corpo: `Oi! Achei a {nome_empresa} procurando {segmento} em {cidade}.

Sou {remetente}, da {minha_empresa}. Vi que {motivo}, e quem procura no Google acaba caindo no concorrente.

Se quiser, te mostro o que dá pra fazer. Sem cobrar nada, é só responder aqui.`,
  },
  {
    id: "ig-site-lento",
    canal: "instagram",
    titulo: "Site lento",
    motivo: "site_lento",
    corpo: `Oi! Abri o site da {nome_empresa} pelo celular e ele levou {tempo_carregamento}.

Nesse tempo a maioria já desistiu. Sou {remetente}, da {minha_empresa}.

Consigo te mostrar onde trava. Quer ver?`,
  },
  {
    id: "ig-generico",
    canal: "instagram",
    titulo: "Genérico",
    motivo: "sem_problema_claro",
    corpo: `Oi! Achei o perfil da {nome_empresa} procurando {segmento} em {cidade}.

Sou {remetente}, da {minha_empresa}, e {meu_servico}.

Se fizer sentido em algum momento, é só chamar por aqui.`,
  },

  // ── E-mail ──────────────────────────────────────────────────
  //
  // O único canal onde cabe uma linha a mais de contexto, porque o
  // e-mail é lido sentado. Ainda assim curto: assunto que promete e
  // corpo que entrega em quatro linhas.
  {
    id: "email-sem-site",
    canal: "email",
    titulo: "Sem site",
    motivo: "sem_site",
    // O assunto anterior era "{nome_empresa} não aparece no Google", e é
    // exatamente a afirmação que rendeu o "tá mal informado" no WhatsApp:
    // o sistema sabe que a FONTE não trouxe site, e não que a empresa não
    // tenha um. Pergunta abre a conversa; afirmação errada fecha.
    assunto: "O site da {nome_empresa}",
    corpo: `Oi, tudo bem?

Estava procurando {segmento} em {cidade} e cheguei até vocês, mas {motivo}. Quem busca por esse serviço na região acaba encontrando primeiro quem tem.

Sou {remetente}, da {minha_empresa}, e {meu_servico}.

Se quiser, faço uma olhada sem custo e te mando o que encontrei. É só responder este e-mail.`,
  },
  {
    id: "email-site-lento",
    canal: "email",
    titulo: "Site lento",
    motivo: "site_lento",
    assunto: "O site de vocês leva {tempo_carregamento} pra abrir",
    corpo: `Oi, tudo bem?

Abri o site de vocês pelo celular e cronometrei: {tempo_carregamento} até carregar. É tempo suficiente pra boa parte das pessoas desistir e voltar pra busca.

Sou {remetente}, da {minha_empresa}.

Consigo te mandar sem custo um resumo do que está pesando. Quer que eu mande?`,
  },
  {
    id: "email-site-fora",
    canal: "email",
    titulo: "Site fora do ar",
    motivo: "site_fora_do_ar",
    assunto: "O site de vocês não está abrindo",
    corpo: `Oi, tudo bem?

Tentei abrir o site de vocês hoje e ele não carregou. Mando este e-mail porque já vi isso acontecer por semanas sem o dono perceber, e quem clica no link vai direto pro concorrente.

Sou {remetente}, da {minha_empresa}.

Se quiser, verifico o que aconteceu e te retorno. Sem custo.`,
  },
  {
    id: "email-sem-mobile",
    canal: "email",
    titulo: "Não adapta ao celular",
    motivo: "site_sem_mobile",
    assunto: "O site de vocês no celular",
    corpo: `Oi, tudo bem?

Abri o site de vocês no celular e ele não se ajusta à tela: precisa dar zoom pra conseguir ler. E é do celular que vem a maior parte de quem procura {segmento} em {cidade}.

Sou {remetente}, da {minha_empresa}.

Posso te mandar um print de como está aparecendo, se quiser ver com os próprios olhos.`,
  },
  {
    id: "email-generico",
    canal: "email",
    titulo: "Genérico",
    motivo: "sem_problema_claro",
    assunto: "Sobre a {nome_empresa}",
    corpo: `Oi, tudo bem?

Estava olhando {segmento} em {cidade} e acabei chegando em vocês.

Sou {remetente}, da {minha_empresa}, e {meu_servico}.

Se em algum momento fizer sentido conversar, é só responder este e-mail. Fico à disposição.`,
  },
];
