// A conversa com quem respondeu: perguntas, prévia, retorno depois da
// prévia, preço com a conta do retorno e as objeções.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contaDoRetorno, emConversa, roteiroDaConversa } from "../.teste-build/conversa.js";

const antesDoPrazo = new Date("2026-09-25T12:00:00-03:00");
const depoisDoPrazo = new Date("2026-11-02T12:00:00-03:00");
const passo = (passos, id) => passos.find((p) => p.id === id);

test("a conversa abre para quem respondeu ou está negociando, e só para eles", () => {
  assert.equal(emConversa("respondeu"), true);
  assert.equal(emConversa("em_negociacao"), true);
  for (const status of ["nao_contatado", "contato_iniciado", "fechou", "perdeu", "numero_vazio", undefined, null]) {
    assert.equal(emConversa(status), false, String(status));
  }
});

test("o roteiro tem os 5 passos da conversa e as 4 objeções, nessa ordem", () => {
  const passos = roteiroDaConversa({ nomeNegocio: "Clínica Teste", agora: antesDoPrazo });
  assert.deepEqual(
    passos.map((p) => p.id),
    ["perguntas", "oferecer_previa", "mandar_previa", "depois_da_previa", "preco", "caro", "instagram", "pensar", "conhecido"],
  );
  assert.equal(passos.filter((p) => p.grupo === "conversa").length, 5);
  assert.equal(passos.filter((p) => p.grupo === "objecao").length, 4);
});

test("usa o nome curto do negócio, sem o complemento do cadastro", () => {
  const passos = roteiroDaConversa({ nomeNegocio: "Banana Verde - Produtos Ecológicos", agora: antesDoPrazo });
  assert.match(passo(passos, "oferecer_previa").texto, /o site da Banana Verde, sem compromisso/);
  assert.doesNotMatch(passo(passos, "oferecer_previa").texto, /Produtos Ecológicos/);
});

test("nenhum texto tem travessão, parêntese ou promessa de resultado", () => {
  const passos = roteiroDaConversa({
    nomeNegocio: "Clínica Teste",
    cidade: "Canoas",
    categoria: "dentist",
    preco: 4500,
    ticket: 250,
    vezesPorAno: 4,
    ideia: "responder ali as dúvidas que os clientes mais levam para a loja",
    agora: antesDoPrazo,
  });
  const promessa = /(vai|v[aã]o|ir[aá]) (trazer|render|gerar|aumentar|dobrar)|garant|faturar|est[aã]o perdendo/i;
  for (const p of passos) {
    assert.doesNotMatch(p.texto, /[—–]/, `travessão em ${p.id}`);
    assert.doesNotMatch(p.texto, /[()]/, `parêntese em ${p.id}`);
    assert.doesNotMatch(p.texto, promessa, `promessa em ${p.id}`);
  }
});

test("preço com a oferta enquanto ela vale: normal, com desconto e a data", () => {
  const texto = passo(roteiroDaConversa({ nomeNegocio: "X", preco: 4500, agora: antesDoPrazo }), "preco").texto;
  assert.match(texto, /O valor normal do site é R\$ 4\.500\./);
  assert.match(texto, /Até 31\/10, com os 20% de desconto, fica R\$ 3\.600\./);
  assert.match(texto, /Metade para começar e metade antes de publicar\./);
});

test("depois do prazo, o preço sai cheio e sem falar de desconto", () => {
  const texto = passo(roteiroDaConversa({ nomeNegocio: "X", preco: 4500, agora: depoisDoPrazo }), "preco").texto;
  assert.match(texto, /O site sai por R\$ 4\.500\./);
  assert.doesNotMatch(texto, /desconto/);
});

test("sem preço, o valor fica para preencher", () => {
  const texto = passo(roteiroDaConversa({ nomeNegocio: "X", agora: antesDoPrazo }), "preco").texto;
  assert.match(texto, /R\$ \[valor\]/);
});

test("a conta do retorno usa os números do dono: consulta de R$ 250, 4 vezes por ano", () => {
  // O exemplo do sistema de vendas (doc 06): R$ 1.000 por paciente, site de R$ 3.600, 4 pacientes.
  assert.deepEqual(contaDoRetorno(3600, 250, 4), { valorPorCliente: 1000, clientes: 4 });
  const texto = passo(
    roteiroDaConversa({ nomeNegocio: "X", preco: 4500, ticket: 250, vezesPorAno: 4, agora: antesDoPrazo }),
    "preco",
  ).texto;
  assert.match(texto, /um cliente novo vale uns R\$ 1\.000 por ano/);
  assert.match(texto, /São 4 clientes novos para o site se pagar\./);
});

test("a conta arredonda para cima e fala no singular quando é 1", () => {
  assert.equal(contaDoRetorno(3600, 1000, 3).clientes, 2);
  assert.equal(contaDoRetorno(900, 1000, 1).clientes, 1);
  const texto = passo(
    roteiroDaConversa({ nomeNegocio: "X", preco: 900, ticket: 1000, vezesPorAno: 1, agora: depoisDoPrazo }),
    "preco",
  ).texto;
  assert.match(texto, /Um cliente novo já paga o site\./);
});

test("sem ticket ou sem frequência, a conta do retorno não entra", () => {
  assert.equal(contaDoRetorno(3600, 250, 0), null);
  assert.equal(contaDoRetorno(3600, 0, 4), null);
  const texto = passo(roteiroDaConversa({ nomeNegocio: "X", preco: 4500, ticket: 250, agora: antesDoPrazo }), "preco").texto;
  assert.doesNotMatch(texto, /se pagar/);
});

test("o retorno depois da prévia traz a ideia nova quando existe", () => {
  const com = passo(
    roteiroDaConversa({ nomeNegocio: "Banana Verde", ideia: "responder ali as dúvidas da loja.", agora: antesDoPrazo }),
    "depois_da_previa",
  ).texto;
  assert.equal(
    com,
    "Oi, tudo bem? Tive uma ideia para a prévia do site da Banana Verde: responder ali as dúvidas da loja. Quer que eu te mostre como ficaria?",
  );
  const sem = passo(roteiroDaConversa({ nomeNegocio: "Banana Verde", agora: antesDoPrazo }), "depois_da_previa").texto;
  assert.match(sem, /Conseguiu ver o vídeo da prévia do site da Banana Verde\?/);
});

test("a objeção do Instagram mostra a busca do ramo na cidade, quando o ramo é conhecido", () => {
  const passos = roteiroDaConversa({ nomeNegocio: "Clínica Teste", cidade: "Canoas", categoria: "dentist", agora: antesDoPrazo });
  assert.match(passo(passos, "instagram").texto, /Quem procura "clínica odontológica em Canoas" no Google/);
  const semRamo = roteiroDaConversa({ nomeNegocio: "X", cidade: "Canoas", categoria: null, agora: antesDoPrazo });
  assert.match(passo(semRamo, "instagram").texto, /Quem procura o serviço de vocês no Google/);
});
