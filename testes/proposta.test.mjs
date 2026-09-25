// A proposta por escrito: escopo, preço da tabela, oferta, prazo e condições.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarProposta, precoDaTabela } from "../.teste-build/proposta.js";

const antes = new Date("2026-09-25T12:00:00-03:00");
const depois = new Date("2026-11-02T12:00:00-03:00");
const base = { nomeNegocio: "Banana Verde - Produtos Ecológicos", tipo: "institucional", remetente: "Pietro", empresa: "VOULT" };

test("institucional pela tabela: R$ 4.500, com os 20% até 31/10 fica R$ 3.600", () => {
  const p = montarProposta({ ...base, agora: antes });
  assert.equal(p.titulo, "Proposta de site institucional para a Banana Verde");
  assert.equal(p.precoCheio, 4500);
  assert.equal(p.precoFinal, 3600);
  assert.deepEqual(p.desconto, { percentual: 20, ate: "31/10" });
  assert.equal(p.validade, "31/10/2026");
  assert.equal(p.data, "25/09/2026");
});

test("saúde entra no preço de setor regulado da tabela", () => {
  assert.equal(precoDaTabela("institucional", "dentist"), 6000);
  assert.equal(precoDaTabela("institucional", "restaurant"), 4500);
  assert.equal(precoDaTabela("landing", "dentist"), 2200);
  const p = montarProposta({ ...base, categoria: "dentist", agora: antes });
  assert.equal(p.precoFinal, 4800);
});

test("depois da oferta, preço cheio e validade de 15 dias", () => {
  const p = montarProposta({ ...base, tipo: "landing", agora: depois });
  assert.equal(p.precoFinal, 2200);
  assert.equal(p.desconto, null);
  assert.equal(p.validade, "17/11/2026");
  assert.doesNotMatch(p.resumoWhatsapp, /desconto/);
});

test("o preço digitado vale mais que o da tabela", () => {
  assert.equal(montarProposta({ ...base, preco: 1200, agora: depois }).precoFinal, 1200);
});

test("assinatura e resumo para o WhatsApp", () => {
  const p = montarProposta({ ...base, agora: antes });
  assert.equal(p.assinatura, "Pietro, responsável pela VOULT");
  assert.equal(
    p.resumoWhatsapp,
    "Segue a proposta do site da Banana Verde: site institucional por R$ 3.600, já com os 20% de desconto que valem até 31/10. Metade para começar e metade antes de publicar, e o prazo é de 3 a 5 semanas a partir do material. Qualquer dúvida é só me chamar.",
  );
});

test("manutenção com valor só quando ele marca", () => {
  assert.match(montarProposta({ ...base, agora: antes }).depois.at(-1), /opcional\.$/);
  assert.match(montarProposta({ ...base, manutencao: true, agora: antes }).depois.at(-1), /R\$ 250 por mês/);
});

test("nenhum texto tem travessão ou promessa de venda", () => {
  const promessa = /(vai|v[aã]o|ir[aá]) (trazer|render|gerar|aumentar|dobrar)|faturar|mais clientes|mais vendas/i;
  for (const tipo of ["landing", "institucional", "sistema", "loja"]) {
    const p = montarProposta({ ...base, tipo, manutencao: true, agora: antes });
    const textos = [p.titulo, p.prazo, p.pagamento, p.resumoWhatsapp, ...p.itens, ...p.etapas, ...p.precisamos, ...p.garantias, ...p.depois];
    for (const t of textos) {
      assert.doesNotMatch(t, /[—–]/, t);
      assert.doesNotMatch(t, promessa, t);
    }
  }
});
