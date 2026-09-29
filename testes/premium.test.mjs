// A aba Leads Premium: a mensagem se divide no lugar do vídeo e o link do WhatsApp sai certo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { linkWhatsPremium, partesDaMensagem } from "../.teste-build/premium.js";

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
