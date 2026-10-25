// O roteiro de ligação: o .ts embutido bate com o .md e a divisão em seções
// mantém o texto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dividirRoteiro, ehFala } from "../.teste-build/roteiro-ligacao.js";
import { ROTEIRO_LIGACAO_MD } from "../.teste-build/roteiro-ligacao-texto.js";

// No Windows o Git converte o .md para CRLF (core.autocrlf); o texto embutido usa LF.
const md = readFileSync(new URL("../docs/roteiro-ligacao.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("o texto embutido é o do docs/roteiro-ligacao.md (rode npm run roteiro se falhar)", () => {
  assert.equal(ROTEIRO_LIGACAO_MD, md);
});

test("divide nas 10 seções numeradas, em ordem", () => {
  const s = dividirRoteiro(md);
  assert.deepEqual(s.map((x) => x.numero), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(s[0].titulo, "Abertura de 15 segundos");
});

test("falas entre aspas viram 'fala' e o resto fica como texto", () => {
  const s = dividirRoteiro(md);
  assert.equal(s[0].blocos[0].tipo, "fala");
  assert.ok(s[0].blocos[0].texto.startsWith("“Oi, [nome]."));
  assert.ok(s[1].blocos.some((b) => b.tipo === "texto" && b.texto.startsWith("Não diga")));
  assert.ok(s[6].blocos.some((b) => b.tipo === "subtitulo" && b.texto.includes("Quanto custa")));
  assert.equal(ehFala("Texto comum."), false);
});

test("nenhum parágrafo do markdown se perde na divisão", () => {
  const dentro = dividirRoteiro(md).flatMap((x) => x.blocos.map((b) => b.texto)).join("\n");
  for (const p of md.split(/\n{2,}/).map((x) => x.trim()).filter((x) => x && !x.startsWith("#")))
    assert.ok(dentro.includes(p), p.slice(0, 40));
});
