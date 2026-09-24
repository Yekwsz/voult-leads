// A seleção da busca e a leitura dos sinais do site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { selecionar } from "../.teste-build/qualidade.js";
import { barradoPorProtecao, comoHttp, decodificarHtml, enderecoAlternativo, lerSinais } from "../.teste-build/diagnostico.js";

test("página em ISO-8859-1 é lida com acento certo", () => {
  const bytes = Buffer.from('<meta charset="iso-8859-1"><title>Clínica Odontológica</title>', "latin1");
  assert.match(decodificarHtml(bytes, "text/html"), /Clínica Odontológica/);
  // Sem declarar nada, e UTF-8 falhando: cai para Latin-1.
  const semDeclarar = Buffer.from("<title>Clínica Odontológica é ótima à noite</title>", "latin1");
  assert.match(decodificarHtml(semDeclarar, null), /Clínica Odontológica é ótima à noite/);
  // UTF-8 normal continua normal.
  const utf8 = Buffer.from("<title>Clínica Odontológica</title>", "utf8");
  assert.match(decodificarHtml(utf8, "text/html; charset=utf-8"), /Clínica Odontológica/);
});

const negocio = (nome, extra = {}) => ({
  placeId: nome,
  nome,
  endereco: "Rua Tal, 123, Centro",
  cidade: "Porto Alegre",
  uf: "RS",
  telefone: null,
  telefoneOrigem: null,
  site: null,
  instagram: null,
  email: null,
  nota: null,
  totalAvaliacoes: null,
  categoria: "restaurant",
  ...extra,
});

test("o mesmo site em duas empresas sem relação sai das duas, e as duas ficam", () => {
  const lista = [
    negocio("Auma Street Bar", { site: "https://gobtc.com.br", telefone: "+5551991110001", categoria: "pub" }),
    negocio("Marcelo A Neto", { site: "https://gobtc.com.br", telefone: "+5551991110002", categoria: "company" }),
  ];
  const r = selecionar(lista, "qualquer");
  assert.equal(r.length, 2, "as duas empresas continuam na lista");
  assert.ok(r.every((a) => a.negocio.site === null), "o site do diretório sai das duas");
});

test("site compartilhado fica com a empresa cujo nome bate com o domínio", () => {
  const lista = [
    negocio("Pizzaria Don Loreto", { site: "https://www.donloretopizzaria.com.br/", telefone: "+5551991110003" }),
    negocio("Bar do Zé", { site: "https://www.donloretopizzaria.com.br/", telefone: "+5551991110004", categoria: "pub" }),
  ];
  const r = selecionar(lista, "qualquer");
  const dono = r.find((a) => a.negocio.nome === "Pizzaria Don Loreto");
  const outro = r.find((a) => a.negocio.nome === "Bar do Zé");
  assert.equal(dono.negocio.site, "https://www.donloretopizzaria.com.br/");
  assert.equal(outro.negocio.site, null);
});

test("duas lojas com página no mesmo portal não viram um lead só", () => {
  const lista = [
    negocio("Daldão Automóveis", { site: "http://www.autocarro.com.br/daldao", telefone: "+5551991110005", categoria: "car" }),
    negocio("Silva Veículos", { site: "http://www.autocarro.com.br/silva", telefone: "+5551991110006", categoria: "car" }),
  ];
  assert.equal(selecionar(lista, "qualquer").length, 2);
});

test("instituição sai da lista", () => {
  const lista = [
    negocio("Centro de Atenção à Saúde 3", { site: "http://progepe.ufpr.br/x", telefone: "+5541991110007", uf: "PR", cidade: "Curitiba", categoria: "clinic" }),
    negocio("Clínica Boa", { telefone: "+5551991110008", categoria: "clinic" }),
  ];
  const nomes = selecionar(lista, "qualquer").map((a) => a.negocio.nome);
  assert.deepEqual(nomes, ["Clínica Boa"]);
});

const pagina = (corpo, head = "") =>
  `<html><head>${head}</head><body>${corpo}</body></html>`;
const longo = "Somos uma clínica odontológica com atendimento humanizado. ".repeat(20);

test("ano antigo no rodapé", () => {
  const html = pagina(`<p>${longo}</p><footer>© 2019 Clínica Teste. Todos os direitos reservados.</footer>`);
  assert.equal(lerSinais(html, html, "Clínica Teste", null).anoRodape, 2019);
});

test("intervalo de anos conta o mais recente", () => {
  const html = pagina(`<footer>Copyright &copy; 2015-2026 Clínica Teste</footer>`);
  assert.equal(lerSinais(html, html, null, null).anoRodape, 2026);
});

test("página em construção", () => {
  const html = pagina(`<h1>Site em construção</h1><p>Volte em breve.</p>`);
  assert.equal(lerSinais(html, html, "Em breve", null).emConstrucao, true);
});

test("título genérico e descrição padrão", () => {
  const html = pagina(`<p>${longo}</p>`);
  const s = lerSinais(html, html, "Home", "Just another WordPress site");
  assert.equal(s.tituloGenerico, "Home");
  assert.equal(s.descricaoPadrao, true);
  assert.equal(lerSinais(html, html, "Clínica Teste | Implantes em Canoas", null).tituloGenerico, null);
});

test("toque para ligar e WhatsApp, e texto suficiente para afirmar ausência", () => {
  const com = pagina(`<p>${longo}</p><a href="tel:+555133334444">Ligar</a><a href="https://wa.me/5551999999999">WhatsApp</a>`);
  const s = lerSinais(com, com, "Clínica", null);
  assert.equal(s.temLinkTelefone, true);
  assert.equal(s.temLinkWhatsapp, true);
  assert.equal(s.textoSuficiente, true);

  const vazio = pagina(`<div id="root"></div>`);
  assert.equal(lerSinais(vazio, vazio, "App", null).textoSuficiente, false);
});

test("com e sem www: a outra forma do endereço", () => {
  assert.equal(enderecoAlternativo("https://www.pizzaria.com.br/"), "https://pizzaria.com.br/");
  assert.equal(enderecoAlternativo("pizzaria.com.br"), "https://www.pizzaria.com.br/");
  assert.equal(enderecoAlternativo("http://pizzaria.com.br/contato"), "http://www.pizzaria.com.br/contato");
  assert.equal(enderecoAlternativo("http://192.168.0.1"), null);
  assert.equal(enderecoAlternativo("www.com"), null);
  assert.equal(enderecoAlternativo("não é endereço"), null);
});

test("proteção contra robô não é site fora do ar", () => {
  const resp = (status, headers = {}) => ({ status, headers: new Headers(headers) });
  assert.equal(barradoPorProtecao(resp(403), "<title>Just a moment...</title><script src='/cdn-cgi/challenge-platform/x.js'>"), true);
  assert.equal(barradoPorProtecao(resp(503), "<title>Attention Required! | Cloudflare</title>"), true);
  assert.equal(barradoPorProtecao(resp(403, { "cf-mitigated": "challenge" }), ""), true);
  assert.equal(barradoPorProtecao(resp(429), ""), true);
  // 403 de hospedagem abandonada é problema de verdade, para qualquer um.
  assert.equal(barradoPorProtecao(resp(403), "<h1>403 Forbidden</h1><hr>nginx"), false);
  assert.equal(barradoPorProtecao(resp(404), "Just a moment"), false);
});

test("certificado inválido: o mesmo endereço pelo http", () => {
  assert.equal(comoHttp("https://www.escritorio.com.br/contato"), "http://www.escritorio.com.br/contato");
  assert.equal(comoHttp("www.escritorio.com.br"), "http://www.escritorio.com.br/");
  assert.equal(comoHttp("http://www.escritorio.com.br/"), null);
});
