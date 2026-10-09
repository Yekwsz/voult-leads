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
