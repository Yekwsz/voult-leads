import { classificarEnderecoSite } from "./endereco-site";
import {
  instagramCombinaComNome,
  normalizarUsername,
} from "./instagram";
import { avaliarIcp } from "./icp";
import { chaveDeMarca, nomesQueSeRepetem } from "./redes";
import type { AlvoBusca, Negocio } from "./tipos";
import { classificarTelefone, melhorTelefone, ufDoTelefone } from "./whatsapp";

/// ══════════════════════════════════════════════════════════════
///  DESCOBRIR MUITO, ENTREGAR SÓ O QUE PRESTA
/// ══════════════════════════════════════════════════════════════
///
///  Pedido dele em 2026-09-01, depois de ver a primeira lista boa e
///  encontrar três problemas nela:
///
///    1. leads de RS com DDD de RJ e de RO
///    2. leads sem contato nenhum, num filtro que pedia contato
///    3. um Instagram que era `@rsrc.php`, arquivo de script do Facebook
///
///  Este arquivo é a etapa entre achar e entregar. Ele não busca nada:
///  recebe o que a varredura trouxe, confere sinal por sinal, descarta o
///  que está errado e ordena o resto pelo que vale mais.
///
///  ═══ POR QUE O TELEFONE DE OUTRO ESTADO SAI, E O LEAD FICA ═══
///
///  Um salão de Canoas com telefone de Rondônia tem duas leituras: ou o
///  telefone está errado, ou a empresa está no lugar errado. Nas duas, o
///  número não serve para abordar aquele negócio.
///
///  Mas jogar o LEAD fora seria perder uma empresa real que existe em
///  Canoas. Então o que sai é o telefone, não o lead: ele continua na
///  lista se tiver Instagram, e some se não tiver mais nada. É a mesma
///  regra do resto do projeto: dado conferido, ou dado nenhum.

export type Avaliacao = {
  negocio: Negocio;
  pontos: number;
  /// O que foi conferido e bateu. Serve para a tela poder explicar por que
  /// aquele lead está no topo.
  sinais: string[];
};

function telefoneBateComEstado(telefone: string | null, uf: string): boolean {
  const doNumero = ufDoTelefone(telefone);
  return doNumero === null || doNumero === uf;
}

/// Tira do lead o que não resistiu à conferência, e devolve o que sobrou.
/// Nada é inventado e nada é "corrigido": o que não confere é removido.
export function limpar(negocio: Negocio): Negocio {
  const telefoneConfere = telefoneBateComEstado(negocio.telefone, negocio.uf);

  return {
    ...negocio,
    // Telefone de outro estado sai. O card já avisava, mas aviso não
    // impede o envio, e quem manda mensagem para o número errado descobre
    // do pior jeito.
    telefone: telefoneConfere ? negocio.telefone : null,
    // O @ passa pela validação DE NOVO aqui, mesmo já tendo passado na
    // extração. É de propósito: o @ pode ter entrado por outro caminho,
    // como a Geoapify ou uma lista importada à mão, e cada porta nova é
    // uma chance de `@rsrc.php` voltar. Validar duas vezes custa nada;
    // deixar passar custa um botão que abre um perfil inexistente.
    instagram: instagramConfiavel(negocio),
  };
}

/// ══════════════════════════════════════════════════════════════
///  O @ DE OUTRA EMPRESA
/// ══════════════════════════════════════════════════════════════
///
///  Visto na lista dele em 11/09/2026, consultando o banco:
///
///    iPhoneVendasX              -> @davo.cucas
///    Leon Negócios Imobiliários -> @redeagafarma
///    Princípes Hair             -> @lojascoprobel
///
///  É o mesmo defeito do telefone: o @ vinha raspado de qualquer lugar
///  da página, e página de negócio local costuma citar parceiro,
///  fornecedor, a agência que fez o site, ou o perfil do shopping.
///
///  Mandar DM para esses é pior que não mandar: chega em outra empresa,
///  que não faz ideia do que se trata.
///
///  A regra agora é de parentesco. O @ fica se tiver relação com o NOME
///  do negócio ou com o DOMÍNIO do site dele. Os três acima não têm
///  relação com nenhum dos dois, e somem.
///
///  ═══ O QUE ISSO CUSTA ═══
///
///  Perde-se o @ legítimo que não parece com o nome, como
///  "@aabbfloripa" para "Associação Atlética Banco do Brasil". É troca
///  consciente: um @ perdido custa um lead, um @ errado custa uma
///  mensagem para um estranho e a reputação dele.
function instagramConfiavel(negocio: Negocio): string | null {
  const usuario = negocio.instagram
    ? normalizarUsername(negocio.instagram)
    : null;
  if (!usuario) return null;

  if (instagramCombinaComNome(usuario, negocio.nome)) return usuario;

  // O domínio do site é a segunda prova de parentesco, e pega a marca
  // que não repete o nome social: site "davocucas.com.br" com @
  // "davo.cucas" é a mesma gente.
  if (negocio.site) {
    const dominio = /^(?:https?:\/\/)?(?:www\.)?([^/.]+)/i.exec(
      negocio.site,
    )?.[1];
    if (dominio && instagramCombinaComNome(usuario, dominio)) return usuario;
  }

  return null;
}

/// ══════════════════════════════════════════════════════════════
///  O LEAD ESTÁ PRONTO PARA O CANAL QUE ELE ESCOLHEU?
/// ══════════════════════════════════════════════════════════════
///
///  Diferente de "tem o campo preenchido". Aqui o telefone precisa ser
///  celular, porque fixo não tem WhatsApp, e precisa ser do estado certo.
export function prontoPara(negocio: Negocio, alvo: AlvoBusca): boolean {
  const whats =
    classificarTelefone(negocio.telefone) === "celular" &&
    telefoneBateComEstado(negocio.telefone, negocio.uf);
  const insta = Boolean(negocio.instagram);

  switch (alvo) {
    case "whatsapp":
      return whats;
    case "instagram":
      return insta;
    case "ambos":
      return whats && insta;
    case "qualquer": {
      // ═══════════════════════════════════════════════════════
      //  FIXO TAMBÉM É CONTATO, E ERAM CEM LEADS POR CIDADE
      // ═══════════════════════════════════════════════════════
      //
      //  Medido em Porto Alegre, 21/09/2026, com cinco nichos: 273
      //  negócios passavam por todos os filtros de nicho e descarte, 135
      //  deles com telefone, e só 38 chegavam à tela. O corte era aqui.
      //
      //  A causa é que "pronto" exigia CELULAR, e o telefone que
      //  restaurante, clínica e escritório publicam é fixo. Uns cem
      //  leads por cidade, com número conferido e DDD do estado certo,
      //  eram descartados por não servirem para WhatsApp.
      //
      //  Só que este é o modo "qualquer", onde ele não escolheu canal.
      //  Descartar um telefone válido aqui é decidir por ele que ligar
      //  não conta, e ele pediu o contrário em 21/09/2026: "telefone
      //  existente, telefone com formato válido, DDD compatível com a
      //  localização encontrada".
      //
      //  O lead entra sabendo o que é: `telefoneOrigem` e a
      //  classificação do número já viajam com ele, e a tela mostra.
      //  Quem escolhe WhatsApp continua recebendo só celular, porque ali
      //  o canal foi escolhido de propósito.
      const fixoUtil =
        classificarTelefone(negocio.telefone) === "fixo" &&
        telefoneBateComEstado(negocio.telefone, negocio.uf);

      return whats || fixoUtil || insta || Boolean(negocio.email);
    }
  }
}

/// ══════════════════════════════════════════════════════════════
///  A PONTUAÇÃO
/// ══════════════════════════════════════════════════════════════
///
///  Os pesos são os que ele passou, com uma diferença: o que ele chamou de
///  "informações conflitantes" já foi removido por `limpar`, então não
///  precisa de penalidade. O lead chega aqui sem o dado ruim e
///  simplesmente não ganha os pontos dele, que é o mesmo efeito sem a
///  matemática de subtrair.
export function pontuar(negocio: Negocio): Avaliacao {
  const sinais: string[] = [];
  let pontos = 0;

  // ═══ LOCALIZAÇÃO ═══
  // A cidade vem da fronteira que confirmou onde a empresa está, nunca do
  // que ele digitou. Isso já é a confirmação.
  if (negocio.cidade && negocio.uf) {
    pontos += 30;
    sinais.push("local confirmado");
  }
  // DDD que bate com o estado é confirmação independente: duas fontes
  // diferentes dizendo a mesma coisa.
  if (ufDoTelefone(negocio.telefone) === negocio.uf) {
    pontos += 10;
    sinais.push("DDD bate com o estado");
  }

  // ═══ CONTATO ═══
  if (classificarTelefone(negocio.telefone) === "celular") {
    pontos += 25;
    sinais.push("WhatsApp");
  }
  if (negocio.instagram) {
    pontos += 20;
    sinais.push("Instagram");
    // O @ que conversa com o nome do negócio vale mais que um @ solto,
    // porque é o que separa o perfil da empresa do perfil do dono.
    if (instagramCombinaComNome(negocio.instagram, negocio.nome)) {
      pontos += 10;
      sinais.push("@ combina com o nome");
    }
  }
  if (negocio.email) {
    pontos += 5;
    sinais.push("e-mail");
  }

  // ═══ O QUE FAZ O LEAD SER BOM PARA ELE ═══
  // Não ter site é o argumento de venda inteiro, e por isso pesa aqui
  // tanto quanto um canal de contato.
  if (!negocio.site) {
    pontos += 20;
    sinais.push("sem site");
  }

  if (negocio.endereco && negocio.endereco.length > 12) {
    pontos += 5;
    sinais.push("endereço");
  }

  // O que o ICP diz sobre o lead: sobe quem tem ramo que paga e telefone
  // confirmado pela empresa, desce pessoa fisica e ramo de ticket baixo.
  const icp = avaliarIcp(negocio);
  pontos += icp.ajuste;
  sinais.push(...icp.rebaixar);

  return { negocio, pontos, sinais };
}

/// Todas as formas de dizer "este é o mesmo negócio". Telefone e @ são as
/// mais fortes, porque duas empresas não dividem nenhum dos dois. Nome
/// mais cidade é o último recurso, para quem não tem contato nenhum.
function identidades(n: Negocio): string[] {
  const chaves: string[] = [];
  const limpo = (t: string) =>
    t
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  if (n.telefone) {
    const digitos = n.telefone.replace(/\D/g, "").replace(/^55/, "");
    if (digitos.length >= 10) chaves.push(`tel-${digitos}`);
  }
  if (n.instagram) chaves.push(`ig-${n.instagram.toLowerCase()}`);
  const web = identidadeDoSite(n.site);
  if (web) chaves.push(web);
  chaves.push(`lugar-${limpo(n.cidade)}-${limpo(n.nome)}`);
  return chaves;
}

/// Hosts em que cada empresa ocupa um CAMINHO, e não o domínio inteiro.
const HOST_POR_CAMINHO = /^(sites\.google\.com|linktr\.ee|taplink\.cc|linkme\.bio|lnk\.bio|solo\.to|bio\.site)$/;

/// ══════════════════════════════════════════════════════════════
///  O DOMÍNIO SÓ IDENTIFICA QUANDO É DA EMPRESA
/// ══════════════════════════════════════════════════════════════
///
///  A deduplicação usava o domínio do site como identidade, com a mesma
///  premissa do telefone: duas empresas não dividem um site. Só que o
///  campo "site" também traz página dentro de plataforma. Duas lojas de
///  carro com página no "autocarro.com.br", dois restaurantes com link do
///  iFood, dois consultórios no Doctoralia: todos tinham a mesma
///  identidade e viravam UM lead, e o segundo sumia da lista.
///
///  Agora plataforma, rede e instituição não geram identidade, e quem
///  vive num caminho (Google Sites, página de links) é identificado pelo
///  caminho.
function identidadeDoSite(site: string | null): string | null {
  const endereco = classificarEnderecoSite(site);
  if (!endereco) return null;
  if (
    endereco.tipo === "plataforma" ||
    endereco.tipo === "franquia" ||
    endereco.tipo === "institucional"
  ) {
    return null;
  }
  if (HOST_POR_CAMINHO.test(endereco.host)) {
    try {
      const url = new URL(/^https?:\/\//i.test(site!) ? site! : `https://${site}`);
      const primeiro = url.pathname.split("/").filter(Boolean)[0];
      return primeiro ? `web-${endereco.host}/${primeiro.toLowerCase()}` : null;
    } catch {
      return null;
    }
  }
  return `web-${endereco.host}`;
}

/// ══════════════════════════════════════════════════════════════
///  O MESMO SITE EM DUAS EMPRESAS DIFERENTES
/// ══════════════════════════════════════════════════════════════
///
///  Visto no banco em 23/09/2026: "Auma street bar" e "Marcelo A Neto",
///  dois negócios sem relação, com o mesmo site "gobtc.com.br", que é um
///  diretório de lugares que aceitam bitcoin. O mapa copiou o link do
///  diretório para cada lugar listado nele.
///
///  É o defeito do telefone compartilhado, e a saída é a mesma: um site
///  que está em duas empresas de nomes diferentes não é site de nenhuma.
///  A exceção é quando o domínio conversa com o nome de uma delas: aí o
///  site é dela e sai só das outras.
function tirarSiteCompartilhado(negocios: Negocio[]): Negocio[] {
  const donos = new Map<string, Set<string>>();
  for (const n of negocios) {
    const id = identidadeDoSite(n.site);
    if (!id) continue;
    const marcas = donos.get(id) ?? new Set<string>();
    marcas.add(chaveDeMarca(n.nome));
    donos.set(id, marcas);
  }

  const compartilhados = new Set(
    [...donos].filter(([, marcas]) => marcas.size > 1).map(([id]) => id),
  );
  if (compartilhados.size === 0) return negocios;

  return negocios.map((n) => {
    const id = identidadeDoSite(n.site);
    if (!id || !compartilhados.has(id)) return n;
    // "web-gobtc.com.br" vira "gobtc": é o pedaço que teria o nome.
    const rotulo = id.replace(/^web-/, "").split(/[./]/)[0];
    if (rotulo && instagramCombinaComNome(rotulo, n.nome)) return n;
    return { ...n, site: null };
  });
}

/// ══════════════════════════════════════════════════════════════
///  A REDE QUE NENHUMA ETIQUETA DENUNCIA
/// ══════════════════════════════════════════════════════════════
///
///  `ehDescartavel` já tira quem tem `brand` no mapa e quem carrega
///  marca conhecida no nome. Fica de fora a rede regional: três ou
///  quatro unidades, marketing próprio, decisão longe do balcão, e
///  nenhum dos dois sinais.
///
///  Ela só aparece de um jeito, e é olhando a lista inteira: o mesmo
///  nome se repetindo. É a prova que não envelhece, porque não depende
///  de lista nenhuma estar atualizada.
///
///  Só acontece aqui porque é o único ponto do projeto que vê todos os
///  negócios de uma vez. `aceita` e `ehDescartavel` julgam um por um.
function tirarRedes(negocios: Negocio[]): Negocio[] {
  const repetidos = nomesQueSeRepetem(negocios.map((n) => n.nome));
  if (repetidos.size === 0) return negocios;
  return negocios.filter((n) => !repetidos.has(chaveDeMarca(n.nome)));
}

/// Os dígitos que identificam a linha, sem o 55 do país e sem
/// pontuação. É a mesma normalização de `identidades`, aqui para poder
/// comparar antes de a deduplicação acontecer.
function soDigitos(telefone: string | null): string | null {
  if (!telefone) return null;
  const d = telefone.replace(/\D/g, "").replace(/^55/, "");
  return d.length >= 10 ? d : null;
}

/// ══════════════════════════════════════════════════════════════
///  O MESMO NÚMERO EM DUAS EMPRESAS DIFERENTES
/// ══════════════════════════════════════════════════════════════
///
///  Ele descreveu o erro assim: clínica de estética aparecendo com o
///  telefone de uma concessionária. O código já tinha visto o caso em
///  Recife, com "Não+Pelo" e "Reparu's Express" saindo os dois com o
///  mesmo número de São Paulo: central de franquia, publicada no site
///  de cada unidade.
///
///  Aquilo foi resolvido pela metade, olhando o DDD. Funciona quando a
///  central é de outro estado, e não funciona quando é da mesma cidade,
///  que é o caso mais comum: o telefone do escritório que administra
///  três lojas, ou o número de uma página raspada errado.
///
///  A conferência que fecha o buraco é esta: se o mesmo número está em
///  duas empresas de nomes diferentes, ele não identifica nenhuma das
///  duas. Sai dos dois lados, e é dado nenhum em vez de dado errado.
///
///  ═══ E ISSO CONSERTA UM SEGUNDO ESTRAGO ═══
///
///  A deduplicação usa o telefone como identidade, com a premissa de
///  que "duas empresas não dividem número". Quando dividem, ela fundia
///  as duas num lead só, e a segunda empresa sumia da lista levando o
///  próprio nome junto. Tirando o número compartilhado ANTES, as duas
///  seguem existindo, cada uma com o que tem de verdade.
function tirarTelefoneCompartilhado(negocios: Negocio[]): Negocio[] {
  const donosDoNumero = new Map<string, Set<string>>();

  for (const n of negocios) {
    const digitos = soDigitos(n.telefone);
    if (!digitos) continue;
    const donos = donosDoNumero.get(digitos) ?? new Set<string>();
    donos.add(chaveDeMarca(n.nome));
    donosDoNumero.set(digitos, donos);
  }

  const compartilhados = new Set(
    [...donosDoNumero]
      .filter(([, donos]) => donos.size > 1)
      .map(([numero]) => numero),
  );
  if (compartilhados.size === 0) return negocios;

  return negocios.map((n) => {
    const digitos = soDigitos(n.telefone);
    if (!digitos || !compartilhados.has(digitos)) return n;
    // O lead continua: ele existe e pode ter Instagram ou e-mail. O que
    // sai é o número, que é o dado que não resistiu à conferência.
    return { ...n, telefone: null, telefoneOrigem: null };
  });
}

/// ══════════════════════════════════════════════════════════════
///  DESCOBRIR, VALIDAR, FILTRAR, DEDUPLICAR, ORDENAR
/// ══════════════════════════════════════════════════════════════
///
///  A sequência que ele desenhou, num lugar só, para não ficar espalhada
///  pela rota. A deduplicação acontece DEPOIS da limpeza de propósito:
///  dois registros podem parecer diferentes só porque um deles carregava
///  um telefone errado, e viram o mesmo negócio quando esse telefone sai.
export function selecionar(negocios: Negocio[], alvo: AlvoBusca): Avaliacao[] {
  // A rede e o telefone compartilhado só aparecem olhando a lista
  // inteira, então são os dois primeiros passos, antes de qualquer
  // decisão sobre lead individual. Ver as duas funções logo acima.
  const semRedes = tirarRedes(negocios);
  // Rede, marca, associacao, concessionaria e grupo grande saem aqui, e
  // vale para TODA fonte: a busca por nicho, o cache e o Places entram por
  // portas diferentes e so esta e comum a todas.
  const doIcp = semRedes.filter((n) => avaliarIcp(n).descartar === null);
  const conferidos = tirarSiteCompartilhado(tirarTelefoneCompartilhado(doIcp));

  const limpos = conferidos.map(limpar).filter((n) => prontoPara(n, alvo));

  const porIdentidade = new Map<string, Negocio>();

  for (const n of limpos) {
    // ═══════════════════════════════════════════════════════════
    //  UM LEAD PODE CASAR COM MAIS DE UM ANTERIOR
    // ═══════════════════════════════════════════════════════════
    //
    //  Acontece quando as fontes viram pedaços diferentes do mesmo
    //  negócio: uma trouxe só o telefone, outra só o @, e uma terceira
    //  trouxe os dois. Essa terceira é a prova de que as duas primeiras
    //  eram a mesma empresa.
    //
    //  A versão anterior pegava só o PRIMEIRO anterior que batia, fundia
    //  com ele e regravava as chaves por cima. O segundo anterior era
    //  sobrescrito no mapa e desaparecia levando junto o que tinha: se o
    //  @ vinha só dele, o lead final saía sem Instagram.
    //
    //  Agora todos os anteriores que batem são recolhidos e fundidos numa
    //  peça só. `Set` porque o mesmo objeto costuma estar guardado sob
    //  várias chaves, e ele não deve ser fundido consigo mesmo.
    const anteriores = new Set<Negocio>();
    for (const chave of identidades(n)) {
      const achado = porIdentidade.get(chave);
      if (achado) anteriores.add(achado);
    }

    // Junta em vez de escolher: cada fonte enxerga um pedaço, e o lead
    // completo é melhor que qualquer uma das partes.
    let atual: Negocio = n;
    for (const anterior of anteriores) {
      atual = {
        ...anterior,
        ...melhorTelefone(anterior, atual),
        instagram: anterior.instagram ?? atual.instagram,
        email: anterior.email ?? atual.email,
        site: anterior.site ?? atual.site,
        // O endereço mais completo é o mais útil na hora de conferir se é
        // mesmo aquela empresa.
        endereco:
          (anterior.endereco?.length ?? 0) >= (atual.endereco?.length ?? 0)
            ? anterior.endereco
            : atual.endereco,
      };
    }

    // Regrava TODAS as chaves apontando para a peça fundida, inclusive as
    // dos anteriores: sem isso, uma chave órfã continuaria apontando para
    // um objeto que já não representa o negócio inteiro.
    for (const anterior of anteriores) {
      for (const c of identidades(anterior)) porIdentidade.set(c, atual);
    }
    for (const c of identidades(atual)) porIdentidade.set(c, atual);
  }

  const unicos = [...new Set(porIdentidade.values())];

  return unicos
    .map(pontuar)
    .sort((a, b) =>
      b.pontos !== a.pontos
        ? b.pontos - a.pontos
        : // Empate resolvido pelo nome: a mesma busca devolve sempre a
          // mesma ordem, senão a lista dança a cada rodada.
          a.negocio.nome.localeCompare(b.negocio.nome, "pt-BR"),
    );
}
