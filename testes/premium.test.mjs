// A aba Leads Premium: a mensagem se divide no lugar do vídeo e o link do WhatsApp sai certo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ehSaude, linkWhatsPremium, partesDaMensagem, roteiroDeResposta } from "../.teste-build/premium.js";

test("divide a mensagem no lugar do vídeo", () => {
  const { antes, depois } = partesDaMensagem("Oi! Sou o Pietro.\nMontei uma prévia, olha:\n\n[vídeo]\n\nSe gostarem, eu termino.");
  assert.equal(antes, "Oi! Sou o Pietro.\nMontei uma prévia, olha:");
  assert.equal(depois, "Se gostarem, eu termino.");
  assert.ok(!antes.includes("[vídeo]"));
});

test("sem a marca do vídeo, tudo é a primeira parte", () => {
  assert.deepEqual(partesDaMensagem("Oi!"), { antes: "Oi!", depois: "" });
  assert.deepEqual(partesDaMensagem(null), { antes: "", depois: "" });
});

test("o link do WhatsApp usa só os dígitos e leva o texto codificado", () => {
  const link = linkWhatsPremium("+55 (51) 99592-3078", "Oi! Tudo bem?");
  assert.equal(link, "https://wa.me/5551995923078?text=Oi!%20Tudo%20bem%3F");
});


test("o roteiro leva o nome do lugar, não tem travessão e cobre as respostas comuns", () => {
  const r = roteiroDeResposta({ nome: "Clínica Teste", nicho: "Estética facial" });
  const situacoes = r.map((x) => x.situacao);
  for (const s of ["Perguntou o preço", "Disse que não tem interesse", "Disse que já tem Instagram", "Vão avaliar ou disse que vai pensar", "A recepção vai passar para o responsável", "Pediu para mandar por e-mail", "Fechou"]) {
    assert.ok(situacoes.includes(s), s);
  }
  assert.ok(r.some((x) => x.texto.includes("Clínica Teste")));
  for (const x of r) assert.ok(!/[–—]/.test(x.texto), `travessão em: ${x.situacao}`);
});



test("preço do roteiro: a condição especial com os dois pacotes; vencida, a tabela", () => {
  const dados = { nome: "X", nicho: "Clínica odontológica" };
  const preco = (agora) => roteiroDeResposta(dados, agora).find((r) => r.situacao === "Perguntou o preço").texto;
  const agora = preco(new Date("2026-11-23T15:00:00Z"));
  for (const v of ["R$ 2.097", "R$ 4.620", "R$ 3.223", "R$ 697", "R$ 1.200", "31 de dezembro de 2026", "metade no início e metade na entrega"])
    assert.ok(agora.includes(v), `${v} em: ${agora}`);
  assert.ok(agora.indexOf("R$ 2.097") < agora.indexOf("R$ 697"), "o combo vem antes do site");
  assert.ok(agora.trim().endsWith("Qual dos dois faz mais sentido para vocês?"));
  const depois = preco(new Date("2027-01-15T15:00:00Z"));
  assert.ok(depois.includes("R$ 1.200") && depois.includes("R$ 4.620") && !depois.includes("R$ 697"));
  for (const t of [agora, depois]) {
    assert.ok(!/só pagam se aprovarem|7 dias|grátis|hospedagem/.test(t), t);
  }
  const fechou = roteiroDeResposta(dados).find((r) => r.situacao === "Fechou").texto;
  assert.ok(fechou.includes("R$ 348,50") && fechou.includes("R$ 1.048,50") && fechou.includes("no meu nome"));
});

test("nenhuma resposta do roteiro termina em fico no aguardo", () => {
  for (const r of roteiroDeResposta({ nome: "Clínica Teste", nicho: null })) assert.ok(!/fico no aguardo/i.test(r.texto), r.situacao);
});

test("funil por grupo: abriram e responderam, sem contar os novos", async () => {
  const { funilPorGrupo, segmentoDoNicho, periodoDoEnvio } = await import("../.teste-build/premium.js");
  const lista = [
    { status: "novo", nicho: "Odontologia" },
    { status: "enviado", nicho: "Odontologia" },
    { status: "visto", nicho: "Implantes dentários" },
    { status: "encaminhou", nicho: "Periodontia" },
    { status: "perdeu", nicho: "Estética" },
  ];
  const f = funilPorGrupo(lista, (l) => segmentoDoNicho(l.nicho));
  assert.deepEqual(f[0], { grupo: "Dentistas", enviados: 3, abriram: 2, responderam: 1 });
  assert.deepEqual(f[1], { grupo: "Estética e outros", enviados: 1, abriram: 1, responderam: 1 });
  assert.equal(periodoDoEnvio("2026-10-08T13:30:00Z"), "dia útil, manhã"); // quarta, 10h30 em Brasília
  assert.equal(periodoDoEnvio("2026-10-08T20:30:00Z"), "dia útil, depois das 17h");
  assert.equal(periodoDoEnvio("2026-10-04T15:00:00Z"), "fim de semana");
  assert.equal(periodoDoEnvio(null), "sem data");
});

// ── 13/10/2026: abrir não é enviar, abas por categoria, link com o texto ──

test("o link sempre leva o texto, com quebra de linha, e completa o 55", () => {
  assert.equal(linkWhatsPremium("51995923078", "Oi"), "https://wa.me/5551995923078?text=Oi");
  const link = linkWhatsPremium("5551995923078", "Linha 1\n\nLinha 2: R$ 1.200 & vídeo?");
  assert.ok(link.startsWith("https://wa.me/5551995923078?text="));
  assert.equal(decodeURIComponent(link.split("?text=")[1]), "Linha 1\n\nLinha 2: R$ 1.200 & vídeo?");
});

test("categorias: abrir não tira de Não contatados; retorno só no prazo", async () => {
  const { categoriaPremium } = await import("../.teste-build/premium.js");
  const agora = new Date("2026-10-13T18:00:00Z"); // terça, 15h em Brasília
  const c = (l) => categoriaPremium(l, agora);
  assert.equal(c({ status: "novo", aberto_em: "2026-10-13T17:04:00Z" }), "nao_contatado");
  assert.equal(c({ status: "enviado", enviado_em: "2026-10-12T13:00:00Z", retomadas: 0 }), "enviado");
  assert.equal(c({ status: "enviado", enviado_em: "2026-10-11T23:00:00Z", retomadas: 0 }), "retomar");
  assert.equal(c({ status: "visto", enviado_em: "2026-10-01T13:00:00Z", retomadas: 1, retomado_em: "2026-10-12T13:00:00Z" }), "enviado");
  assert.equal(c({ status: "visto", enviado_em: "2026-10-01T13:00:00Z", retomadas: 1, retomado_em: "2026-10-10T22:00:00Z" }), "retomar");
  assert.equal(c({ status: "enviado", enviado_em: "2026-10-01T13:00:00Z", retomadas: 2, retomado_em: "2026-10-05T13:00:00Z" }), "enviado");
  assert.equal(c({ status: "encaminhou", enviado_em: "2026-10-03T13:00:00Z", retomadas: 0 }), "retomar");
  assert.equal(c({ status: "enviado", enviado_em: null, retomadas: 0 }), "retomar");
  for (const status of ["respondeu", "reuniao", "fechou", "perdeu"]) assert.equal(c({ status, enviado_em: "2026-10-01T13:00:00Z" }), "respondeu");
});

test("abas: cada lead em uma aba só, e a contagem fecha com o total", async () => {
  const { filtrarPremium, contarAbas } = await import("../.teste-build/premium.js");
  const agora = new Date("2026-10-13T18:00:00Z");
  const l = [
    { nome: "Vivace", status: "enviado", enviado_em: "2026-10-01T13:00:00Z", retomadas: 0 },
    { nome: "Devita", status: "novo" },
    { nome: "Carlesso", status: "respondeu", enviado_em: "2026-10-01T13:00:00Z" },
    { nome: "Ávila", status: "novo", aberto_em: "2026-10-13T17:00:00Z" },
    { nome: "Bento", status: "visto", enviado_em: "2026-10-13T12:00:00Z", retomadas: 0 },
  ];
  const aba = (a, ordem = "chegada") => filtrarPremium(l, { aba: a, ordem, agora }).map((x) => x.nome);
  assert.deepEqual(aba("contatar"), ["Devita", "Ávila"]);
  assert.deepEqual(aba("contatar", "alfabetica"), ["Ávila", "Devita"]);
  assert.deepEqual(aba("enviados"), ["Bento"]);
  assert.deepEqual(aba("retomar"), ["Vivace"]);
  assert.deepEqual(aba("responderam"), ["Carlesso"]);
  const conta = contarAbas(l, agora);
  assert.deepEqual(conta, { contatar: 2, enviados: 1, retomar: 1, responderam: 1 });
  assert.equal(Object.values(conta).reduce((a, b) => a + b, 0), l.length);
});

test("busca pelo nome ignora acento e maiúscula, dentro da aba", async () => {
  const { filtrarPremium } = await import("../.teste-build/premium.js");
  const lista = [
    { nome: "Clínica Devita", status: "novo" },
    { nome: "CEO Odontologia", status: "novo" },
    { nome: "Vargas Odontologia", status: "enviado", enviado_em: "2026-10-01T13:00:00Z", retomadas: 0 },
  ];
  const agora = new Date("2026-10-13T18:00:00Z");
  assert.deepEqual(filtrarPremium(lista, { aba: "contatar", ordem: "alfabetica", busca: "clinica", agora }).map((l) => l.nome), ["Clínica Devita"]);
  assert.equal(filtrarPremium(lista, { aba: "contatar", ordem: "alfabetica", busca: "  ", agora }).length, 2);
  assert.deepEqual(filtrarPremium(lista, { aba: "retomar", ordem: "chegada", busca: "VARGAS", agora }).map((l) => l.nome), ["Vargas Odontologia"]);
});

test("próximo retorno e a data a partir da qual ele vale", async () => {
  const { proximoRetorno, retomarAPartirDe } = await import("../.teste-build/premium.js");
  assert.equal(proximoRetorno({ status: "novo" }), null);
  assert.equal(proximoRetorno({ status: "respondeu", retomadas: 0 }), null);
  assert.equal(proximoRetorno({ status: "enviado", retomadas: 0 }), 1);
  assert.equal(proximoRetorno({ status: "visto", retomadas: 1 }), 2);
  assert.equal(proximoRetorno({ status: "visto", retomadas: 2 }), null);
  assert.equal(retomarAPartirDe({ status: "enviado", retomadas: 0, enviado_em: "2026-10-10T13:00:00Z" }).toISOString(), "2026-10-12T13:00:00.000Z");
  assert.equal(retomarAPartirDe({ status: "enviado", retomadas: 1, enviado_em: "2026-10-01T13:00:00Z", retomado_em: "2026-10-10T13:00:00Z" }).toISOString(), "2026-10-13T13:00:00.000Z");
});

test("nicho, cidade e o que o link do Google mostra", async () => {
  const { perfilDoNicho, cidadeDoEndereco, situacaoDoLink } = await import("../.teste-build/premium.js");
  assert.equal(perfilDoNicho("Odontologia estética e implantes").busca, "implante dentário");
  assert.equal(perfilDoNicho("Clínica odontológica").busca, "dentista");
  assert.equal(perfilDoNicho("Odontopediatria e ortodontia").busca, "dentista infantil");
  assert.equal(perfilDoNicho("Harmonização facial").busca, "harmonização facial");
  assert.equal(perfilDoNicho("Estética corporal e massagem").publico, "clientes");
  assert.equal(perfilDoNicho("Clínica odontológica").publico, "pacientes");
  assert.equal(perfilDoNicho(null).busca, "clínica");
  assert.equal(cidadeDoEndereco("Av. Getúlio Vargas, 4831, sala 607, Office, Centro, Canoas"), "Canoas");
  assert.equal(cidadeDoEndereco("Rua X, 10"), "");
  assert.equal(cidadeDoEndereco(null), "");
  assert.equal(situacaoDoLink("nenhum site (o Google mostra 'Adicionar website')"), "sem_site");
  assert.equal(situacaoDoLink("o link de site do Google leva ao Instagram"), "instagram");
  assert.equal(situacaoDoLink("link do WhatsApp (bit.ly), sem site"), "whatsapp");
  assert.equal(situacaoDoLink("o link de site do Google leva a uma página de links"), "links");
  assert.equal(situacaoDoLink("o link de site do Google leva a uma página de agendamento de plataforma"), "agendamento");
  assert.equal(situacaoDoLink("clinicax.com.br"), "site");
});

const B_E_B = {
  nome: "B&B Odontologia Estética", curto: "B&B", artigo: "a", decisor: "a Dra. Letícia", solo: false,
  nicho: "Odontologia estética e implantes", nota: "5.0", avaliacoes: 116,
  link_atual: "nenhum site (o Google mostra 'Adicionar website')",
  endereco: "Av. Boqueirão, 100, Centro, Canoas", video_url: "BeB Odontologia Estetica.mp4",
};

const VARIANTES = ["i1", "i2", "i3", "i4", "i5"];
const SOLO = { nome: "Grings", curto: "Dra. Bianca", solo: true, decisor: "a Dra. Bianca Grings", nicho: "Ortodontia", nota: 5, avaliacoes: 57, link_atual: "o link de site do Google leva ao Instagram", endereco: "Rua Y, 2, Taquara", elogios: ["explica tudo com calma"] };
const SEM_NADA = { nome: "Espaço Luz", nicho: "Estética facial", link_atual: null, endereco: null };

function leadsDeTeste(camada) {
  return [
    { ...B_E_B, camada },
    { ...B_E_B, camada, link_atual: "bbodonto.com.br" },
    { ...B_E_B, camada, link_atual: "o link de site do Google leva a uma página de links" },
    { ...SOLO, camada },
    { ...SEM_NADA, camada },
  ];
}

test("primeira mensagem v9: quatro blocos, sem saudação, sem travessão, em todas as variantes", async () => {
  const { mensagemInicial, situacaoDoLink } = await import("../.teste-build/premium.js");
  const { falhasDaFormula, paragrafos } = await import("../.teste-build/formula-mensagem.js");
  for (const camada of ["padrao", "premium", undefined]) {
    for (const lead of leadsDeTeste(camada)) {
      for (const v of VARIANTES) {
        // A régua da fórmula vale para o pitch: com a oferta vencida a
        // mensagem volta aos quatro blocos. A oferta tem teste próprio.
        const m = mensagemInicial(lead, v, new Date("2027-01-15T15:00:00Z"));
        // Desde c127781, premium sem site de verdade recebe o pitch de site.
        const alvo = camada === "premium" && situacaoDoLink(lead.link_atual) === "site" ? "premium" : "padrao";
        assert.deepEqual(falhasDaFormula(m, alvo), [], `${camada} ${v}\n${m}`);
        assert.equal(paragrafos(m).length, 4, m);
        assert.doesNotMatch(m, /^\s*Oi\b/, m);
        assert.doesNotMatch(m, /[–—]|undefined|null|NaN|\{\w+\}/, m);
        assert.match(paragrafos(m)[2], /^Sou o Pietro, responsável pela VOULT, e a gente (trabalha justamente com isso|resolve exatamente isso): /, m);
      }
    }
  }
});

test("o pitch do lead premium nunca fala de site; a condição especial entra só no fim, igual para todos", async () => {
  const { mensagemInicial, mensagemDeRetomada } = await import("../.teste-build/premium.js");
  const { paragrafos } = await import("../.teste-build/formula-mensagem.js");
  const depois = new Date("2027-01-15T15:00:00Z");
  const agora = new Date("2026-11-23T15:00:00Z");
  // Desde c127781, o premium sem site de verdade recebe o pitch de site e CRM;
  // a regra "não fala de site" vale para quem já tem site.
  for (const lead of leadsDeTeste("premium").map((l) => ({ ...l, link_atual: "https://exemplo.com.br" }))) {
    for (const v of VARIANTES) {
      assert.doesNotMatch(mensagemInicial(lead, v, depois), /\bsites?\b/i, `${lead.nome} ${v}`);
      const com = paragrafos(mensagemInicial(lead, v, agora));
      assert.equal(com.length, 6);
      assert.doesNotMatch(com.slice(0, 3).join(" "), /\bsites?\b/i, "o pitch premium não oferece site");
    }
    for (const status of ["enviado", "visto", "encaminhou"]) {
      for (const n of [1, 2]) {
        const r = mensagemDeRetomada({ ...lead, status, enviado_em: "2027-01-08T13:00:00Z" }, n, depois);
        assert.doesNotMatch(r, /\bsites?\b|prévia/i, r);
        assert.doesNotMatch(r, /^\s*Oi\b/, r);
        assert.doesNotMatch(r, /[–—]/, r);
      }
    }
  }
  for (const v of VARIANTES) assert.match(mensagemInicial({ ...B_E_B, camada: "padrao" }, v, depois), /\bsite\b/i);
});

test("primeira mensagem com a condição especial: pitch, combo com a comparação, site, pagamento e qual prefere", async () => {
  const { mensagemInicial } = await import("../.teste-build/premium.js");
  const { paragrafos } = await import("../.teste-build/formula-mensagem.js");
  const agora = new Date("2026-11-23T15:00:00Z");
  const depois = new Date("2027-01-15T15:00:00Z");
  for (const camada of ["padrao", "premium"]) {
    for (const v of VARIANTES) {
      const lead = { ...B_E_B, camada };
      const com = paragrafos(mensagemInicial(lead, v, agora));
      const sem = paragrafos(mensagemInicial(lead, v, depois));
      assert.deepEqual(com.slice(0, 3), sem.slice(0, 3), "o pitch não muda");
      assert.match(com[1], /\?/, "pergunta no meio");
      assert.ok(com[3].includes("R$ 4.620") && com[3].includes("R$ 2.097") && com[3].includes("R$ 3.223"), com[3]);
      assert.ok(com[4].includes("R$ 697") && com[4].includes("R$ 1.200") && com[4].includes("metade no início"), com[4]);
      assert.ok(com[5].startsWith("Garantia:") && com[5].endsWith("Qual dos dois faz mais sentido para vocês?"), com[5]);
      assert.doesNotMatch(com.join(" "), /[–—]|\p{Extended_Pictographic}|garant|aumento de vendas|últimas vagas/u);
    }
  }
});

test("os cinco impactos de cada camada são diferentes entre si", async () => {
  const { mensagemInicial } = await import("../.teste-build/premium.js");
  for (const camada of ["padrao", "premium"]) {
    const aberturas = VARIANTES.map((v) => mensagemInicial({ ...B_E_B, camada }, v).split("\n\n")[0]);
    assert.equal(new Set(aberturas).size, 5, camada);
  }
});

test("a variante é fixa pelo id e espalha os cinco impactos", async () => {
  const { varianteDoLead } = await import("../.teste-build/premium.js");
  assert.equal(varianteDoLead({ id: "abc" }), varianteDoLead({ id: "abc" }));
  const vistos = new Set();
  for (let i = 0; i < 300; i++) vistos.add(varianteDoLead({ id: `lead-${i}` }));
  assert.deepEqual([...vistos].sort(), VARIANTES);
});

test("v9 padrão e premium usam só dados reais do lead", async () => {
  const { mensagemInicial } = await import("../.teste-build/premium.js");
  const solo = mensagemInicial({ ...SOLO, camada: "padrao" }, "i3");
  assert.ok(solo.startsWith("Quantos pacientes veem a sua nota 5,0 com 57 avaliações no Google"), solo);
  const sem = mensagemInicial({ ...SEM_NADA, camada: "padrao" }, "i3");
  assert.ok(!/avalia[cç]ões no Google e não/.test(sem) && !/nota/.test(sem), "sem números, não inventa");
  assert.ok(!/implante/.test(sem), "só cita serviço que o nicho diz");
  const prem = mensagemInicial({ ...B_E_B, camada: "premium", link_atual: "https://exemplo.com.br" }, "i1");
  assert.ok(prem.startsWith("Quantos pacientes pedem orçamento no WhatsApp da B&B e somem por demora na resposta?"), prem);
  const premSolo = mensagemInicial({ ...SOLO, camada: "premium", link_atual: "https://exemplo.com.br" }, "i2");
  assert.ok(premSolo.startsWith("Quantos horários da sua agenda ficam vazios"), premSolo);
});

test("elogioDaMensagem continua tirando a primeira pessoa", async () => {
  const { elogioDaMensagem } = await import("../.teste-build/premium.js");
  assert.equal(elogioDaMensagem(["ele me deixou tranquila", "explica tudo com calma"]), "explica tudo com calma");
  assert.equal(elogioDaMensagem(["Bianca e Adriele da recepção são ótimas."]), "Bianca e Adriele da recepção são ótimas");
  assert.equal(elogioDaMensagem(["É muito delicada e atenciosa"]), "muito delicada e atenciosa");
});

test("retomada considera o histórico, traz a condição especial e não repete a abordagem inicial", async () => {
  const { mensagemDeRetomada, mensagemInicial } = await import("../.teste-build/premium.js");
  const agora = new Date("2026-11-23T18:00:00Z");
  const enviado = { ...B_E_B, status: "enviado", enviado_em: "2026-11-19T13:00:00Z" };
  const naoViu = mensagemDeRetomada(enviado, 1, agora);
  assert.ok(naoViu.includes("a mensagem que mandei na quinta se perdeu"), naoViu);
  const viu = mensagemDeRetomada({ ...enviado, status: "visto" }, 1, agora);
  assert.ok(viu.includes("atrair pacientes novos pelo Google"), viu);
  const encaminhou = mensagemDeRetomada({ ...enviado, status: "encaminhou" }, 1, agora);
  assert.ok(encaminhou.includes("para a Dra. Letícia") && encaminhou.includes("Deu para mostrar para a Dra. Letícia?"), encaminhou);
  const ultima = mensagemDeRetomada({ ...enviado, status: "visto" }, 2, agora);
  assert.ok(/Última mensagem/.test(ultima), ultima);
  const inicial = mensagemInicial(B_E_B, "i1", agora);
  for (const r of [naoViu, viu, encaminhou, ultima]) {
    assert.notEqual(r, inicial);
    assert.ok(r.includes("R$ 2.097") && r.includes("R$ 697") && r.indexOf("R$ 2.097") < r.indexOf("R$ 697"), r);
    assert.ok(r.trim().endsWith("Qual dos dois faz mais sentido para vocês?"), r);
    assert.ok(!/[–—]/.test(r) && !/undefined|null/.test(r), r);
  }
  const depois = mensagemDeRetomada({ ...enviado, status: "visto", enviado_em: "2027-01-12T13:00:00Z" }, 1, new Date("2027-01-15T18:00:00Z"));
  assert.ok(!/R\$/.test(depois) && depois.includes("atrair pacientes novos pelo Google ou facilitar o agendamento"), depois);
  const solo = mensagemDeRetomada({ nome: "Dra. Ana", solo: true, status: "visto" }, 1, new Date("2027-01-15T18:00:00Z"));
  assert.ok(solo.includes("se você tivesse um site") && solo.includes("do seu site"));
});

test("quando foi o último toque, em dias corridos de Brasília", async () => {
  const { quandoFoi, diasCorridos } = await import("../.teste-build/premium.js");
  const agora = new Date("2026-10-13T18:00:00Z");
  assert.equal(quandoFoi("2026-10-13T12:00:00Z", agora), "hoje");
  assert.equal(quandoFoi("2026-10-12T12:00:00Z", agora), "ontem");
  assert.equal(quandoFoi("2026-10-09T12:00:00Z", agora), "na sexta");
  assert.equal(quandoFoi("2026-10-04T12:00:00Z", agora), "semana passada");
  assert.equal(quandoFoi("2026-09-20T12:00:00Z", agora), "há algumas semanas");
  assert.equal(quandoFoi(null, agora), "esses dias");
  // 23h de domingo em Brasília ainda é domingo, mesmo já sendo segunda em UTC
  assert.equal(diasCorridos("2026-10-12T02:00:00Z", agora), 2);
});

test("Não contatados mostra todos, com Prioridade A, B, C e depois os sem marca", async () => {
  const { filtrarPremium } = await import("../.teste-build/premium.js");
  const l = [
    { nome: "A1", status: "novo", video_url: "a.mp4", observacao: null },
    { nome: "S0", status: "novo", video_url: null, observacao: "sem marca" },
    { nome: "SC", status: "novo", video_url: null, observacao: "[Prioridade C] x" },
    { nome: "SA", status: "novo", video_url: null, observacao: "[Prioridade A] x" },
    { nome: "SB", status: "novo", video_url: null, observacao: "[Prioridade B] x" },
    { nome: "R", status: "respondeu", video_url: null, observacao: null },
  ];
  const o = { aba: "contatar", ordem: "chegada" };
  assert.deepEqual(filtrarPremium(l, o).map((x) => x.nome), ["SA", "SB", "SC", "A1", "S0"]);
  assert.deepEqual(filtrarPremium(l, { aba: "responderam", ordem: "chegada" }).map((x) => x.nome), ["R"]);
});

// ── Aba Ligação ──
import {
  buscarNaLigacao,
  cidadeDaLigacao,
  mudancaDeStatus,
  numeroParaLigar,
  ordenarParaLigacao,
  telefoneLegivel,
} from "../.teste-build/premium.js";

test("ligação: ordena por prioridade de status e depois por avaliações", () => {
  const lista = [
    { id: 1, status: "novo", avaliacoes: 500 },
    { id: 2, status: "enviado", avaliacoes: 10 },
    { id: 3, status: "respondeu", avaliacoes: 5 },
    { id: 4, status: "visto", avaliacoes: 40 },
    { id: 5, status: "visto", avaliacoes: 90 },
    { id: 6, status: "encaminhou", avaliacoes: null },
    { id: 7, status: "fechou", avaliacoes: 999 },
    { id: 8, status: "perdeu", avaliacoes: 999 },
  ];
  assert.deepEqual(
    ordenarParaLigacao(lista).map((l) => l.id),
    [3, 6, 5, 4, 2, 1],
  );
});

test("ligação: a cidade sai de 'Cidade - UF' e cai na regra antiga sem ele", () => {
  assert.equal(
    cidadeDaLigacao("Av. Getúlio Vargas, 4831 - Centro, Canoas - RS, 92010-000"),
    "Canoas - RS",
  );
  assert.equal(cidadeDaLigacao("Rua A, 10, Porto Alegre - RS"), "Porto Alegre - RS");
  assert.equal(cidadeDaLigacao("Rua A, 10, Centro, Canoas"), "Canoas");
  assert.equal(cidadeDaLigacao(null), "");
  assert.equal(cidadeDaLigacao("Rua A, 10"), "");
});

test("ligação: número limpo para tel:", () => {
  assert.equal(numeroParaLigar("(51) 3333-4444"), "+555133334444");
  assert.equal(numeroParaLigar("51 99592-3078"), "+5551995923078");
  assert.equal(numeroParaLigar("+55 (51) 99592-3078"), "+5551995923078");
  assert.equal(numeroParaLigar("0800 123"), "");
  assert.equal(numeroParaLigar(null), "");
  assert.equal(telefoneLegivel("5551995923078"), "(51) 99592-3078");
  assert.equal(telefoneLegivel("51 3333 4444"), "(51) 3333-4444");
});

test("ligação: busca por nome sem acento ou por pedaço do telefone", () => {
  const l = [
    { nome: "Clínica Aurora", telefone: "(51) 99592-3078" },
    { nome: "Dentista Sul", telefone: null, whatsapp: "5551988887777" },
  ];
  assert.equal(buscarNaLigacao(l, "clinica").length, 1);
  assert.equal(buscarNaLigacao(l, "3078")[0].nome, "Clínica Aurora");
  assert.equal(buscarNaLigacao(l, "7777")[0].nome, "Dentista Sul");
  assert.equal(buscarNaLigacao(l, "30").length, 0);
  assert.equal(buscarNaLigacao(l, "").length, 2);
});

test("ligação: mudar status mantém a regra dos Leads", () => {
  const lead = { nome: "X", status: "novo", enviado_em: null };
  const agora = new Date("2026-10-25T12:00:00Z");
  assert.equal(mudancaDeStatus(lead, "novo", agora), null);
  const r = mudancaDeStatus(lead, "respondeu", agora);
  assert.equal(r.mudanca.status, "respondeu");
  assert.equal(r.mudanca.enviado_em, "2026-10-25T12:00:00.000Z");
  assert.equal(r.mudanca.aberto_em, null);
  const volta = mudancaDeStatus({ ...lead, status: "enviado", enviado_em: "2026-10-20T00:00:00Z" }, "novo", agora);
  assert.equal(volta.mudanca.retomadas, 0);
  assert.ok(volta.confirmar.includes("Não contatado"));
  assert.equal(mudancaDeStatus({ ...lead, status: "enviado" }, "novo", agora).confirmar, undefined);
});

// ── Registro local das ligações ──
import { lerRegistro, marcarLigacao } from "../.teste-build/ligacao-local.js";

test("ligação local: marcar soma no dia e guarda a data do lead", () => {
  const t1 = new Date("2026-10-25T15:00:00Z");
  let r = lerRegistro(null, t1);
  assert.deepEqual(r, { dia: "2026-10-25", hoje: 0, ultima: {} });
  r = marcarLigacao(r, "a", t1);
  r = marcarLigacao(r, "b", new Date("2026-10-25T16:00:00Z"));
  assert.equal(r.hoje, 2);
  assert.equal(r.ultima.a, "2026-10-25T15:00:00.000Z");
});

test("ligação local: no dia seguinte o contador zera e as datas ficam", () => {
  const r = marcarLigacao(lerRegistro(null, new Date("2026-10-25T15:00:00Z")), "a", new Date("2026-10-25T15:00:00Z"));
  const amanha = new Date("2026-10-26T15:00:00Z");
  const lido = lerRegistro(JSON.stringify(r), amanha);
  assert.equal(lido.hoje, 0);
  assert.ok(lido.ultima.a);
  assert.equal(marcarLigacao(r, "b", amanha).hoje, 1);
});

test("ligação local: texto quebrado ou estranho volta vazio", () => {
  const agora = new Date("2026-10-25T15:00:00Z");
  for (const lixo of ["{", "[]", "123", '{"hoje":"x","ultima":{"a":5}}'])
    assert.deepEqual(lerRegistro(lixo, agora), { dia: "2026-10-25", hoje: 0, ultima: {} });
});
