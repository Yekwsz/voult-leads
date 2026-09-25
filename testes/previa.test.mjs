// A prévia do site montada com o que o app sabe do lead.
import { test } from "node:test";
import assert from "node:assert/strict";
import { familiaDoLead, montarPrevia } from "../.teste-build/previa.js";

const base = {
  nome: "Clínica Sorriso - Odontologia Integrada",
  categoria: "dentist",
  cidade: "Canoas",
  uf: "RS",
  telefone: "51991234567",
  endereco: "Rua Tiradentes, 100",
  nota: null,
  totalAvaliacoes: null,
};

test("o ramo decide a família da prévia", () => {
  assert.equal(familiaDoLead("dentist"), "consultorio");
  assert.equal(familiaDoLead("hairdresser"), "beleza");
  assert.equal(familiaDoLead("restaurant"), "comida");
  assert.equal(familiaDoLead(null), "servico");
  assert.equal(familiaDoLead("coisa que não existe no catálogo"), "servico");
});

test("usa o nome curto, o ramo e a cidade do lead", () => {
  const p = montarPrevia(base, { empresa: "VOULT" });
  assert.equal(p.nome, "Clínica Sorriso");
  assert.equal(p.inicial, "C");
  assert.equal(p.linha, "Odontologia em Canoas");
  assert.equal(p.cidadeUf, "Canoas, RS");
  assert.equal(p.cta, "Agendar pelo WhatsApp");
  assert.equal(p.rodape, "Prévia feita pela VOULT para a Clínica Sorriso. Sem compromisso.");
});

test("sem nota do Google, a prévia não inventa avaliação", () => {
  assert.equal(montarPrevia(base).nota, null);
});

test("com a nota que ele digitou, a prévia mostra nota e avaliações", () => {
  const p = montarPrevia(base, { nota: 5, avaliacoes: 97 });
  assert.deepEqual(p.nota, { valor: "5,0", avaliacoes: "97" });
});

test("nota fora de 0 a 5 ou sem número de avaliações não entra", () => {
  assert.equal(montarPrevia(base, { nota: 7, avaliacoes: 10 }).nota, null);
  assert.equal(montarPrevia(base, { nota: 4.8, avaliacoes: 0 }).nota, null);
});

test("sem telefone, endereço ou cidade, os campos ficam vazios em vez de inventados", () => {
  const p = montarPrevia({ ...base, telefone: null, endereco: "  ", cidade: "", categoria: null });
  assert.equal(p.telefone, null);
  assert.equal(p.endereco, null);
  assert.equal(p.cidadeUf, null);
  assert.equal(p.linha, null);
});

test("para outra empresa, o rodapé não fala da VOULT", () => {
  assert.equal(montarPrevia(base, { empresa: "Estúdio X" }).rodape, "Prévia de site para a Clínica Sorriso.");
});

test("nenhum texto da prévia tem travessão ou promessa de resultado", () => {
  const promessa = /(vai|v[aã]o|ir[aá]) (trazer|render|gerar|aumentar|dobrar)|garant|faturar|mais clientes/i;
  for (const categoria of ["dentist", "hairdresser", "restaurant", "shoes", null]) {
    const p = montarPrevia({ ...base, categoria }, { empresa: "VOULT", nota: 4.9, avaliacoes: 12 });
    const textos = [p.linha, p.cta, p.rodape, ...p.secoes.flatMap((s) => [s.titulo, s.texto])].filter(Boolean);
    for (const t of textos) {
      assert.doesNotMatch(t, /[—–]/, t);
      assert.doesNotMatch(t, promessa, t);
    }
  }
});
