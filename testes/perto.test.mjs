// Perto de mim: o bairro decide quem entra, a reunião fica guardada sem
// confiar no navegador e a mensagem não inventa nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pertoDeMim,
  lerReunioes,
  marcarReuniao,
  quandoLegivel,
  mensagemPedirReuniao,
} from "../.teste-build/perto.js";

test("perto de mim: Rio Branco e arredores em Canoas, e só em Canoas", () => {
  assert.equal(pertoDeMim("Rua Dr. Nelson Paim Terra - Rio Branco, Canoas - RS, Brasil"), true);
  assert.equal(pertoDeMim("Av. Guilherme Schell, 100 - Centro, Canoas - RS, 92310-000, Brasil"), true);
  assert.equal(pertoDeMim("Rua X, 1 - Nossa Senhora das Graças, Canoas - RS"), true);
  assert.equal(pertoDeMim("Rua X, 1 - Centro, Porto Alegre - RS"), false, "Centro de outra cidade não");
  assert.equal(pertoDeMim("Rua X, 1 - Mathias Velho, Canoas - RS"), false);
  assert.equal(pertoDeMim(null), false);
});

test("reunião: marcar, limpar e ler de volta sem confiar no navegador", () => {
  const agora = new Date("2026-11-23T15:00:00Z");
  let r = marcarReuniao({}, "a", { telefoneDono: "(51) 99999-0000" }, agora);
  r = marcarReuniao(r, "a", { quando: "2026-11-25T10:30" }, agora);
  assert.deepEqual(lerReunioes(JSON.stringify(r)).a, { telefoneDono: "(51) 99999-0000", quando: "2026-11-25T10:30", em: agora.toISOString() });
  assert.deepEqual(marcarReuniao(r, "a", { telefoneDono: "", quando: "" }, agora), {});
  assert.deepEqual(lerReunioes("{"), {});
  assert.deepEqual(lerReunioes(JSON.stringify({ a: { quando: "amanhã" } })), {});
});

test("mensagem de reunião: pede manhã ou tarde; com data, confirma; sem travessão", () => {
  const agora = new Date("2026-11-23T15:00:00Z");
  assert.equal(quandoLegivel("2026-11-25T10:30"), "quarta, 25/11 às 10h30");
  const sem = mensagemPedirReuniao("Vecajo Estética", "", agora);
  assert.ok(sem.includes("manhã ou de tarde") && sem.includes("R$ 697") && sem.includes("R$ 2.097"), sem);
  const com = mensagemPedirReuniao("Vecajo Estética", "2026-11-25T14:00", agora);
  assert.ok(com.includes("quarta, 25/11 às 14h"), com);
  for (const m of [sem, com]) assert.ok(!/[–—]/.test(m));
  assert.ok(!mensagemPedirReuniao("X", "", new Date("2027-01-15T15:00:00Z")).includes("R$"));
});
