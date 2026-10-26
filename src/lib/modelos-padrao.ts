import type { Camada, ModeloMensagem } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  A FÓRMULA, DESDE 26/10/2026
/// ══════════════════════════════════════════════════════════════
///
///  Todo modelo de primeiro contato tem quatro blocos separados por linha
///  em branco (a régua está em `formula-mensagem.ts`):
///
///    impacto       a primeira frase que o dono lê: uma pergunta ou uma
///                  afirmação concreta do negócio dele, com consequência.
///                  Sem saudação, sem "Oi, tudo bem?", sem apresentação
///    dor           duas ou três frases curtas, uma cena do dia dele
///    apresentação  "Sou o {remetente}, responsável pela {minha_empresa}, e
///    e solução     a gente trabalha justamente com isso: ..."
///    CTA           uma pergunta curta pedindo 2 minutos ou um vídeo de
///                  exemplo, sem preço
///
///  Sem emoji, sem travessão e no máximo duas interrogações (o impacto, se
///  for pergunta, mais o CTA). Sem estatística inventada nem promessa de
///  resultado.
///
///  Duas camadas, dois conjuntos:
///
///    MODELOS_PADRAO    lead que ainda precisa de SITE (e Google Meu
///                      Negócio). Os cinco do WhatsApp seguem o motivo
///                      medido: sem site, lento, fora do ar, sem celular
///    MODELOS_PREMIUM   lead que JÁ tem site. A palavra "site" não é oferta
///                      aqui: vende agenda online com lembrete no WhatsApp,
///                      chatbot de atendimento, CRM de retorno, painel de
///                      dados e automações. Os cinco do WhatsApp são cinco
///                      impactos diferentes, para o teste A/B
///
///  Variáveis: {nome_empresa}, {nome_responsavel}, {segmento}, {cidade},
///  {motivo}, {tempo_carregamento}, {remetente}, {minha_empresa},
///  {minha_profissao}, {meu_servico}. A saudação por hora ({saudacao})
///  continua existindo para quem escreve modelo próprio, mas nenhum modelo
///  daqui abre com ela.
///
///  Mantido da versão de 02/09/2026, porque é dele e funciona:
///
///    sem travessão       pedido explícito, para o texto soar falado
///    observação real     só o que foi medido naquele negócio; "não achei
///                        um site" é pergunta, nunca certeza de que não existe
///    CTA sem custo       nunca em reunião e nunca em preço

export const MODELOS_PADRAO: ModeloMensagem[] = [
  // ── WhatsApp ────────────────────────────────────────────────
  {
    id: "wpp-sem-site",
    canal: "whatsapp",
    titulo: "Sem site",
    motivo: "sem_site",
    corpo: `Quando alguém procura {segmento} em {cidade} pelo celular e não encontra um site da {nome_empresa}, para quem essa pessoa acaba ligando?

Ela compara duas ou três opções em poucos minutos e chama a que mostra o que faz, onde fica e como falar. Quem só aparece no mapa fica fora dessa comparação.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um site que mostra o que a {nome_empresa} faz e leva o cliente para o WhatsApp de vocês com um toque.

Posso te mostrar em 2 minutos como ficaria?`,
  },
  {
    id: "wpp-site-lento",
    canal: "whatsapp",
    titulo: "Site lento",
    motivo: "site_lento",
    corpo: `O site da {nome_empresa} leva {tempo_carregamento} para abrir no celular. Quantos clientes esperam esse tempo todo antes de voltar para a busca?

Eu abri pelo celular e cronometrei. Quem está na rua procurando {segmento} em {cidade} costuma desistir da página que não aparece e chamar o próximo da lista.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: deixar o site leve no celular, com o WhatsApp à vista, para o cliente ver o que vocês fazem e chamar na hora.

Posso te mostrar em 2 minutos onde ele está travando?`,
  },
  {
    id: "wpp-site-fora",
    canal: "whatsapp",
    titulo: "Site fora do ar",
    motivo: "site_fora_do_ar",
    corpo: `O site da {nome_empresa} não abriu quando tentei acessar hoje. Quantos clientes clicam no link e vão direto para o concorrente?

Já vi esse tipo de falha ficar semanas assim sem o dono perceber, porque ninguém avisa. Enquanto isso, quem acha vocês no Google cai numa página de erro.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: colocar o site de volta no ar e acompanhar para que você saiba antes do cliente.

Posso verificar o que aconteceu e te mostrar em 2 minutos?`,
  },
  {
    id: "wpp-sem-mobile",
    canal: "whatsapp",
    titulo: "Não adapta ao celular",
    motivo: "site_sem_mobile",
    corpo: `O site da {nome_empresa} não se ajusta à tela do celular. Quantos clientes desistem na hora de dar zoom para conseguir ler?

Abri pelo celular e o texto ficou miúdo, com botões difíceis de tocar. E é do celular que vem quase todo mundo que procura {segmento} em {cidade}.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um site que se ajusta a qualquer tela, com telefone e WhatsApp a um toque.

Posso te mostrar em 2 minutos como ele ficaria no celular?`,
  },
  {
    id: "wpp-generico",
    canal: "whatsapp",
    titulo: "Genérico",
    motivo: "sem_problema_claro",
    corpo: `Quando alguém compara {segmento} em {cidade} pelo celular, o que mostra que a {nome_empresa} é a melhor escolha? Quem não deixa isso claro perde a chamada para o próximo da lista.

A pessoa abre três opções, lê rápido e chama a que explica melhor o que faz e como pedir um orçamento. O que está espalhado entre mapa, perfil e indicação pesa pouco nessa hora.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um site que reúne o que vocês fazem, quem atende e o botão de WhatsApp, para aparecer bem nessa comparação.

Posso te mandar um vídeo de exemplo para a {nome_empresa}?`,
  },

  // ── Instagram ───────────────────────────────────────────────
  //
  // Mais curto que o WhatsApp de propósito: DM longa de perfil
  // desconhecido some na aba de solicitações sem ser lida. Sem link.
  {
    id: "ig-sem-site",
    canal: "instagram",
    titulo: "Sem site",
    motivo: "sem_site",
    corpo: `Quem procura {segmento} em {cidade} no Google e não acha um site da {nome_empresa}, chama quem aparece?

Procurei e cheguei só até o perfil. Quem compara pelo celular costuma escolher quem mostra o que faz logo de cara.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um site que leva o cliente direto para o WhatsApp.

Posso te mostrar em 2 minutos como ficaria?`,
  },
  {
    id: "ig-site-lento",
    canal: "instagram",
    titulo: "Site lento",
    motivo: "site_lento",
    corpo: `O site da {nome_empresa} leva {tempo_carregamento} para abrir no celular. Quantos clientes esperam tudo isso?

Cronometrei aqui. Nesse tempo a maioria já voltou para a busca.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: deixar o site leve no celular.

Posso te mostrar em 2 minutos onde ele trava?`,
  },
  {
    id: "ig-generico",
    canal: "instagram",
    titulo: "Genérico",
    motivo: "sem_problema_claro",
    corpo: `O que faz um cliente de {segmento} em {cidade} escolher a {nome_empresa} e não o vizinho? Se isso não está claro na tela dele, a chamada vai para o outro.

Quem compara pelo celular decide em poucos segundos.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um site que explica o que vocês fazem e leva para o WhatsApp.

Posso te mandar um vídeo de exemplo?`,
  },

  // ── E-mail ──────────────────────────────────────────────────
  //
  // O único canal onde cabe uma linha a mais de contexto, porque o
  // e-mail é lido sentado. Ainda assim curto. O assunto continua dizendo
  // um fato do negócio, que é o que abre o e-mail.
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
    corpo: `Quem busca {segmento} em {cidade} e não encontra um site da {nome_empresa} acaba chamando quem encontrou primeiro.

Procurei por esse serviço na região e cheguei até vocês, mas {motivo}. Hoje o cliente compara três ou quatro opções antes de ligar.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um site que mostra o que vocês fazem e leva o cliente para o WhatsApp.

Posso te mostrar em 2 minutos como ficaria? É só responder este e-mail.`,
  },
  {
    id: "email-site-lento",
    canal: "email",
    titulo: "Site lento",
    motivo: "site_lento",
    assunto: "O site de vocês leva {tempo_carregamento} pra abrir",
    corpo: `O site da {nome_empresa} leva {tempo_carregamento} para abrir no celular. Quantos clientes esperam isso antes de desistir?

Abri pelo celular e cronometrei. É tempo suficiente para boa parte das pessoas voltar para a busca e chamar outro.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: deixar o site leve, com o WhatsApp à vista.

Posso te mandar um vídeo de exemplo de 2 minutos mostrando o que está pesando?`,
  },
  {
    id: "email-site-fora",
    canal: "email",
    titulo: "Site fora do ar",
    motivo: "site_fora_do_ar",
    assunto: "O site de vocês não está abrindo",
    corpo: `O site da {nome_empresa} não carregou quando tentei abrir hoje. Quantos clientes clicam no link e vão direto para o concorrente?

Já vi isso durar semanas sem o dono perceber, porque ninguém avisa. Quem encontra vocês no Google cai numa página de erro.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: colocar o site de volta no ar e acompanhar para que você saiba antes do cliente.

Posso verificar o que aconteceu e te mostrar em 2 minutos?`,
  },
  {
    id: "email-sem-mobile",
    canal: "email",
    titulo: "Não adapta ao celular",
    motivo: "site_sem_mobile",
    assunto: "O site de vocês no celular",
    corpo: `O site da {nome_empresa} não se ajusta à tela do celular. Quantos clientes desistem na hora de dar zoom?

Abri pelo celular e o texto ficou miúdo, com botões difíceis de tocar. É do celular que vem a maior parte de quem procura {segmento} em {cidade}.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um site que se ajusta a qualquer tela, com telefone e WhatsApp a um toque.

Posso te mandar um vídeo de exemplo de como ele ficaria?`,
  },
  {
    id: "email-generico",
    canal: "email",
    titulo: "Genérico",
    motivo: "sem_problema_claro",
    assunto: "Sobre a {nome_empresa}",
    corpo: `Quando alguém compara {segmento} em {cidade}, o que deixa claro que a {nome_empresa} é a melhor escolha? Se não está na tela, a chamada vai para o outro.

Quem pesquisa pelo celular decide em poucos segundos e chama quem explica melhor o que faz.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um site que reúne o que vocês fazem, quem atende e o WhatsApp.

Posso te mandar um vídeo de exemplo de 2 minutos?`,
  },
];

/// ══════════════════════════════════════════════════════════════
///  CAMADA PREMIUM: JÁ TEM SITE, ENTÃO SE VENDE SERVIÇO
/// ══════════════════════════════════════════════════════════════
///
///  Nenhum modelo abaixo oferece site (nem cita a palavra). Cada um abre com
///  um impacto diferente, que é a variável do teste A/B, e leva a um serviço:
///
///    resposta    chatbot de atendimento no WhatsApp
///    agenda      agenda online com lembrete no WhatsApp
///    retorno     CRM de retorno de clientes
///    painel      análise de dados do negócio
///    automação   tarefas repetidas que rodam sozinhas
///
///  Não têm `motivo`: o lead premium não é escolhido por problema de site.
///  Quem escolhe é `escolherModeloDaCamada`, de forma estável por lead.
export const MODELOS_PREMIUM: ModeloMensagem[] = [
  // ── WhatsApp ────────────────────────────────────────────────
  {
    id: "wpp-premium-resposta",
    canal: "whatsapp",
    titulo: "Premium: resposta demorada",
    corpo: `Quantos clientes pedem orçamento no WhatsApp da {nome_empresa} e somem por demora na resposta?

A mensagem chega no fim do expediente ou com a recepção ocupada, e a resposta sai só no outro dia. Nessa hora a pessoa já falou com outro.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um atendimento automático no WhatsApp que responde na hora, tira as dúvidas mais comuns e passa para a equipe quem está pronto para agendar.

Posso te mandar um vídeo de exemplo de 2 minutos?`,
  },
  {
    id: "wpp-premium-agenda",
    canal: "whatsapp",
    titulo: "Premium: horário vazio",
    corpo: `Quantos horários da {nome_empresa} ficam vazios porque o cliente marcou e não apareceu?

Ele marca com dias de antecedência, o dia chega e ninguém lembrou de confirmar. A recepção liga um por um, quando dá tempo. O horário vazio não volta.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: uma agenda online com lembrete automático no WhatsApp, em que o cliente confirma ou remarca sozinho.

Posso te mostrar em 2 minutos como funciona?`,
  },
  {
    id: "wpp-premium-retorno",
    canal: "whatsapp",
    titulo: "Premium: cliente que não volta",
    corpo: `Quantos clientes da {nome_empresa} vieram uma vez e nunca mais foram chamados para voltar?

O cliente some da rotina, ninguém lembra de chamar na hora certa e a lista de contatos fica parada na planilha ou no celular.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um CRM de retorno que avisa quem está na hora de voltar e já deixa a mensagem pronta para a equipe enviar.

Posso te mostrar um exemplo em 2 minutos?`,
  },
  {
    id: "wpp-premium-painel",
    canal: "whatsapp",
    titulo: "Premium: números do negócio",
    corpo: `Você sabe quantos agendamentos, faltas e retornos a {nome_empresa} teve este mês, e de onde veio cada contato?

Hoje esses números ficam espalhados entre agenda, WhatsApp e caderno. Sem eles, decidir onde investir vira palpite.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um painel que reúne agendamentos, faltas, retornos e a origem dos contatos num lugar só, atualizado sozinho.

Posso te mandar um vídeo de exemplo de 2 minutos?`,
  },
  {
    id: "wpp-premium-automacao",
    canal: "whatsapp",
    titulo: "Premium: tarefa repetida",
    corpo: `Quanto tempo da equipe da {nome_empresa} vai embora confirmando horário, lembrando cliente e respondendo as mesmas perguntas todo dia?

São tarefas pequenas que se repetem o dia inteiro e tiram a atenção de quem está sendo atendido na frente. Quando a recepção se enrola, o cliente percebe.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: automações que fazem essas tarefas sozinhas, do lembrete à resposta das perguntas comuns.

Posso te mostrar em 2 minutos o que dá para automatizar?`,
  },

  // ── Instagram ───────────────────────────────────────────────
  {
    id: "ig-premium-resposta",
    canal: "instagram",
    titulo: "Premium: resposta demorada",
    corpo: `Quantos clientes chamam a {nome_empresa} fora do horário e ficam sem resposta até o dia seguinte?

Quem pede orçamento costuma falar com mais de um lugar e fica com o que responde primeiro.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um atendimento automático que responde na hora e chama a equipe quando o cliente quer agendar.

Posso te mandar um vídeo de exemplo de 2 minutos?`,
  },
  {
    id: "ig-premium-agenda",
    canal: "instagram",
    titulo: "Premium: horário vazio",
    corpo: `Quantos horários da {nome_empresa} ficam vazios por falta que ninguém lembrou de confirmar?

O horário perdido não volta, e confirmar um por um toma o tempo da equipe.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: agenda online com lembrete automático no WhatsApp.

Posso te mostrar em 2 minutos como funciona?`,
  },
  {
    id: "ig-premium-retorno",
    canal: "instagram",
    titulo: "Premium: cliente que não volta",
    corpo: `Quantos clientes da {nome_empresa} vieram uma vez e nunca mais foram chamados para voltar?

Sem aviso na hora certa, o cliente esquece, e o contato fica parado no celular.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um CRM de retorno que avisa quem está na hora de voltar.

Posso te mandar um vídeo de exemplo de 2 minutos?`,
  },

  // ── E-mail ──────────────────────────────────────────────────
  {
    id: "email-premium-resposta",
    canal: "email",
    titulo: "Premium: resposta demorada",
    assunto: "Clientes que somem antes da resposta",
    corpo: `Quantos clientes pedem orçamento para a {nome_empresa} e somem por demora na resposta?

A mensagem chega fora do horário ou com a equipe ocupada, e a resposta sai só no outro dia. Nessa hora a pessoa já falou com outro.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um atendimento automático no WhatsApp que responde na hora e passa para a equipe quem quer agendar.

Posso te mandar um vídeo de exemplo de 2 minutos? É só responder este e-mail.`,
  },
  {
    id: "email-premium-agenda",
    canal: "email",
    titulo: "Premium: horário vazio",
    assunto: "Horário vazio na {nome_empresa}",
    corpo: `Quantos horários da {nome_empresa} ficam vazios porque o cliente marcou e não apareceu?

Ele marca com dias de antecedência e, no dia, ninguém lembrou de confirmar. O horário perdido não volta.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: uma agenda online com lembrete automático no WhatsApp, em que o cliente confirma ou remarca sozinho.

Posso te mostrar em 2 minutos como funciona?`,
  },
  {
    id: "email-premium-retorno",
    canal: "email",
    titulo: "Premium: cliente que não volta",
    assunto: "Quem não voltou na {nome_empresa}",
    corpo: `Quantos clientes da {nome_empresa} vieram uma vez e nunca mais foram chamados para voltar?

Ninguém lembra de chamar na hora certa, e a lista de contatos fica parada numa planilha ou no celular.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um CRM de retorno que avisa quem está na hora de voltar e deixa a mensagem pronta para a equipe enviar.

Posso te mandar um vídeo de exemplo de 2 minutos?`,
  },
  {
    id: "email-premium-painel",
    canal: "email",
    titulo: "Premium: números do negócio",
    assunto: "Os números da {nome_empresa}",
    corpo: `Você sabe quantos agendamentos, faltas e retornos a {nome_empresa} teve este mês, e de onde veio cada contato?

Esses números ficam espalhados entre agenda, WhatsApp e caderno. Sem eles, decidir onde investir vira palpite.

Sou o {remetente}, responsável pela {minha_empresa}, e a gente trabalha justamente com isso: um painel que reúne agendamentos, faltas, retornos e a origem dos contatos num lugar só.

Posso te mandar um vídeo de exemplo de 2 minutos?`,
  },
];

export function modelosDaCamada(camada: Camada): ModeloMensagem[] {
  return camada === "premium" ? MODELOS_PREMIUM : MODELOS_PADRAO;
}
