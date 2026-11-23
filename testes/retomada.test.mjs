// A aba Retomada: quem entra na lista, a faixa, a mensagem, o resultado que
// grava status sem voltar etapa, e o registro local à prova de lixo.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  faixaDaRetomada,
  filaDeRetomada,
  grupoDoNicho,
  lerRegistroRetomada,
  mensagemDaRetomada,
  statusDoResultado,
  ultimaInteracao,
  ehInteressado,
  filaDeInteressados,
  combinadoDoLead,
  validarNovoInteressado,
  MENSAGEM_RETOMADA_PADRAO,
  filaDaRetomada,
  mensagemOfertaInteressado,
  mensagemOfertaSemResposta,
  ofertaVigente,
  OFERTA_SITE,
  reais,
  dataPorExtenso,
} from "../.teste-build/retomada.js";

const lead = (id, status, extra = {}) => ({
  id,
  status,
  nicho: "Odontologia",
  avaliacoes: 10,
  enviado_em: "2026-10-03T12:00:00.000Z",
  retomado_em: null,
  retomadas: 0,
  ...extra,
});

test("cada status do banco cai na faixa certa; novo e fechou ficam de fora", () => {
  assert.equal(faixaDaRetomada({ status: "respondeu" }), "interesse");
  assert.equal(faixaDaRetomada({ status: "reuniao" }), "interesse");
  assert.equal(faixaDaRetomada({ status: "encaminhou" }), "vouver");
  assert.equal(faixaDaRetomada({ status: "visto" }), "visto");
  assert.equal(faixaDaRetomada({ status: "enviado" }), "sem");
  assert.equal(faixaDaRetomada({ status: "perdeu" }), "nao");
  assert.equal(faixaDaRetomada({ status: "novo" }), null);
  assert.equal(faixaDaRetomada({ status: "fechou" }), null);
});

test("perguntou preço vale para quem conversa, mas nunca tira o não", () => {
  assert.equal(faixaDaRetomada({ status: "visto" }, true), "preco");
  assert.equal(faixaDaRetomada({ status: "respondeu" }, true), "preco");
  assert.equal(faixaDaRetomada({ status: "perdeu" }, true), "nao");
  assert.equal(faixaDaRetomada({ status: "novo" }, true), null);
});

test("a fila só tem quem conversou e vem em ordem de chance", () => {
  const lista = [
    lead("a", "novo"),
    lead("b", "enviado", { avaliacoes: 500 }),
    lead("c", "visto", { avaliacoes: 50 }),
    lead("d", "perdeu"),
    lead("e", "encaminhou"),
    lead("f", "reuniao", { avaliacoes: 1 }),
    lead("g", "respondeu", { avaliacoes: 900 }),
    lead("h", "fechou"),
  ];
  const fila = filaDeRetomada(lista);
  assert.deepEqual(
    fila.map((i) => i.lead.id),
    ["f", "g", "e", "c", "b", "d"],
  );
  const comPreco = filaDeRetomada(lista, { c: true });
  assert.deepEqual(
    comPreco.map((i) => i.lead.id),
    ["f", "g", "c", "e", "b", "d"],
  );
});

test("vencida a oferta, a mensagem volta a ser a do Pietro: sem preço e sem travessão", () => {
  const depois = new Date("2027-01-01T12:00:00Z");
  assert.ok(MENSAGEM_RETOMADA_PADRAO.includes("aconteceu alguma coisa que a gente não conseguiu fechar"));
  assert.ok(!/R\$/.test(MENSAGEM_RETOMADA_PADRAO));
  assert.ok(!/[–—]/.test(MENSAGEM_RETOMADA_PADRAO));
  for (const f of ["interesse", "preco", "vouver", "visto", "sem"])
    assert.equal(mensagemDaRetomada(f, depois), MENSAGEM_RETOMADA_PADRAO);
});

test("oferta vigente: interessados e quem pediu preço recebem uma, sem resposta a outra, não só agradecimento", () => {
  const hoje = new Date("2026-11-23T15:00:00Z");
  for (const f of ["interesse", "preco", "vouver"]) assert.equal(mensagemDaRetomada(f, hoje), mensagemOfertaInteressado());
  for (const f of ["visto", "sem"]) assert.equal(mensagemDaRetomada(f, hoje), mensagemOfertaSemResposta());
  const n = mensagemDaRetomada("nao", hoje);
  assert.ok(!n.includes("?") && !/R\$/.test(n));
});

test("as duas ofertas dizem só o combinado: preço, preço normal, domínio, Google Meu Negócio e a data", () => {
  for (const m of [mensagemOfertaInteressado(), mensagemOfertaSemResposta()]) {
    assert.ok(m.includes("R$ 697") && m.includes("R$ 1.200") && m.includes("31 de dezembro de 2026"));
    assert.ok(m.includes("domínio") && m.includes("Google Meu Negócio"));
    assert.ok(m.includes("?"), "tem pergunta");
    assert.ok(!/[–—]/.test(m) && !/\p{Extended_Pictographic}/u.test(m));
    assert.ok(!/hospedagem|grátis|garant|mensalidade|por mês/i.test(m), "nada que ele não confirmou");
  }
  assert.ok(mensagemOfertaSemResposta().includes("R$ 503 a menos"));
});

test("a data e o preço da oferta mudam num lugar só e a oferta vence no fim do dia em Brasília", () => {
  assert.equal(dataPorExtenso("2027-03-05"), "5 de março de 2027");
  assert.equal(reais(1200), "R$ 1.200");
  assert.equal(reais(348.5), "R$ 348,50");
  assert.equal(OFERTA_SITE.validaAte, "2026-12-31");
  assert.equal(ofertaVigente(new Date("2027-01-01T02:59:00Z")), true);
  assert.equal(ofertaVigente(new Date("2027-01-01T03:01:00Z")), false);
  const outra = mensagemOfertaInteressado({ preco: 500, precoNormal: 900, validaAte: "2027-02-10" });
  assert.ok(outra.includes("R$ 500") && outra.includes("10 de fevereiro de 2027"));
});

test("fila da retomada: interessados primeiro, depois sem resposta, depois disse não; mais antigo antes", () => {
  const lista = [
    lead("sem-novo", "enviado", { enviado_em: "2026-11-20T12:00:00Z" }),
    lead("nao", "perdeu"),
    lead("sem-velho", "visto", { enviado_em: "2026-10-01T12:00:00Z" }),
    lead("int", "respondeu", { enviado_em: "2026-11-21T12:00:00Z" }),
    lead("preco", "enviado", { enviado_em: "2026-11-22T12:00:00Z" }),
    lead("novo", "novo"),
    lead("fechou", "fechou"),
  ];
  const f = filaDaRetomada(lista, { preco: true });
  assert.deepEqual(f.map((x) => x.lead.id), ["int", "preco", "sem-velho", "sem-novo", "nao"]);
  assert.deepEqual(f.map((x) => x.grupo), ["interessados", "interessados", "semResposta", "semResposta", "disseNao"]);
});

test("o resultado grava status mas nunca volta uma etapa nem mexe em cliente fechado", () => {
  assert.equal(statusDoResultado("enviado", "respondeu"), "respondeu");
  assert.equal(statusDoResultado("visto", "marcou"), "reuniao");
  assert.equal(statusDoResultado("encaminhou", "respondeu"), "respondeu");
  assert.equal(statusDoResultado("reuniao", "respondeu"), null);
  assert.equal(statusDoResultado("reuniao", "marcou"), null);
  assert.equal(statusDoResultado("respondeu", "respondeu"), null);
  assert.equal(statusDoResultado("perdeu", "respondeu"), "respondeu");
  assert.equal(statusDoResultado("visto", "nao"), "perdeu");
  assert.equal(statusDoResultado("perdeu", "nao"), null);
  assert.equal(statusDoResultado("fechou", "nao"), null);
  assert.equal(statusDoResultado("fechou", "respondeu"), null);
});

test("última interação: o retorno, senão o envio, senão nada", () => {
  assert.equal(
    ultimaInteracao(lead("a", "visto", { retomado_em: "2026-10-10T12:00:00.000Z" })),
    "2026-10-10T12:00:00.000Z",
  );
  assert.equal(ultimaInteracao(lead("a", "visto")), "2026-10-03T12:00:00.000Z");
  assert.equal(ultimaInteracao(lead("a", "visto", { enviado_em: null })), null);
});

test("grupo do nicho agrupa as variações livres do banco", () => {
  assert.equal(grupoDoNicho("Implantes e odontologia"), "Odontologia");
  assert.equal(grupoDoNicho("Odontologia, fisioterapia dermatofuncional e harmonização"), "Odontologia");
  assert.equal(grupoDoNicho("Estética avançada"), "Estética");
  assert.equal(grupoDoNicho("Massoterapia e estética"), "Estética");
  assert.equal(grupoDoNicho("veterinaria-premium"), "Veterinária");
  assert.equal(grupoDoNicho("fisioterapia-premium"), "Fisioterapia");
  assert.equal(grupoDoNicho("oficina-premium"), "Oficina");
  assert.equal(grupoDoNicho(null), "Outros");
});

test("o registro local aguenta texto quebrado e descarta entradas inválidas", () => {
  const vazio = { preco: {}, enviei: {}, resultado: {} };
  assert.deepEqual(lerRegistroRetomada(null), vazio);
  assert.deepEqual(lerRegistroRetomada("isto não é json"), vazio);
  assert.deepEqual(lerRegistroRetomada("42"), vazio);
  assert.deepEqual(lerRegistroRetomada("null"), vazio);
  const r = lerRegistroRetomada(
    JSON.stringify({
      preco: { a: true, b: "sim" },
      enviei: { a: "2026-11-04T12:00:00.000Z", b: 5 },
      resultado: { a: { tipo: "marcou", em: "2026-11-04T12:00:00.000Z" }, b: { tipo: "xx", em: "z" } },
    }),
  );
  assert.deepEqual(r.preco, { a: true });
  assert.deepEqual(r.enviei, { a: "2026-11-04T12:00:00.000Z" });
  assert.deepEqual(r.resultado, { a: { tipo: "marcou", em: "2026-11-04T12:00:00.000Z" } });
});

test("interessado: respondeu, reunião e encaminhou; perdeu só se foi marcado Não aqui", () => {
  const nenhum = new Set();
  for (const st of ["respondeu", "reuniao", "encaminhou"]) assert.equal(ehInteressado({ id: "a", status: st }, nenhum), true);
  for (const st of ["novo", "enviado", "visto", "fechou"]) assert.equal(ehInteressado({ id: "a", status: st }, nenhum), false);
  assert.equal(ehInteressado({ id: "a", status: "perdeu" }, nenhum), false);
  assert.equal(ehInteressado({ id: "a", status: "perdeu" }, new Set(["a"])), true);
});

test("a fila de interessados vai do mais antigo ao mais novo; sem data fica no fim", () => {
  const lista = [
    lead("novo", "respondeu", { enviado_em: "2026-11-02T12:00:00.000Z" }),
    lead("velho", "reuniao", { enviado_em: "2026-10-03T12:00:00.000Z" }),
    lead("semdata", "encaminhou", { enviado_em: null }),
    lead("retomado", "respondeu", { enviado_em: "2026-10-01T12:00:00.000Z", retomado_em: "2026-10-20T12:00:00.000Z" }),
    lead("visto", "visto"),
    lead("naoaqui", "perdeu"),
    lead("naomarcado", "perdeu", { enviado_em: "2026-09-30T12:00:00.000Z" }),
  ];
  const fila = filaDeInteressados(lista, {}, new Set(["naomarcado"]));
  assert.deepEqual(fila.map((i) => i.lead.id), ["naomarcado", "velho", "retomado", "novo", "semdata"]);
  assert.equal(fila[0].faixa, "nao");
  assert.equal(fila[1].faixa, "interesse");
  assert.equal(fila[4].faixa, "vouver");
  const comPreco = filaDeInteressados(lista, { velho: true }, new Set());
  assert.equal(comPreco.find((i) => i.lead.id === "velho").faixa, "preco");
});

test("o combinado sai só do status e não inventa nada", () => {
  assert.match(combinadoDoLead({ status: "respondeu" }), /sem fechar/);
  assert.match(combinadoDoLead({ status: "reuniao" }), /Reunião marcada/);
  assert.match(combinadoDoLead({ status: "encaminhou" }), /sem retorno registrado/);
  assert.equal(combinadoDoLead({ status: "perdeu" }), "Disse que não.");
  assert.equal(combinadoDoLead({ status: "novo" }), "");
});

test("adicionar interessado: valida e monta só os campos combinados", () => {
  const base = { usuario_id: "u1", nome: "Clínica Sorriso", telefone: "(51) 99999-0000", nicho: "Odontologia", data: "2026-11-04", observacao: "Pediu proposta", camada: "padrao" };
  const ok = validarNovoInteressado(base);
  assert.equal(ok.ok, true);
  assert.deepEqual(Object.keys(ok.linha).sort(), ["camada", "enviado_em", "nicho", "nome", "observacao", "slug", "status", "telefone", "usuario_id", "whatsapp"]);
  assert.equal(ok.linha.status, "respondeu");
  assert.match(ok.linha.slug, /^interessado-clinica-sorriso-[a-z0-9]+$/);
  assert.equal(ok.linha.enviado_em, "2026-11-04T15:00:00.000Z");
  assert.equal(ok.linha.whatsapp, ok.linha.telefone);
  const vazio = validarNovoInteressado({ ...base, nicho: "  ", observacao: "" });
  assert.equal(vazio.linha.nicho, null);
  assert.equal(vazio.linha.observacao, null);
  assert.equal(validarNovoInteressado({ ...base, nome: " a " }).ok, false);
  assert.equal(validarNovoInteressado({ ...base, telefone: "12345" }).ok, false);
  assert.equal(validarNovoInteressado({ ...base, data: "04/11/2026" }).ok, false);
  assert.equal(validarNovoInteressado({ ...base, usuario_id: "" }).ok, false);
  assert.equal(validarNovoInteressado({ ...base, camada: "outra" }).ok, false);
});
