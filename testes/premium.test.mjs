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
