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



test("novos ficam em cima e enviados embaixo, na ordem de chegada", async () => {
  const { ordenarPremium } = await import("../.teste-build/premium.js");
  const r = ordenarPremium([{ id: 1, status: "enviado" }, { id: 2, status: "novo" }, { id: 3, status: "respondeu" }, { id: 4, status: "novo" }]);
  assert.deepEqual(r.map((x) => x.id), [2, 4, 1, 3]);
});


test("abas: contatar oculta contatados quando pedido; retomar só enviados", async () => {
  const { filtrarPremium } = await import("../.teste-build/premium.js");
  const l = [{ nome: "Vivace", status: "enviado" }, { nome: "Devita", status: "novo" }, { nome: "Carlesso", status: "respondeu" }, { nome: "Ávila", status: "novo" }];
  assert.deepEqual(filtrarPremium(l, { aba: "contatar", ocultarContatados: true, ordem: "chegada" }).map((x) => x.nome), ["Devita", "Ávila"]);
  assert.deepEqual(filtrarPremium(l, { aba: "contatar", ocultarContatados: false, ordem: "chegada" }).map((x) => x.nome), ["Devita", "Ávila", "Vivace", "Carlesso"]);
  assert.deepEqual(filtrarPremium(l, { aba: "retomar", ocultarContatados: true, ordem: "chegada" }).map((x) => x.nome), ["Vivace"]);
  const funil = [{ nome: "A", status: "visto" }, { nome: "B", status: "encaminhou" }, { nome: "C", status: "reuniao" }];
  assert.deepEqual(filtrarPremium(funil, { aba: "retomar", ocultarContatados: true, ordem: "chegada" }).map((x) => x.nome), ["A", "B"]);
  assert.deepEqual(filtrarPremium(l, { aba: "contatar", ocultarContatados: false, ordem: "alfabetica" }).map((x) => x.nome), ["Ávila", "Carlesso", "Devita", "Vivace"]);
});


test("busca pelo nome ignora acento e maiúscula", async () => {
  const { filtrarPremium } = await import("../.teste-build/premium.js");
  const lista = [
    { nome: "Clínica Devita", status: "novo" },
    { nome: "CEO Odontologia", status: "novo" },
    { nome: "Vargas Odontologia", status: "enviado" },
  ];
  const r = filtrarPremium(lista, { aba: "contatar", ocultarContatados: false, ordem: "alfabetica", busca: "clinica" });
  assert.deepEqual(r.map((l) => l.nome), ["Clínica Devita"]);
  const todos = filtrarPremium(lista, { aba: "contatar", ocultarContatados: false, ordem: "alfabetica", busca: "  " });
  assert.equal(todos.length, 3);
  const ret = filtrarPremium(lista, { aba: "retomar", ocultarContatados: true, ordem: "chegada", busca: "VARGAS" });
  assert.deepEqual(ret.map((l) => l.nome), ["Vargas Odontologia"]);
});

test("filtro de vídeo: com, sem (Prioridade A, B, C) e todos; Retomar ignora", async () => {
  const { filtrarPremium } = await import("../.teste-build/premium.js");
  const l = [
    { nome: "A1", status: "novo", video_url: "a.mp4", observacao: null },
    { nome: "S0", status: "novo", video_url: null, observacao: "sem marca" },
    { nome: "SC", status: "novo", video_url: null, observacao: "[Prioridade C] x" },
    { nome: "SA", status: "novo", video_url: null, observacao: "[Prioridade A] x" },
    { nome: "SB", status: "novo", video_url: null, observacao: "[Prioridade B] x" },
    { nome: "R", status: "enviado", video_url: null, observacao: null },
  ];
  const o = { aba: "contatar", ocultarContatados: true, ordem: "chegada" };
  assert.deepEqual(filtrarPremium(l, { ...o, video: "com" }).map((x) => x.nome), ["A1"]);
  assert.deepEqual(filtrarPremium(l, { ...o, video: "sem" }).map((x) => x.nome), ["SA", "SB", "SC", "S0"]);
  assert.equal(filtrarPremium(l, { ...o, video: "todos" }).length, 5);
  assert.deepEqual(filtrarPremium(l, { ...o, aba: "retomar", video: "com" }).map((x) => x.nome), ["R"]);
});

test("preço do roteiro é o atual: R$ 1.200, 7 dias, metade na entrega", () => {
  const preco = roteiroDeResposta({ nome: "X", nicho: "Clínica odontológica" }).find((r) => r.situacao === "Perguntou o preço").texto;
  assert.ok(preco.includes("R$ 1.200"));
  assert.match(preco, /7 dias/);
  assert.ok(preco.includes("R$ 120 por mês"));
  assert.ok(!preco.includes("6.000") && !preco.includes("4.500"));
});

test("nenhuma resposta do roteiro termina em fico no aguardo", () => {
  for (const r of roteiroDeResposta({ nome: "Clínica Teste", nicho: null })) assert.ok(!/fico no aguardo/i.test(r.texto), r.situacao);
});

test("retomadas: curtas, com pergunta, usam quem decide, e a segunda é a última", async () => {
  const { mensagemDeRetomada } = await import("../.teste-build/premium.js");
  const r1 = mensagemDeRetomada({ nome: "Degasperi", decisor: "a Dra. Fernanda" }, 1);
  assert.ok(r1.includes("A Dra. Fernanda conseguiu ver o vídeo do site da Degasperi?"));
  assert.ok(r1.endsWith("Posso?"));
  assert.ok(r1.length < 260, "curta");
  const solo = mensagemDeRetomada({ nome: "Dra. Ana", solo: true }, 1);
  assert.ok(solo.includes("para você ver"));
  const o = mensagemDeRetomada({ nome: "consultório da Morgana", artigo: "o" }, 1);
  assert.ok(o.includes("do site do consultório"));
  const r2 = mensagemDeRetomada({ nome: "Degasperi" }, 2);
  assert.ok(/Última mensagem/.test(r2) && r2.includes("7 dias"));
  for (const m of [r1, solo, o, r2]) assert.ok(!/[–—]/.test(m) && !m.includes("undefined"));
});

test("primeira mensagem v5: elogio com número na primeira linha, benefícios e pergunta", async () => {
  const { mensagemInicial } = await import("../.teste-build/premium.js");
  const base = { nome: "Odonto Alfaro Clínica Integrada", curto: "Odonto Alfaro", artigo: "a", decisor: "a Dra. Vanessa", nota: 5, avaliacoes: 77, link_atual: "nenhum site (o Google mostra 'Adicionar website')" };
  const a = mensagemInicial(base, "elogio");
  const linha1 = a.split("\n")[0];
  assert.ok(linha1.includes("77 avaliações nota 5,0 da Odonto Alfaro"), linha1);
  assert.ok(a.includes("já chama no WhatsApp") && a.includes("aparece sem site"));
  assert.ok(a.includes("Consegue mostrar para a Dra. Vanessa? Se ela gostar"));
  const b = mensagemInicial(base, "nome");
  assert.ok(b.startsWith("Oi, tudo bem? Esta mensagem é para a Dra. Vanessa: montei um site para a Odonto Alfaro"));
  assert.ok(b.includes("São 77 avaliações nota 5,0 no Google."));
  const dupla = mensagemInicial({ ...base, curto: "consultório da Morgana e da Manoela", artigo: "o", decisor: "a Dra. Morgana ou a Dra. Manoela" }, "elogio");
  assert.ok(dupla.includes("do consultório da Morgana") && dupla.includes("Se elas gostarem"));
  const sem = mensagemInicial({ ...base, decisor: null, link_atual: "o link de site do Google leva a uma página de links" }, "nome");
  assert.ok(sem.includes("77 avaliações") && sem.includes("quem decide sobre isso") && sem.includes("página de links"));
  for (const m of [a, b, dupla, sem]) {
    assert.ok(!/[–—]/.test(m) && !m.includes("undefined") && !m.includes("null"), m);
    assert.ok(m.trim().endsWith("sem compromisso."));
    assert.ok(m.length < 600, `tamanho ${m.length}`);
  }
});

test("primeira mensagem v5 para quem atende sozinha: vocativo e Posso?", async () => {
  const { mensagemInicial } = await import("../.teste-build/premium.js");
  const m = mensagemInicial({ nome: "Almeida Odontologia", solo: true, decisor: "a Dra. Tássila", nota: "4.9", avaliacoes: 40, link_atual: "nenhum site" });
  assert.ok(m.startsWith("Oi, Dra. Tássila, tudo bem? Vi as 40 avaliações nota 4,9 que você tem no Google"));
  assert.ok(m.includes("o seu perfil no Google aparece sem site") && m.endsWith("Posso?"));
});

test("variante fixa pelo id, e sem decisor é sempre elogio", async () => {
  const { varianteDoLead } = await import("../.teste-build/premium.js");
  assert.equal(varianteDoLead({ id: "abc", decisor: null }), "elogio");
  assert.equal(varianteDoLead({ id: "abc", decisor: "a Dra. X", solo: true }), "elogio");
  const ids = Array.from({ length: 40 }, (_, i) => `id-${i}-x`);
  const vs = ids.map((id) => varianteDoLead({ id, decisor: "a Dra. X" }));
  assert.ok(vs.includes("nome") && vs.includes("elogio"), "as duas aparecem");
  assert.equal(varianteDoLead({ id: "id-3-x", decisor: "a Dra. X" }), varianteDoLead({ id: "id-3-x", decisor: "a Dra. X" }));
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

test("primeira mensagem v5: grupo com doutor e doutora vira eles", async () => {
  const { mensagemInicial } = await import("../.teste-build/premium.js");
  const m = mensagemInicial({ nome: "Studio Alis", curto: "Studio Alis", artigo: "o", decisor: "o Dr. Iago ou a Dra. Allana", nota: 5, avaliacoes: 45, link_atual: "nenhum site" }, "nome");
  assert.ok(m.includes("Consegue passar para eles? Se eles gostarem"), m);
  assert.ok(m.includes("montei um site para o Studio Alis"));
});
