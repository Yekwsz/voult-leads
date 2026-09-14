import {
  instagramCombinaComNome,
  normalizarUsername,
} from "./instagram";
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
    case "qualquer":
      // No modo aberto, "pronto" é ter QUALQUER caminho de contato. Lead
      // sem nenhum é um nome numa lista, e ele foi explícito sobre não
      // querer isso ocupando espaço.
      return whats || insta || Boolean(negocio.email);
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
  if (n.site) {
    // O domínio, sem caminho: duas páginas do mesmo site são a mesma
    // empresa.
    const dominio = /^(?:https?:\/\/)?(?:www\.)?([^/]+)/i.exec(n.site)?.[1];
    if (dominio) chaves.push(`web-${dominio.toLowerCase()}`);
  }
  chaves.push(`lugar-${limpo(n.cidade)}-${limpo(n.nome)}`);
  return chaves;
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
  const limpos = negocios.map(limpar).filter((n) => prontoPara(n, alvo));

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
