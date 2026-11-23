// A oferta de fim de ano: a pilha de valor soma certo, nenhuma mensagem
// promete o que a VOULT não entrega (docs/ENTREGA-E-CUSTOS.md) e a mensagem
// gravada no banco ganha a oferta uma vez só.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BONUS_COMBO,
  ITENS_COMBO,
  PACOTE_COMBO,
  PACOTE_SITE,
  blocoDaOferta,
  comOferta,
  fraseCombo,
} from "../.teste-build/oferta.js";
import { mensagemInicial, mensagemDeRetomada, roteiroDeResposta } from "../.teste-build/premium.js";
import { mensagemOfertaInteressado, mensagemOfertaSemResposta } from "../.teste-build/retomada.js";
import { preencherOferta } from "../.teste-build/roteiro-ligacao.js";
import { ROTEIRO_LIGACAO_MD } from "../.teste-build/roteiro-ligacao-texto.js";

const AGORA = new Date("2026-11-23T15:00:00Z");
const DEPOIS = new Date("2027-01-15T15:00:00Z");

test("a pilha do combo: serviços somam R$ 4.620, com bônus R$ 5.320, e o preço fica R$ 2.097", () => {
  assert.deepEqual(ITENS_COMBO.map((i) => i.valor), [1200, 1500, 1200, 720]);
  assert.equal(PACOTE_COMBO.precoTabela, 4620);
  assert.equal(PACOTE_COMBO.valorTotal, 4620 + BONUS_COMBO.reduce((t, b) => t + b.valor, 0));
  assert.equal(PACOTE_COMBO.valorTotal, 5320);
  assert.equal(PACOTE_COMBO.preco, 2097);
  assert.equal(PACOTE_SITE.preco, 697);
  const c = fraseCombo();
  for (const i of [...ITENS_COMBO, ...BONUS_COMBO]) assert.ok(c.includes(i.nome), i.nome);
  for (const v of ["R$ 1.200", "R$ 1.500", "R$ 720", "R$ 4.620", "R$ 5.320", "R$ 2.097", "R$ 3.223"]) assert.ok(c.includes(v), v);
});

test("o fecho tem combo, site, pagamento, garantia honesta e a pergunta de qual prefere", () => {
  const b = blocoDaOferta("Pergunta do meio?");
  assert.ok(b.indexOf("R$ 2.097") < b.indexOf("Pergunta do meio?") && b.indexOf("Pergunta do meio?") < b.indexOf("R$ 697"));
  assert.ok(b.includes("faço os ajustes até você aprovar o que combinamos, e se eu não entregar, devolvo a entrada"));
  assert.ok(b.trim().endsWith("Qual dos dois faz mais sentido para vocês?"));
});

test("mensagem do banco ganha a oferta uma vez só, e nada depois da data", () => {
  const original = "Quantos clientes te procuram no Google?\n\nPosso te mostrar como ficaria?";
  const com = comOferta(original, AGORA);
  assert.ok(com.startsWith(original) && com.includes("R$ 2.097") && com.includes("R$ 697"));
  assert.equal(comOferta(com, AGORA), com, "não duplica");
  assert.equal(comOferta(original, DEPOIS), original);
});

test("nenhuma mensagem promete o que não se entrega: chatbot, IA, lembrete que confirma sozinho, resultado", () => {
  const PROIBIDO = /chatbot|intelig[eê]ncia artificial|\bIA\b|confirma ou remarca sozinho|atualizado sozinho|responde na hora|agenda online|garant(e|imos|ia de) (clientes|vendas|resultado)|aumento de vendas|primeira página do Google/i;
  const base = { nome: "Clínica Sol", curto: "Sol", artigo: "a", nicho: "Odontologia", endereco: "Rua X, 1 - Centro, Canoas - RS, 92000-000, Brasil" };
  const textos = [];
  for (const camada of ["padrao", "premium"])
    for (const link_atual of [null, "https://clinicasol.com.br"])
      for (const v of ["i1", "i2", "i3", "i4", "i5"])
        for (const quando of [AGORA, DEPOIS]) {
          const lead = { ...base, camada, link_atual };
          textos.push(mensagemInicial(lead, v, quando));
          for (const status of ["enviado", "visto", "encaminhou"])
            for (const n of [1, 2]) textos.push(mensagemDeRetomada({ ...lead, status, enviado_em: "2026-11-19T13:00:00Z" }, n, quando));
          for (const r of roteiroDeResposta(lead, quando)) textos.push(r.texto);
        }
  textos.push(mensagemOfertaInteressado(), mensagemOfertaSemResposta(), ...preencherOferta(ROTEIRO_LIGACAO_MD).split(/\n\n/).filter((p) => p.startsWith("“")));
  for (const t of textos) assert.doesNotMatch(t, PROIBIDO, t.slice(0, 160));
});
