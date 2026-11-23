// Aba Ligação: a mesma chamada não conta duas vezes, e o quadro de anotação
// por lead guarda só o que é válido.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lerRegistro,
  registrarLigacao,
  lerAnotacoes,
  anotar,
} from "../.teste-build/ligacao-local.js";

test("atendeu e depois marcou conversa é uma ligação só; outra chamada depois soma", () => {
  const t = (min) => new Date(Date.parse("2026-11-23T13:00:00Z") + min * 60_000);
  let r = lerRegistro(null, t(0));
  r = registrarLigacao(r, "a", t(0));
  r = registrarLigacao(r, "a", t(1));
  r = registrarLigacao(r, "a", t(2));
  assert.equal(r.hoje, 1);
  assert.equal(r.ultima.a, t(2).toISOString());
  r = registrarLigacao(r, "b", t(3));
  assert.equal(r.hoje, 2);
  r = registrarLigacao(r, "a", t(40));
  assert.equal(r.hoje, 3);
});

test("quadro: anotar, limpar e ler de volta sem confiar no navegador", () => {
  const agora = new Date("2026-11-23T13:00:00Z");
  let q = anotar({}, "a", { atendeu: "sim", falouComDono: "nao", interesse: "medio" }, agora);
  q = anotar(q, "a", { proximoPasso: "ligar para a Ana, a dona", data: "2026-11-24" }, agora);
  const lido = lerAnotacoes(JSON.stringify(q));
  assert.deepEqual(lido.a, {
    atendeu: "sim", falouComDono: "nao", interesse: "medio",
    proximoPasso: "ligar para a Ana, a dona", data: "2026-11-24", em: agora.toISOString(),
  });
  const vazio = anotar(q, "a", { atendeu: "", falouComDono: "", interesse: "", proximoPasso: "", data: "" }, agora);
  assert.deepEqual(vazio, {});
});

test("quadro: lixo no localStorage vira vazio campo a campo", () => {
  assert.deepEqual(lerAnotacoes("{"), {});
  assert.deepEqual(lerAnotacoes("[1,2]"), {});
  const r = lerAnotacoes(JSON.stringify({ a: { atendeu: "talvez", interesse: "alto", data: "24/11" }, b: 5 }));
  assert.deepEqual(Object.keys(r), ["a"]);
  assert.equal(r.a.atendeu, "");
  assert.equal(r.a.interesse, "alto");
  assert.equal(r.a.data, "");
});
