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

Sou {remetente}, da VOULT — trabalho com sites e presença digital pra negócios de {cidade}.

Vi que {motivo} — hoje quem procura "{segmento} em {cidade}" no Google encontra o concorrente antes de vocês.

Se fizer sentido, consigo fazer um diagnóstico rápido, sem custo, mostrando o que dá pra melhorar. Só me chamar.`,
  },
  {
    id: "wpp-site-lento",
    canal: "whatsapp",
    titulo: "Site lento",
    motivo: "site_lento",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da VOULT. Testei o site de vocês e ele leva {tempo_carregamento} pra abrir no celular — mais da metade das pessoas desiste antes disso.

Se fizer sentido, faço um diagnóstico rápido, sem custo, mostrando onde está travando.`,
  },
  {
    id: "wpp-site-fora",
    canal: "whatsapp",
    titulo: "Site fora do ar",
    motivo: "site_fora_do_ar",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da VOULT. Tentei abrir o site de vocês e {motivo} — quem procura "{segmento} em {cidade}" e clica no link acaba indo pro concorrente.

Se quiserem, faço um diagnóstico rápido, sem custo, pra entender o que aconteceu.`,
  },
  {
    id: "wpp-sem-mobile",
    canal: "whatsapp",
    titulo: "Não adapta ao celular",
    motivo: "site_sem_mobile",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da VOULT. Abri o site de vocês no celular e {motivo} — e é do celular que vem a maior parte de quem procura {segmento} em {cidade}.

Se fizer sentido, faço um diagnóstico rápido, sem custo.`,
  },
  {
    id: "wpp-generico",
    canal: "whatsapp",
    titulo: "Genérico",
    corpo: `Olá, {nome_empresa}! Tudo bem?

Sou {remetente}, da VOULT — trabalho com criação de sites e presença digital pra negócios de {cidade}.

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

Sou {remetente}, da VOULT — trabalho com sites e presença digital. Reparei que {motivo}, e preparei uma ideia que pode fazer sentido pra vocês.

Posso te mostrar?`,
  },
  {
    id: "ig-site-lento",
    canal: "instagram",
    titulo: "Site lento",
    motivo: "site_lento",
    corpo: `Olá! Tudo bem?

Conheci o perfil da {nome_empresa} e gostei do trabalho de vocês.

Sou {remetente}, da VOULT. Testei o site de vocês e ele leva {tempo_carregamento} pra abrir no celular — dá pra melhorar bastante isso.

Posso te mostrar o que encontrei?`,
  },
  {
    id: "ig-generico",
    canal: "instagram",
    titulo: "Genérico",
    corpo: `Olá! Tudo bem?

Conheci o perfil da {nome_empresa} e gostei bastante do trabalho de vocês.

Sou {remetente}, da VOULT — trabalho com criação de sites e presença digital, e preparei uma ideia que pode fazer sentido pra empresa de vocês.

Posso te mostrar?`,
  },
];
