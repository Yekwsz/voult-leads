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

test("saúde paga o preço de setor regulado; estética e massagem, o institucional", () => {
  assert.equal(ehSaude("Clínica odontológica"), true);
  assert.equal(ehSaude("Implantes dentários"), true);
  assert.equal(ehSaude("Biomedicina estética"), true);
  assert.equal(ehSaude("Harmonização facial"), true);
  assert.equal(ehSaude("Estética corporal e massagem"), false);
  assert.equal(ehSaude(null), false);
  const preco = (nicho) => roteiroDeResposta({ nome: "X", nicho }).find((r) => r.situacao === "Perguntou o preço").texto;
  assert.match(preco("Implantes dentários"), /R\$ 6\.000/);
  assert.match(preco("Estética facial"), /R\$ 4\.500/);
});

test("o roteiro leva o nome do lugar, não tem travessão e cobre as respostas comuns", () => {
  const r = roteiroDeResposta({ nome: "Clínica Teste", nicho: "Estética facial" });
  const situacoes = r.map((x) => x.situacao);
  for (const s of ["Perguntou o preço", "Disse que não tem interesse", "Disse que já tem Instagram", "Disse que vai pensar", "Fechou"]) {
    assert.ok(situacoes.includes(s), s);
  }
  assert.ok(r.some((x) => x.texto.includes("Clínica Teste")));
  for (const x of r) assert.ok(!/[–—]/.test(x.texto), `travessão em: ${x.situacao}`);
});

test("retomada traz o nome, o elogio real e pede para reenviar o vídeo", async () => {
  const { mensagemDeRetomada } = await import("../.teste-build/premium.js");
  const m = mensagemDeRetomada({ nome: "Orlete Donato Clinic", elogio: "A Orlete Donato tem 490 avaliações, todas somando 5,0." });
  assert.ok(m.includes("Orlete Donato Clinic"));
  assert.ok(m.includes("490 avaliações, todas somando 5,0. Com uma presença"), "elogio sem ponto duplicado");
  assert.ok(m.includes("vocês"));
  assert.ok(/vídeo/.test(m));
  assert.ok(!/[–—]/.test(m), "sem travessão");
});

test("retomada para profissional sozinha usa você, e funciona sem elogio", async () => {
  const { mensagemDeRetomada } = await import("../.teste-build/premium.js");
  const solo = mensagemDeRetomada({ nome: "Bruna Oliveira Estética Facial", elogio: "Você tem 68 avaliações", solo: true });
  assert.ok(solo.includes("para você uns dias atrás"));
  assert.ok(solo.includes("o seu trabalho"));
  const sem = mensagemDeRetomada({ nome: "Clínica X" });
  assert.ok(sem.includes("Clínica X") && !sem.includes("undefined") && !sem.includes(".."));
});

test("novos ficam em cima e enviados embaixo, na ordem de chegada", async () => {
  const { ordenarPremium } = await import("../.teste-build/premium.js");
  const r = ordenarPremium([{ id: 1, status: "enviado" }, { id: 2, status: "novo" }, { id: 3, status: "respondeu" }, { id: 4, status: "novo" }]);
  assert.deepEqual(r.map((x) => x.id), [2, 4, 1, 3]);
});

test("retomada usa o artigo certo: o Dr., o CEO", async () => {
  const { mensagemDeRetomada } = await import("../.teste-build/premium.js");
  const m = mensagemDeRetomada({ nome: "Dr. Haroldo Machado de Souza", artigo: "o", elogio: "O consultório tem 210 avaliações" });
  assert.ok(m.includes("site para o Dr. Haroldo"));
  assert.ok(m.includes("presença dessas, o Dr. Haroldo"));
  assert.ok(!m.includes("a Dr."));
});

test("abas: contatar oculta contatados quando pedido; retomar só enviados", async () => {
  const { filtrarPremium } = await import("../.teste-build/premium.js");
  const l = [{ nome: "Vivace", status: "enviado" }, { nome: "Devita", status: "novo" }, { nome: "Carlesso", status: "respondeu" }, { nome: "Ávila", status: "novo" }];
  assert.deepEqual(filtrarPremium(l, { aba: "contatar", ocultarContatados: true, ordem: "chegada" }).map((x) => x.nome), ["Devita", "Ávila"]);
  assert.deepEqual(filtrarPremium(l, { aba: "contatar", ocultarContatados: false, ordem: "chegada" }).map((x) => x.nome), ["Devita", "Ávila", "Vivace", "Carlesso"]);
  assert.deepEqual(filtrarPremium(l, { aba: "retomar", ocultarContatados: true, ordem: "chegada" }).map((x) => x.nome), ["Vivace"]);
  assert.deepEqual(filtrarPremium(l, { aba: "contatar", ocultarContatados: false, ordem: "alfabetica" }).map((x) => x.nome), ["Ávila", "Carlesso", "Devita", "Vivace"]);
});

test("retomada oferece a demonstração personalizada", async () => {
  const { mensagemDeRetomada } = await import("../.teste-build/premium.js");
  assert.ok(mensagemDeRetomada({ nome: "X" }).includes("demonstração personalizada"));
  assert.ok(mensagemDeRetomada({ nome: "X", solo: true }).includes("você tiver em mente"));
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
