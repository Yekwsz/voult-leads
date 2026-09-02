import type { ModeloMensagem } from "./tipos";

/// Variáveis aceitas em qualquer modelo:
/// {nome_empresa}, {nome_responsavel}, {segmento}, {cidade}, {motivo},
/// {tempo_carregamento}, {remetente}
///
/// {nome_responsavel} só é preenchido quando o usuário anotou o nome à mão —
/// nem a Places API nem o site trazem isso de forma confiável, e chutar o
/// nome de uma pessoa na primeira mensagem é o jeito mais rápido de queimar
/// o contato.
export const MODELOS_PADRAO: ModeloMensagem[] = [
  // ── WhatsApp ────────────────────────────────────────────────
  {
    id: "wpp-sem-site",
    canal: "whatsapp",
    titulo: "Sem site",
    motivo: "sem_site",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Trabalho com {minha_profissao} pra negócios de {cidade}.

Vi que {motivo}. Hoje quem procura "{segmento} em {cidade}" no Google encontra o concorrente antes de vocês.

Se fizer sentido, consigo fazer um diagnóstico rápido, sem custo, mostrando o que dá pra melhorar. Só me chamar.`,
  },
  {
    id: "wpp-site-lento",
    canal: "whatsapp",
    titulo: "Site lento",
    motivo: "site_lento",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Testei o site de vocês e ele leva {tempo_carregamento} pra abrir no celular, e mais da metade das pessoas desiste antes disso.

Se fizer sentido, faço um diagnóstico rápido, sem custo, mostrando onde está travando.`,
  },
  {
    id: "wpp-site-fora",
    canal: "whatsapp",
    titulo: "Site fora do ar",
    motivo: "site_fora_do_ar",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Tentei abrir o site de vocês e {motivo}. Quem procura "{segmento} em {cidade}" e clica no link acaba indo pro concorrente.

Se quiserem, faço um diagnóstico rápido, sem custo, pra entender o que aconteceu.`,
  },
  {
    id: "wpp-sem-mobile",
    canal: "whatsapp",
    titulo: "Não adapta ao celular",
    motivo: "site_sem_mobile",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Abri o site de vocês no celular e {motivo}. E é do celular que vem a maior parte de quem procura {segmento} em {cidade}.

Se fizer sentido, faço um diagnóstico rápido, sem custo.`,
  },
  {
    id: "wpp-generico",
    canal: "whatsapp",
    titulo: "Genérico",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Trabalho com criação de sites e presença digital pra negócios de {cidade}.

Olhei a presença de vocês no Google e {motivo}.

Se fizer sentido, consigo fazer um diagnóstico rápido, sem custo.`,
  },

  // ── Instagram ───────────────────────────────────────────────
  //
  // Registro mais leve de propósito: no direct a mensagem chega de um
  // perfil, não de um número, e abertura de venda dura costuma ser
  // ignorada ou marcada como spam.
  {
    id: "ig-sem-site",
    canal: "instagram",
    titulo: "Sem site",
    motivo: "sem_site",
    corpo: `Olá! Tudo bem?

Conheci o perfil da {nome_empresa} e gostei bastante do trabalho de vocês.

Sou {remetente}, da {minha_empresa}. Trabalho com sites e presença digital. Reparei que {motivo}, e preparei uma ideia que pode fazer sentido pra vocês.

Posso te mostrar?`,
  },
  {
    id: "ig-site-lento",
    canal: "instagram",
    titulo: "Site lento",
    motivo: "site_lento",
    corpo: `Olá! Tudo bem?

Conheci o perfil da {nome_empresa} e gostei do trabalho de vocês.

Sou {remetente}, da {minha_empresa}. Testei o site de vocês e ele leva {tempo_carregamento} pra abrir no celular, e dá pra melhorar bastante isso.

Posso te mostrar o que encontrei?`,
  },
  {
    id: "ig-generico",
    canal: "instagram",
    titulo: "Genérico",
    corpo: `Olá! Tudo bem?

Conheci o perfil da {nome_empresa} e gostei bastante do trabalho de vocês.

Sou {remetente}, da {minha_empresa}. Trabalho com criação de sites e presença digital, e preparei uma ideia que pode fazer sentido pra empresa de vocês.

Posso te mostrar?`,
  },

  // ── E-mail ──────────────────────────────────────────────────
  //
  // Duas diferenças em relação aos outros canais, as duas decididas em
  // 2026-08-25 e registradas na memória do projeto:
  //
  //   o ASSUNTO afirma um fato que o diagnóstico mediu. "O site da X leva
  //     6,2s para abrir no celular" abre mais que "Proposta comercial", e
  //     não é isca: é o que a medição disse.
  //
  //   fecha com UM link, o do site dele, que já reúne todos os trabalhos.
  //     Nunca o link direto do projeto de um cliente. Em e-mail isso ainda
  //     ajuda a entrega: o domínio de quem envia bate com o do link.
  //
  // O vídeo, que é a prova no Instagram, não entra aqui. Anexo de vídeo em
  // e-mail frio vai direto para o spam.
  {
    id: "email-sem-site",
    canal: "email",
    titulo: "Sem site",
    motivo: "sem_site",
    assunto: "A {nome_empresa} não aparece para quem procura em {cidade}",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Trabalho com sites e presença digital para negócios de {cidade}.

Vi que {motivo}. Hoje, quem procura "{segmento} em {cidade}" no Google encontra o concorrente antes de vocês.

Se fizer sentido, consigo fazer um diagnóstico rápido, sem custo, mostrando o que dá para melhorar no caso de vocês.

Caso queira ver outros trabalhos, meu portfólio está em www.voult.net.br

{remetente}`,
  },
  {
    id: "email-site-lento",
    canal: "email",
    titulo: "Site lento",
    motivo: "site_lento",
    assunto:
      "O site da {nome_empresa} leva {tempo_carregamento} para abrir no celular",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Testei o site de vocês pelo celular e ele leva {tempo_carregamento} para abrir. Mais da metade das pessoas desiste antes disso.

Se fizer sentido, faço um diagnóstico rápido, sem custo, mostrando onde está travando.

Caso queira ver outros trabalhos, meu portfólio está em www.voult.net.br

{remetente}`,
  },
  {
    id: "email-site-fora",
    canal: "email",
    titulo: "Site fora do ar",
    motivo: "site_fora_do_ar",
    assunto: "O site da {nome_empresa} não está abrindo",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Tentei abrir o site de vocês e {motivo}. Quem procura "{segmento} em {cidade}", clica no link e não abre, acaba indo para o concorrente.

Se quiserem, faço um diagnóstico rápido, sem custo, para entender o que aconteceu.

Caso queira ver outros trabalhos, meu portfólio está em www.voult.net.br

{remetente}`,
  },
  {
    id: "email-sem-mobile",
    canal: "email",
    titulo: "Site sem versão de celular",
    motivo: "site_sem_mobile",
    assunto: "O site da {nome_empresa} não se ajusta ao celular",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Abri o site de vocês pelo celular e {motivo}. Como a maior parte das visitas hoje vem de celular, isso custa contato todo dia.

Se fizer sentido, faço um diagnóstico rápido, sem custo, mostrando o que dá para melhorar.

Caso queira ver outros trabalhos, meu portfólio está em www.voult.net.br

{remetente}`,
  },
  {
    id: "email-generico",
    canal: "email",
    titulo: "Genérico",
    assunto: "Uma ideia para a {nome_empresa}",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da {minha_empresa}. Trabalho com criação de sites e presença digital para negócios de {cidade}.

Se fizer sentido, consigo fazer um diagnóstico rápido, sem custo, mostrando o que dá para melhorar no caso de vocês.

Caso queira ver outros trabalhos, meu portfólio está em www.voult.net.br

{remetente}`,
  },
];
