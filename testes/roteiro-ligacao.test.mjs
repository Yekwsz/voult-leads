// O roteiro de ligação: o .ts embutido bate com o .md e a divisão em seções
// mantém o texto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dividirRoteiro, ehFala, preencherOferta } from "../.teste-build/roteiro-ligacao.js";
import { ROTEIRO_LIGACAO_MD } from "../.teste-build/roteiro-ligacao-texto.js";

// No Windows o Git converte o .md para CRLF (core.autocrlf); o texto embutido usa LF.
const md = readFileSync(new URL("../docs/roteiro-ligacao.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("o texto embutido é o do docs/roteiro-ligacao.md (rode npm run roteiro se falhar)", () => {
  assert.equal(ROTEIRO_LIGACAO_MD, md);
});

test("divide nas 9 seções numeradas, em ordem", () => {
  const s = dividirRoteiro(md);
  assert.deepEqual(s.map((x) => x.numero), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(s[0].titulo, "Abertura: os primeiros 15 segundos");
});

test("falas entre aspas viram 'fala' e o resto fica como texto", () => {
  const s = dividirRoteiro(md);
  assert.equal(s[0].blocos[0].tipo, "texto");
  assert.ok(s[0].blocos.some((b) => b.tipo === "fala" && b.texto.startsWith("“Oi, [nome], aqui é o Pietro")));
  assert.ok(s[1].blocos.some((b) => b.tipo === "texto" && b.texto.startsWith("Não diga")));
  assert.ok(s[5].blocos.some((b) => b.tipo === "subtitulo" && b.texto.includes("Está caro")));
  assert.equal(ehFala("Texto comum."), false);
});

test("o roteiro tem o que foi pedido e nada proibido", () => {
  const s = dividirRoteiro(md);
  const subs = (n) => s[n - 1].blocos.filter((b) => b.tipo === "subtitulo").map((b) => b.texto);
  assert.equal(subs(1).filter((t) => t.startsWith("Variação")).length, 3);
  assert.deepEqual(subs(6), ["“Está caro”", "“Vou pensar”", "“Já tenho Instagram”", "“Não tenho tempo”", "“Manda por WhatsApp”", "“Já tenho site”"]);
  const cheio = preencherOferta(md);
  assert.ok(!cheio.includes("{{"), "todo marcador tem valor");
  for (const v of ["R$ 2.097", "R$ 4.620", "R$ 2.523", "R$ 1.048,50", "R$ 697", "R$ 1.200", "R$ 348,50", "R$ 150", "31 de dezembro de 2026"])
    assert.ok(cheio.includes(v), v);
  assert.ok(cheio.indexOf("R$ 2.097") < cheio.indexOf("R$ 697"), "o combo vem antes do site");
  assert.ok(!/7 dias/.test(cheio), "sem prazo inventado");
  assert.ok(!md.includes("—") && !md.includes(" – "), "sem travessão");
  assert.ok(!/\p{Extended_Pictographic}/u.test(md), "sem emoji");
});

test("nenhum parágrafo do markdown se perde na divisão", () => {
  const dentro = dividirRoteiro(md).flatMap((x) => x.blocos.map((b) => b.texto)).join("\n");
  for (const p of md.split(/\n{2,}/).map((x) => x.trim()).filter((x) => x && !x.startsWith("#")))
    assert.ok(dentro.includes(p), p.slice(0, 40));
});
