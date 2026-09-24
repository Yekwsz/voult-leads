// Endereço do site e perfil de cliente. Casos tirados do banco dele.
import { test } from "node:test";
import assert from "node:assert/strict";
import { classificarEnderecoSite } from "../.teste-build/endereco-site.js";
import { avaliarIcp } from "../.teste-build/icp.js";

const negocio = (nome, site = null, categoria = "dentist") => ({
  placeId: nome,
  nome,
  endereco: "",
  cidade: "Porto Alegre",
  uf: "RS",
  telefone: null,
  telefoneOrigem: null,
  site,
  instagram: null,
  email: null,
  nota: null,
  totalAvaliacoes: null,
  categoria,
});

test("site gratuito do Google é reconhecido como desativado", () => {
  const e = classificarEnderecoSite("https://venturini-advogados-associados.negocio.site/");
  assert.equal(e.tipo, "google_desativado");
  assert.equal(classificarEnderecoSite("https://cervejaria-duppabier.business.site/").tipo, "google_desativado");
});

test("subdomínio de construtor gratuito", () => {
  assert.deepEqual(
    [classificarEnderecoSite("https://moishele.wixsite.com/moishele").tipo, classificarEnderecoSite("https://moishele.wixsite.com/moishele").plataforma],
    ["gratuito", "Wix"],
  );
  assert.equal(classificarEnderecoSite("https://costuraajus-grvufrgq.manus.space/").tipo, "gratuito");
  assert.equal(classificarEnderecoSite("https://sites.google.com/view/minhaclinica").tipo, "gratuito");
});

test("página dentro de plataforma", () => {
  assert.equal(classificarEnderecoSite("http://www.autocarro.com.br/daldao").tipo, "plataforma");
  assert.equal(classificarEnderecoSite("https://www.ifood.com.br/delivery/porto-alegre-rs/x").plataforma, "iFood");
});

test("instituição pelo domínio", () => {
  assert.equal(classificarEnderecoSite("http://progepe.ufpr.br/portal/progepe/caiss/casa3/").tipo, "institucional");
  assert.equal(classificarEnderecoSite("https://www.oablondrina.org.br/").tipo, "institucional");
  assert.equal(classificarEnderecoSite("https://www.saude.rs.gov.br").tipo, "institucional");
});

test("página de unidade no site da rede", () => {
  assert.equal(classificarEnderecoSite("https://www.crossfit.com/gym/14409/crossfit-illustris").tipo, "franquia");
  assert.equal(classificarEnderecoSite("https://www.pakua.com/school/pantanal/").tipo, "franquia");
});

test("site próprio continua próprio, com ou sem caminho", () => {
  assert.equal(classificarEnderecoSite("https://bananaverde.eco.br/").tipo, "proprio");
  assert.equal(classificarEnderecoSite("mercadobergamota.com").tipo, "proprio");
  assert.equal(classificarEnderecoSite("https://www.josephynas.com/cardapio").tipo, "proprio");
  assert.equal(classificarEnderecoSite("https://www.lisboacar.com.br/lisboa-car-center/").tipo, "proprio");
});

test("ICP descarta instituição pelo nome e pelo site", () => {
  assert.ok(avaliarIcp(negocio("Ordem dos Advogados do Brasil/PR - Subseção Londrina")).descartar);
  assert.ok(avaliarIcp(negocio("FAASC - Federação das Associações de Apicultores")).descartar);
  assert.ok(avaliarIcp(negocio("Centro de Atenção à Saúde 3", "http://progepe.ufpr.br/x")).descartar);
  assert.ok(avaliarIcp(negocio("Unidade Básica de Saúde Vila Nova")).descartar);
  assert.ok(avaliarIcp(negocio("Ilustris Crossfit", "https://www.crossfit.com/gym/14409/crossfit-illustris")).descartar);
});

test("ICP não descarta negócio comum que usa 'centro' ou 'escola' no nome", () => {
  assert.equal(avaliarIcp(negocio("Centro Automotivo Canoas", null, "car_repair")).descartar, null);
  assert.equal(avaliarIcp(negocio("Escola de Surf Marco Polo", null, "water_sports")).descartar, null);
  assert.equal(avaliarIcp(negocio("Hoftalon Hospital dos Olhos", "https://hoftalon.com.br/", "doctors")).descartar, null);
  assert.equal(avaliarIcp(negocio("Banana Verde - Produtos Ecológicos", "https://bananaverde.eco.br/", "general")).descartar, null);
});

test("marca de carro no nome: concessionária sai, serviço independente fica", async () => {
  const { nomeDeRede } = await import("../.teste-build/redes.js");
  // As iniciais do dono de um lava-jato não são a General Motors.
  assert.equal(nomeDeRede("GM Wash Estética Automotiva"), false);
  assert.equal(nomeDeRede("BMW Mecânica Especializada"), false);
  assert.equal(nomeDeRede("Oficina VW do Zé"), false);
  assert.equal(nomeDeRede("Funilaria e Pintura Toyota Sul"), false);
  // Concessionária continua sendo rede.
  assert.equal(nomeDeRede("Chevrolet Sinoscar"), true);
  assert.equal(nomeDeRede("Kia Motors Canoas"), true);
  assert.equal(nomeDeRede("GM Veículos Porto Alegre"), true);
  // Rede que não é de carro não muda com palavra de serviço.
  assert.equal(nomeDeRede("Subway Lavagem"), true);
});

test("o ramo que vai para o lead: traduzido, e pelo nome quando a categoria é genérica", async () => {
  const { segmentoEmPortugues, ramoDoNegocio } = await import("../.teste-build/segmentos.js");
  assert.equal(segmentoEmPortugues("water_sports"), "Esportes aquáticos");
  assert.equal(segmentoEmPortugues("love_hotel"), "Motel");
  assert.equal(segmentoEmPortugues("clothes;second_hand"), "Roupas");
  assert.equal(segmentoEmPortugues("lavação_de_carro,_serviços_de_pintura,_serviços_gerais"), "Lavação de carro");
  assert.equal(segmentoEmPortugues("prestação_de_serviços_em_ti"), "Prestação de serviços em TI");
  // Categoria genérica: o ramo sai do nome, ou fica vazio.
  assert.equal(ramoDoNegocio({ nome: "Humana Odontologia", categoria: "yes" }), "Odontologia");
  assert.equal(ramoDoNegocio({ nome: "Guandalini, Campos Advogados", categoria: "company" }), "Advocacia");
  assert.equal(ramoDoNegocio({ nome: "Marcelo A Neto", categoria: "company" }), "");
  assert.equal(ramoDoNegocio({ nome: "Qualquer", categoria: "dentist" }), "Odontologia");
});

test("categoria genérica com o ramo no nome não é rebaixada", () => {
  const humana = avaliarIcp(negocio("Humana Odontologia", null, "yes"));
  assert.ok(!humana.rebaixar.includes("ramo não identificado"));
  const semPista = avaliarIcp(negocio("Marcelo A Neto Serviços", null, "company"));
  assert.ok(semPista.rebaixar.includes("ramo não identificado"));
});

test("gancho do card: o que a mensagem vai usar, na ordem do analista", async () => {
  const { ganchoDoLead } = await import("../.teste-build/gancho.js");
  const n = (site) => ({ placeId: "x", nome: "Teste", endereco: "", cidade: "Porto Alegre", uf: "RS", telefone: null, telefoneOrigem: null, site, instagram: null, email: null, nota: null, totalAvaliacoes: null, categoria: "dentist" });
  const d = (extra) => ({ placeId: "x", alcancavel: true, tempoCarregamentoMs: 900, temViewport: true, temWhatsapp: true, temTitle: true, temMetaDescription: true, temHttps: true, rodadoEm: "", ...extra });
  assert.deepEqual(ganchoDoLead(n("https://x.com.br"), d({ alcancavel: false, erro: "Domínio não encontrado" })), { texto: "Endereço do site não existe", forte: true });
  assert.equal(ganchoDoLead(n("https://x.negocio.site/"), null).texto, "Site do Google desativado");
  assert.match(ganchoDoLead(n("https://x.wixsite.com/site"), d({})).texto, /^Site em endereço gratuito/);
  assert.equal(ganchoDoLead(n("https://x.com.br"), d({ alcancavel: false, erro: "Tempo esgotado" })).texto, "Site fora do ar");
  assert.equal(ganchoDoLead(n("https://x.com.br"), d({ alcancavel: false, erro: "Bloqueado para leitura automática" })).forte, false);
  assert.equal(ganchoDoLead(n(null), null).texto, "Não tem site");
  assert.equal(ganchoDoLead(n("https://x.com.br"), d({})).forte, false);
});

test("site quebrado: o que o dono abre e vê quebrado, e só isso", async () => {
  const { siteQuebrado } = await import("../.teste-build/gancho.js");
  const n = (site) => ({ placeId: "x", nome: "Teste", endereco: "", cidade: "Porto Alegre", uf: "RS", telefone: null, telefoneOrigem: null, site, instagram: null, email: null, nota: null, totalAvaliacoes: null, categoria: "dentist" });
  const d = (extra) => ({ placeId: "x", alcancavel: true, tempoCarregamentoMs: 900, temViewport: true, temWhatsapp: true, temTitle: true, temMetaDescription: true, temHttps: true, rodadoEm: "", ...extra });
  assert.equal(siteQuebrado(n("https://x.com.br"), d({ alcancavel: false, erro: "Domínio não encontrado" })), true);
  assert.equal(siteQuebrado(n("https://x.negocio.site/"), null), true);
  assert.equal(siteQuebrado(n("https://x.com.br"), d({ alcancavel: false, erro: "Certificado de segurança inválido" })), true);
  assert.equal(siteQuebrado(n("https://x.com.br"), d({ alcancavel: false, erro: "Bloqueado para leitura automática" })), false);
  assert.equal(siteQuebrado(n("https://x.wixsite.com/site"), d({})), false, "gratuito funciona, só não é dele");
  assert.equal(siteQuebrado(n(null), null), false);
});
