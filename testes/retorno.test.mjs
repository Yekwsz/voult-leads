// O retorno para quem não respondeu, e a fila que decide quem recebe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { assuntoSemDossie, mensagemDeRetorno, situacaoDoSite } from "../.teste-build/retorno.js";
import { diasDesdeContato, precisaRetorno, proximoRetorno } from "../.teste-build/canais.js";

const DIA = 86_400_000;
const agora = Date.parse("2026-09-24T12:00:00-03:00");
const haDias = (n) => new Date(agora - n * DIA).toISOString();

const lead = (whatsapp) => ({
  negocio: { placeId: "x", nome: "Clínica Teste" },
  canais: { whatsapp: { numero: "5551991234567", ...whatsapp } },
});

test("primeiro retorno com a oferta enquanto ela vale", () => {
  const texto = mensagemDeRetorno({
    numero: 1,
    nomeNegocio: "Banana Verde - Produtos Ecológicos",
    remetente: "Pietro",
    empresa: "VOULT",
    oportunidade: "site_a_apresentar",
    agora: new Date("2026-09-24T12:00:00-03:00"),
  });
  assert.match(texto, /^Oi, tudo bem\? Aqui é o Pietro, da VOULT\./);
  assert.match(texto, /20% de desconto/);
  assert.doesNotMatch(texto, /[—–]/, "sem travessão");
});

test("a oferta some depois do prazo", () => {
  const texto = mensagemDeRetorno({
    numero: 1,
    nomeNegocio: "Clínica Teste",
    remetente: "Pietro",
    empresa: "VOULT",
    agora: new Date("2026-11-02T12:00:00-03:00"),
  });
  assert.doesNotMatch(texto, /desconto/);
  assert.match(texto, /prévia/);
});

test("o assunto do retorno vem do que a primeira mensagem tratava", () => {
  const google = mensagemDeRetorno({
    numero: 1,
    nomeNegocio: ".Venturini Advogados Associados",
    remetente: "Pietro",
    empresa: "VOULT",
    oportunidade: "site_com_problema",
    tituloOportunidade: "Site do Google que saiu do ar",
  });
  assert.match(google, /link de site de vocês no Google/);

  const semSite = mensagemDeRetorno({
    numero: 1,
    nomeNegocio: ".Venturini Advogados Associados",
    remetente: "Pietro",
    empresa: "VOULT",
    oportunidade: "sem_site",
  });
  assert.match(semSite, /um site para a Venturini Advogados Associados/);
});

test("o segundo retorno é o último e diz isso", () => {
  const texto = mensagemDeRetorno({
    numero: 2,
    nomeNegocio: "Clínica Teste",
    remetente: "Pietro",
    empresa: "VOULT",
    oportunidade: "atendimento",
  });
  assert.match(texto, /última mensagem/);
  assert.match(texto, /@voult\.br/);
  // Para outra empresa, o @ da VOULT não aparece.
  const outro = mensagemDeRetorno({ numero: 2, nomeNegocio: "X", remetente: "Ana", empresa: "Estúdio Ana" });
  assert.doesNotMatch(outro, /@voult/);
});

test("fila: três dias depois da primeira mensagem entra", () => {
  assert.equal(precisaRetorno(lead({ status: "contato_iniciado", contatadoEm: haDias(4) }), agora), true);
  assert.equal(precisaRetorno(lead({ status: "contato_iniciado", contatadoEm: haDias(1) }), agora), false);
});

test("fila: conta a partir do último retorno, e para no segundo", () => {
  const umRetornoRecente = lead({
    status: "contato_iniciado",
    contatadoEm: haDias(10),
    retornos: 1,
    ultimoRetornoEm: haDias(1),
  });
  assert.equal(precisaRetorno(umRetornoRecente, agora), false);

  const umRetornoAntigo = { ...umRetornoRecente, canais: { whatsapp: { ...umRetornoRecente.canais.whatsapp, ultimoRetornoEm: haDias(5) } } };
  assert.equal(precisaRetorno(umRetornoAntigo, agora), true);

  const doisRetornos = lead({
    status: "contato_iniciado",
    contatadoEm: haDias(20),
    retornos: 2,
    ultimoRetornoEm: haDias(10),
  });
  assert.equal(precisaRetorno(doisRetornos, agora), false);
  assert.equal(diasDesdeContato(doisRetornos, agora), -1);
});

test("fila: quem respondeu ou disse não nunca entra", () => {
  assert.equal(precisaRetorno(lead({ status: "respondeu", contatadoEm: haDias(10) }), agora), false);
  assert.equal(precisaRetorno(lead({ status: "perdeu", contatadoEm: haDias(10) }), agora), false);
});

test("próximo retorno: 1, depois 2, depois nenhum", () => {
  assert.equal(proximoRetorno({ status: "contato_iniciado", contatadoEm: haDias(4) }), 1);
  assert.equal(proximoRetorno({ status: "contato_iniciado", contatadoEm: haDias(8), retornos: 1 }), 2);
  assert.equal(proximoRetorno({ status: "contato_iniciado", contatadoEm: haDias(12), retornos: 2 }), null);
  assert.equal(proximoRetorno({ status: "nao_contatado", contatadoEm: null }), null);
  assert.equal(proximoRetorno(undefined), null);
});

test("retorno de quem tinha o endereço do site sem abrir", () => {
  const texto = mensagemDeRetorno({
    numero: 1,
    nomeNegocio: "Pizzaria Teste",
    remetente: "Pietro",
    empresa: "VOULT",
    oportunidade: "site_com_problema",
    tituloOportunidade: "Endereço do site não encontrado",
    agora: new Date("2026-09-24T12:00:00-03:00"),
  });
  assert.match(texto, /o endereço do site de vocês, que não está abrindo/);
  assert.doesNotMatch(texto, /[—–]/, "sem travessão");
});

test("retorno de quem tinha o aviso de segurança no site", () => {
  const texto = mensagemDeRetorno({
    numero: 1,
    nomeNegocio: "Escritório Teste",
    remetente: "Pietro",
    empresa: "VOULT",
    oportunidade: "site_com_problema",
    tituloOportunidade: "Aviso de segurança ao abrir o site",
    agora: new Date("2026-09-24T12:00:00-03:00"),
  });
  assert.match(texto, /o aviso de segurança que aparece ao abrir o site de vocês/);
});

test("ordem da lista: o endereço do site já pesa antes do diagnóstico", async () => {
  const { pontuar } = await import("../.teste-build/canais.js");
  const comSite = (site, diagnostico = null) => ({
    negocio: { placeId: site, nome: "Teste", site, categoria: "dentist", telefoneOrigem: "mapa" },
    canais: { whatsapp: { numero: "5551991234567", status: "nao_contatado" } },
    diagnostico,
  });
  const proprio = pontuar(comSite("https://clinicateste.com.br"));
  assert.ok(pontuar(comSite("https://clinicateste.negocio.site/")) > proprio, "Google desativado sobe");
  assert.ok(pontuar(comSite("https://clinicateste.wixsite.com/site")) > proprio, "site gratuito sobe");
  // Site do Google já medido como fora do ar não conta duas vezes.
  const medido = { alcancavel: false, erro: "HTTP 404", tempoCarregamentoMs: 300 };
  assert.equal(
    pontuar(comSite("https://clinicateste.negocio.site/", medido)),
    pontuar(comSite("https://clinicateste.com.br", medido)),
  );
});

test("retorno sem dossiê: o assunto sai do diagnóstico, e só quando é seguro", () => {
  const morto = { alcancavel: false, erro: "Domínio não encontrado" };
  const velho = { alcancavel: false, erro: "Destino não é um endereço público" };
  const barrado = { alcancavel: false, erro: "Bloqueado para leitura automática" };
  const ok = { alcancavel: true };
  assert.deepEqual(assuntoSemDossie("https://x.com.br", morto), { oportunidade: "site_com_problema", titulo: "Endereço do site não encontrado" });
  assert.equal(assuntoSemDossie("https://x.com.br", velho).titulo, "Site fora do ar");
  assert.equal(assuntoSemDossie(null, null).oportunidade, "sem_site");
  // Proteção contra robô e site que abre: nada a afirmar, fica o genérico.
  assert.equal(assuntoSemDossie("https://x.com.br", barrado), null);
  assert.equal(assuntoSemDossie("https://x.com.br", ok), null);
  const texto = mensagemDeRetorno({
    numero: 1, nomeNegocio: "Pugg Food & Beer", remetente: "Pietro", empresa: "VOULT",
    ...(() => { const a = assuntoSemDossie("https://www.pugghotdog.com.br/", velho); return { oportunidade: a.oportunidade, tituloOportunidade: a.titulo }; })(),
    agora: new Date("2026-09-24T12:00:00-03:00"),
  });
  assert.match(texto, /o site de vocês, que não estava abrindo/);
});

test("retorno com o site conferido agora: o fato novo entra, e só o que foi visto hoje", () => {
  const base = { numero: 1, nomeNegocio: "Clínica Santto Sorriso Odontológica", remetente: "Pietro", empresa: "VOULT", oportunidade: "site_com_problema", tituloOportunidade: "Site fora do ar", agora: new Date("2026-09-24T12:00:00-03:00") };
  const morto = mensagemDeRetorno({ ...base, diasDesdeContato: 18, verificacao: { situacao: "dominio", host: "santtosorriso.com.br" } });
  assert.match(morto, /Te mandei uma mensagem há um tempo sobre o site de vocês, que não estava abrindo\./);
  assert.match(morto, /Testei de novo hoje e o endereço santtosorriso\.com\.br continua fora do ar: o navegador diz que o servidor não foi encontrado\./);
  assert.doesNotMatch(morto, /se perdeu/);
  assert.doesNotMatch(morto, /[—–]/, "sem travessão");
  // Voltou a abrir: nada de "fora do ar", fica o texto de sempre.
  const voltou = mensagemDeRetorno({ ...base, diasDesdeContato: 3, verificacao: { situacao: "abre", host: "santtosorriso.com.br" } });
  assert.match(voltou, /esses dias .* e acho que ela se perdeu por aí\./);
  assert.doesNotMatch(voltou, /Testei/);
  // A primeira mensagem falava de outra coisa: o problema é notícia nova.
  const novo = mensagemDeRetorno({ ...base, tituloOportunidade: "Mostrar melhor o que o negócio oferece", oportunidade: "site_a_apresentar", verificacao: { situacao: "dominio", host: "x.com.br" } });
  assert.match(novo, /o endereço x\.com\.br está fora do ar/);
});

test("situação do site: proteção contra robô não vira afirmação", () => {
  assert.equal(situacaoDoSite({ alcancavel: false, erro: "Domínio não encontrado" }), "dominio");
  assert.equal(situacaoDoSite({ alcancavel: false, erro: "Tempo esgotado" }), "nao_abre");
  assert.equal(situacaoDoSite({ alcancavel: false, erro: "Certificado de segurança inválido" }), "certificado");
  assert.equal(situacaoDoSite({ alcancavel: false, erro: "Bloqueado para leitura automática" }), null);
  assert.equal(situacaoDoSite({ alcancavel: true }), "abre");
});
