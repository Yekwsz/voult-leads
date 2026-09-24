// O analista escolhe UMA oportunidade a partir de evidência. Estes casos
// fixam a ordem e as regras de honestidade (não afirmar ausência em site
// que não pôde ser lido).
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarDossie } from "../.teste-build/analista.js";

const negocio = (extra = {}) => ({
  placeId: "x",
  nome: "Clínica Teste",
  endereco: "",
  cidade: "Porto Alegre",
  uf: "RS",
  telefone: "+5551991234567",
  telefoneOrigem: "whatsapp_site",
  site: "https://clinicateste.com.br",
  instagram: null,
  email: null,
  nota: null,
  totalAvaliacoes: null,
  categoria: "dentist",
  ...extra,
});

const diagOk = (extra = {}) => ({
  placeId: "x",
  alcancavel: true,
  tempoCarregamentoMs: 1200,
  temViewport: true,
  temWhatsapp: true,
  temTitle: true,
  temMetaDescription: true,
  temHttps: true,
  rodadoEm: new Date().toISOString(),
  ...extra,
});

const sinais = (extra = {}) => ({
  anoRodape: null,
  emConstrucao: false,
  tituloGenerico: null,
  descricaoPadrao: false,
  temLinkTelefone: true,
  temLinkWhatsapp: true,
  textoSuficiente: true,
  ...extra,
});

const perfil = (extra = {}, s = {}) => ({
  titulo: "Clínica Teste | Odontologia em Porto Alegre",
  descricao: "Implantes, clareamento e lentes de contato dental em Porto Alegre.",
  secoes: ["Nossos tratamentos", "Equipe"],
  trechos: [],
  ofertas: [],
  paginaOfertas: null,
  sinais: sinais(s),
  ...extra,
});

test("sem site e sem Instagram: primeiro site", () => {
  const d = montarDossie(negocio({ site: null }), null, {});
  assert.equal(d.oportunidade.id, "sem_site");
  assert.doesNotMatch(d.oportunidade.solucao, /SEO/);
});

test("site do Google desativado vem antes de tudo", () => {
  const d = montarDossie(
    negocio({ site: "https://clinica-teste.negocio.site/" }),
    diagOk({ alcancavel: false }),
    {},
  );
  assert.equal(d.oportunidade.titulo, "Site do Google que saiu do ar");
  assert.equal(d.presencaSite, "nao_abre");
  assert.equal(d.criterios.urgencia, 3);
});

test("endereço gratuito do Wix vira 'site com endereço próprio'", () => {
  const d = montarDossie(
    negocio({ site: "https://clinicateste.wixsite.com/inicio" }),
    diagOk(),
    { perfil: perfil() },
  );
  assert.equal(d.oportunidade.id, "sem_dominio");
  assert.match(d.oportunidade.porque, /Wix/);
});

test("página em construção", () => {
  const d = montarDossie(negocio(), diagOk(), { perfil: perfil({}, { emConstrucao: true }) });
  assert.equal(d.oportunidade.id, "site_parado");
  assert.equal(d.oportunidade.titulo, "Site em construção");
});

test("rodapé com ano antigo vira 'site parado', ano recente não", () => {
  const velho = montarDossie(negocio(), diagOk(), { perfil: perfil({}, { anoRodape: 2019 }) });
  assert.equal(velho.oportunidade.id, "site_parado");
  assert.ok(velho.evidencias.some((e) => e.fato.includes("© 2019")));

  const recente = montarDossie(negocio(), diagOk(), {
    perfil: perfil({}, { anoRodape: new Date().getFullYear() - 1 }),
  });
  assert.notEqual(recente.oportunidade.id, "site_parado");
});

test("sem WhatsApp só é afirmado quando a página foi lida de verdade", () => {
  const lida = montarDossie(negocio(), diagOk({ temWhatsapp: false }), {
    perfil: perfil({}, { temLinkWhatsapp: false, temLinkTelefone: false }),
  });
  assert.equal(lida.oportunidade.id, "atendimento");
  assert.match(lida.oportunidade.porque, /toque para ligar/);

  // Site montado por script: o HTML chega vazio e a ausência não prova nada.
  const porScript = montarDossie(negocio(), diagOk({ temWhatsapp: false }), {
    perfil: perfil({}, { temLinkWhatsapp: false, textoSuficiente: false }),
  });
  assert.notEqual(porScript.oportunidade.id, "atendimento");
  assert.ok(!porScript.evidencias.some((e) => e.fato.includes("WhatsApp")));
});

test("título genérico vira 'como o site aparece no Google'", () => {
  const d = montarDossie(negocio(), diagOk(), { perfil: perfil({}, { tituloGenerico: "Home" }) });
  assert.equal(d.oportunidade.id, "google_fraco");
  assert.match(d.oportunidade.porque, /"Home"/);
});

test("site sem problema usa o que ele vende, sem frase de consultoria", () => {
  const d = montarDossie(negocio(), diagOk(), {
    perfil: perfil({ ofertas: ["Implantes", "Clareamento", "Lentes de contato dental"] }),
  });
  assert.equal(d.oportunidade.id, "site_a_apresentar");
  assert.match(d.oportunidade.solucao, /Implantes, Clareamento e Lentes de contato dental/);
  assert.doesNotMatch(d.oportunidade.argumento, /credibilidade|identidade/);
});

test("o argumento é estável para o mesmo negócio e varia entre negócios", () => {
  const a1 = montarDossie(negocio({ site: null, nome: "Clínica Alfa" }), null, {}).oportunidade.argumento;
  const a2 = montarDossie(negocio({ site: null, nome: "Clínica Alfa" }), null, {}).oportunidade.argumento;
  assert.equal(a1, a2);
  const nomes = ["Clínica Alfa", "Odonto Beta", "Sorriso Gama", "Dental Delta", "Estética Épsilon", "Studio Zeta"];
  const variantes = new Set(
    nomes.map((nome) => montarDossie(negocio({ site: null, nome }), null, {}).oportunidade.argumento),
  );
  assert.ok(variantes.size >= 2, "negócios diferentes deveriam receber argumentos diferentes");
});
