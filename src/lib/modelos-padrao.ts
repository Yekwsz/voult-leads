import type { ModeloMensagem } from "./tipos";

/// Modelos derivados do kit de prospecção manual da VOULT.
/// Variáveis disponíveis: {{nome}}, {{categoria}}, {{cidade}}, {{motivo}},
/// {{tempo_carregamento}}, {{remetente}}.
export const MODELOS_PADRAO: ModeloMensagem[] = [
  {
    id: "sem-site",
    titulo: "Sem site",
    motivo: "sem_site",
    corpo: `Oi! Sou {{remetente}}, da VOULT — trabalho com sites e presença digital pra negócios daqui de {{cidade}}.

Vi que {{motivo}} — hoje quem procura "{{categoria}} em {{cidade}}" no Google encontra o concorrente antes de vocês.

Se fizer sentido, consigo fazer um diagnóstico rápido, sem custo, mostrando o que dá pra melhorar no caso de vocês. Só me chamar.`,
  },
  {
    id: "site-lento",
    titulo: "Site lento",
    motivo: "site_lento",
    corpo: `Oi! Sou {{remetente}}, da VOULT. Testei o carregamento do site de vocês e ele leva {{tempo_carregamento}} pra abrir no celular — mais da metade das pessoas desiste antes disso.

Se fizer sentido, consigo fazer um diagnóstico rápido, sem custo, mostrando exatamente onde está travando.`,
  },
  {
    id: "site-fora-do-ar",
    titulo: "Site fora do ar",
    motivo: "site_fora_do_ar",
    corpo: `Oi! Sou {{remetente}}, da VOULT. Tentei abrir o site de vocês e {{motivo}} — quem procura "{{categoria}} em {{cidade}}" e clica no link acaba indo pro concorrente.

Se quiserem, faço um diagnóstico rápido, sem custo, pra entender o que aconteceu.`,
  },
  {
    id: "sem-mobile",
    titulo: "Site não adapta ao celular",
    motivo: "site_sem_mobile",
    corpo: `Oi! Sou {{remetente}}, da VOULT. Abri o site de vocês no celular e {{motivo}} — e é do celular que vem a maior parte de quem procura {{categoria}} em {{cidade}}.

Se fizer sentido, faço um diagnóstico rápido, sem custo, mostrando como fica hoje e como poderia ficar.`,
  },
  {
    id: "sem-whatsapp",
    titulo: "Site sem WhatsApp",
    motivo: "site_sem_whatsapp",
    corpo: `Oi! Sou {{remetente}}, da VOULT. Olhei o site de vocês e {{motivo}} — quem chega decidido a marcar precisa procurar como falar com vocês, e boa parte desiste no meio.

Se fizer sentido, consigo fazer um diagnóstico rápido, sem custo.`,
  },
  {
    id: "generico",
    titulo: "Genérico",
    corpo: `Oi! Sou {{remetente}}, da VOULT — trabalho com sites e presença digital pra negócios de {{cidade}}.

Olhei a presença de vocês no Google e {{motivo}}.

Se fizer sentido, consigo fazer um diagnóstico rápido, sem custo. Só me chamar.`,
  },
];
