// Qual versão traz a mensagem pronta do banco: hook (teste A/B de 22/10) e a fórmula nova de 26/10.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mensagemDoBanco } from "../.teste-build/premium.js";

test("hook, impacto e premium usam a mensagem do banco", () => {
  for (const v of ["hook1", "hook5", "impacto-v1", "impacto-v2", "premium-v1", "premium-v2"])
    assert.equal(mensagemDoBanco(v), true, v);
});

test("o resto continua gerado no código", () => {
  for (const v of ["v8-a", "v8", "", null, undefined])
    assert.equal(mensagemDoBanco(v), false, String(v));
});
