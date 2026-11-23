// A fórmula de 26/10/2026 nos modelos de abertura: impacto, dor, apresentação
// com solução e CTA. A camada padrão vende site; a premium, serviços.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MODELOS_PADRAO, MODELOS_PREMIUM, modelosDaCamada } from "../.teste-build/modelos-padrao.js";
import { escolherModeloDaCamada, renderizarMensagem, renderizarAssunto } from "../.teste-build/mensagem.js";
import { falhasDaFormula, paragrafos } from "../.teste-build/formula-mensagem.js";

const lead = (extra = {}) => ({
  id: "1",
  negocio: {
    placeId: "abc123",
    nome: "Clínica Sorriso",
    endereco: "Rua A, 10, Canoas",
    cidade: "Canoas",
    uf: "RS",
    telefone: null,
    site: null,
    instagram: null,
    email: null,
    nota: null,
    totalAvaliacoes: null,
    categoria: "dentist",
    ...extra,
  },
  diagnostico: null,
  canais: {},
  anotacao: "",
});
const CONTEXTO = { remetente: "Pietro", empresa: "VOULT" };

function todas(modelos) {
  return modelos.map((m) => ({
    id: m.id,
    texto: renderizarMensagem(lead(), m, CONTEXTO),
    assunto: renderizarAssunto(lead(), m, CONTEXTO),
  }));
}

test("nenhuma mensagem de abertura começa com 'Oi' ou outra saudação", () => {
  for (const { id, texto } of [...todas(MODELOS_PADRAO), ...todas(MODELOS_PREMIUM)]) {
    assert.doesNotMatch(texto, /^\s*(oi|ol[aá]|bom dia|boa tarde|boa noite|tudo bem)/i, id);
    assert.doesNotMatch(texto, /tudo bem\?/i, id);
  }
});

test("nenhuma mensagem tem travessão, emoji ou chave sem preencher", () => {
  for (const { id, texto, assunto } of [...todas(MODELOS_PADRAO), ...todas(MODELOS_PREMIUM)]) {
    for (const t of [texto, assunto]) {
      assert.doesNotMatch(t, /[—–]/, id);
      assert.doesNotMatch(t, /\p{Extended_Pictographic}/u, id);
      assert.doesNotMatch(t, /\{\w+\}|undefined|null|NaN/, id);
    }
  }
});

test("as mensagens premium não oferecem site", () => {
  for (const { id, texto, assunto } of todas(MODELOS_PREMIUM)) {
    assert.doesNotMatch(texto, /\bsites?\b|website|landing/i, id);
    assert.doesNotMatch(assunto, /\bsites?\b/i, id);
  }
});

test("as mensagens da camada padrão continuam oferecendo site", () => {
  for (const { id, texto } of todas(MODELOS_PADRAO)) {
    assert.match(texto, /\bsite\b/i, id);
  }
});

test("todo modelo tem os quatro blocos na ordem da fórmula", () => {
  for (const camada of ["padrao", "premium"]) {
    for (const m of modelosDaCamada(camada)) {
      const texto = renderizarMensagem(lead(), m, CONTEXTO);
      const blocos = paragrafos(texto);
      assert.equal(blocos.length, 4, m.id);
      // 1 impacto: nada de apresentação
      assert.doesNotMatch(blocos[0], /\bSou o\b/, m.id);
      // 2 dor: sem interrogação e sem número inventado
      assert.doesNotMatch(blocos[1], /\?|\d+\s?%/, m.id);
      // 3 apresentação + solução
      assert.match(blocos[2], /^Sou o Pietro, responsável pela VOULT, e a gente trabalha justamente com isso: /, m.id);
      // 4 CTA: uma pergunta curta, sem preço
      assert.match(blocos[3], /\?/, m.id);
      assert.ok(blocos[3].length < 130, m.id);
      assert.doesNotMatch(blocos[3], /R\$|pre[cç]o|valor|desconto/i, m.id);
      assert.deepEqual(falhasDaFormula(texto, camada), [], m.id);
      assert.ok((texto.match(/\?/g) ?? []).length <= 2, m.id);
    }
  }
});

test("há cinco impactos diferentes no WhatsApp de cada camada", () => {
  for (const camada of ["padrao", "premium"]) {
    const zap = modelosDaCamada(camada).filter((m) => m.canal === "whatsapp");
    assert.equal(zap.length, 5, camada);
    const aberturas = zap.map((m) => paragrafos(renderizarMensagem(lead(), m, CONTEXTO))[0]);
    assert.equal(new Set(aberturas).size, 5, camada);
  }
});

test("o lead premium recebe sempre o mesmo modelo, e a cobertura passa pelos cinco", () => {
  const a = escolherModeloDaCamada(lead(), "whatsapp", "premium");
  assert.equal(a.id, escolherModeloDaCamada(lead(), "whatsapp", "premium").id);
  const vistos = new Set();
  for (let i = 0; i < 200; i++) {
    vistos.add(escolherModeloDaCamada(lead({ placeId: `id-${i}-x` }), "whatsapp", "premium").id);
  }
  assert.equal(vistos.size, 5);
  const padrao = escolherModeloDaCamada(lead(), "whatsapp", "padrao");
  assert.equal(padrao.id, "wpp-sem-site");
});

test("sem empresa preenchida a apresentação não deixa buraco", () => {
  const m = MODELOS_PADRAO.find((x) => x.id === "wpp-sem-site");
  const texto = renderizarMensagem(lead(), m, { remetente: "Pietro" });
  assert.match(texto, /Sou o Pietro e a gente trabalha justamente com isso/);
});

test("o validador pega os vícios da fórmula antiga", () => {
  const velho = "Oi, tudo bem?\n\nVi o seu perfil — gostei.\n\nSou o Pietro, da VOULT.\n\nQuer ver o site?";
  const falhas = falhasDaFormula(velho, "premium").join("|");
  assert.match(falhas, /saudação/);
  assert.match(falhas, /travessão/);
  assert.match(falhas, /quatro blocos|apresentação/);
  assert.match(falhas, /site/);
});

test("os fatos da IA premium proíbem site e não trazem a oportunidade de site", async () => {
  const { fatosDoNegocio } = await import("../.teste-build/escrever-mensagem.js");
  const l = lead({ site: "clinicasorriso.com.br" });
  const premium = fatosDoNegocio(l.negocio, null, { camada: "premium" }).join("\n");
  assert.match(premium, /JÁ TEM site/);
  assert.doesNotMatch(premium, /OPORTUNIDADE PRINCIPAL/);
  const padrao = fatosDoNegocio(l.negocio, null, {}).join("\n");
  assert.doesNotMatch(padrao, /JÁ TEM site/);
  assert.match(padrao, /Tem site: clinicasorriso\.com\.br/);
});

test("conversa e gancho: o lead premium não recebe oferta de site", async () => {
  const { roteiroDaConversa } = await import("../.teste-build/conversa.js");
  const { ganchoDoLead } = await import("../.teste-build/gancho.js");
  const dados = { nomeNegocio: "Clínica Sorriso", cidade: "Canoas", categoria: "dentist", preco: 2000, ticket: 400, vezesPorAno: 2, ideia: "lembrar quem faltou", agora: new Date("2026-10-26T12:00:00Z") };
  const premium = roteiroDaConversa({ ...dados, camada: "premium" });
  const padrao = roteiroDaConversa(dados);
  assert.deepEqual(premium.map((p) => p.id), padrao.map((p) => p.id));
  for (const passo of premium) {
    assert.doesNotMatch(`${passo.titulo} ${passo.texto}`, /\bsites?\b|prévia|Oi, tudo bem/i, passo.id);
    assert.doesNotMatch(passo.texto, /[—–]/, passo.id);
  }
  assert.ok(padrao.some((p) => /\bsite\b/.test(p.texto)), "o padrão continua falando do site");

  const sem = roteiroDaConversa({ nomeNegocio: "Clínica Sorriso", camada: "premium" }).find((p) => p.id === "depois_da_previa");
  assert.match(sem.texto, /^Conseguiu ver o vídeo de exemplo da Clínica Sorriso\?/);

  const l = lead();
  assert.equal(ganchoDoLead(l.negocio, null).texto, "Não tem site");
  assert.equal(ganchoDoLead(l.negocio, null, "premium").texto, "Agenda, atendimento e retorno de clientes");
  assert.equal(ganchoDoLead(l.negocio, null, "premium").forte, false);
});

test("respostas: as de valor são iguais nas duas camadas; as outras do premium não oferecem site", async () => {
  const { roteiroDeResposta } = await import("../.teste-build/premium.js");
  const dados = { nome: "Clínica Sorriso", nicho: "Odontologia", decisor: "a Dra. Ana" };
  const premium = roteiroDeResposta({ ...dados, camada: "premium" });
  const padrao = roteiroDeResposta(dados);
  assert.equal(premium.length, padrao.length);
  const DE_VALOR = new Set(["Perguntou o preço", "Perguntou da manutenção", "Achou caro", "Fechou"]);
  for (const r of premium) {
    assert.doesNotMatch(`${r.situacao} ${r.texto}`, /[—–]/, r.situacao);
    if (DE_VALOR.has(r.situacao)) {
      assert.equal(r.texto, padrao.find((p) => p.situacao === r.situacao).texto, r.situacao);
    } else {
      assert.doesNotMatch(r.texto, /\bsites?\b|prévia|R\$|Oi, tudo bem/i, r.situacao);
    }
  }
  assert.ok(padrao.some((r) => !DE_VALOR.has(r.situacao) && /\bsite\b/.test(r.texto)), "o padrão continua com site");
});

