// O analista escolhe UMA oportunidade a partir de evidência. Estes casos
// fixam a ordem e as regras de honestidade (não afirmar ausência em site
// que não pôde ser lido).
import { test } from "node:test";
import assert from "node:assert/strict";
import { comTempoConfirmado, montarDossie } from "../.teste-build/analista.js";
import { detectarMotivo } from "../.teste-build/motivo.js";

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

test("endereço que não existe: oportunidade própria, sem afirmar o motivo", () => {
  const d = montarDossie(
    negocio({ site: "https://www.pizzariateste.com.br" }),
    diagOk({ alcancavel: false, tempoCarregamentoMs: 40, erro: "Domínio não encontrado" }),
  );
  assert.equal(d.oportunidade.titulo, "Endereço do site não encontrado");
  assert.equal(d.oportunidade.id, "site_com_problema");
  assert.equal(d.criterios.urgencia, 3);
  assert.equal(d.presencaSite, "nao_abre");
  const fato = d.evidencias.find((e) => e.fonte === "medicao")?.fato ?? "";
  assert.match(fato, /pizzariateste\.com\.br/);
  assert.match(fato, /servidor não foi encontrado/);
  // "Vencido" é o motivo mais comum, não o único: não vira afirmação.
  assert.doesNotMatch(d.oportunidade.porque, /venc/i);
});

test("site que só não respondeu continua sendo fora do ar", () => {
  const d = montarDossie(
    negocio(),
    diagOk({ alcancavel: false, tempoCarregamentoMs: 12000, erro: "Tempo esgotado" }),
  );
  assert.equal(d.oportunidade.titulo, "Site fora do ar");
});

test("lentidão só vira argumento quando a leitura de agora confirma", () => {
  // Guardado 3,4 s, mas a leitura do dossiê levou 1,3 s: não é lento.
  const rapido = montarDossie(negocio(), diagOk({ tempoCarregamentoMs: 3400 }), {
    perfil: perfil({ tempoMs: 1300 }),
  });
  assert.notEqual(rapido.oportunidade.titulo, "Site lento para abrir");
  assert.ok(!rapido.evidencias.some((e) => /segundos para carregar/.test(e.fato)));

  // As duas leituras lentas: é lento, e o número dito é o menor.
  const lento = montarDossie(negocio(), diagOk({ tempoCarregamentoMs: 5200 }), {
    perfil: perfil({ tempoMs: 4100 }),
  });
  assert.equal(lento.oportunidade.titulo, "Site lento para abrir");
  assert.ok(lento.evidencias.some((e) => /4,1 segundos/.test(e.fato)));
});

test("tempo confirmado: o menor dos dois, e nada muda sem a segunda leitura", () => {
  const guardado = diagOk({ tempoCarregamentoMs: 3400 });
  assert.equal(comTempoConfirmado(guardado, perfil({ tempoMs: 1300 })).tempoCarregamentoMs, 1300);
  assert.equal(comTempoConfirmado(guardado, null).tempoCarregamentoMs, 3400);
  assert.equal(comTempoConfirmado(null, perfil({ tempoMs: 1300 })), null);
});

test("certificado inválido: aviso de segurança, não 'fora do ar'", () => {
  const diag = diagOk({ alcancavel: false, tempoCarregamentoMs: 300, erro: "Certificado de segurança inválido" });
  const d = montarDossie(negocio(), diag);
  assert.equal(d.oportunidade.titulo, "Aviso de segurança ao abrir o site");
  assert.equal(d.criterios.urgencia, 3);
  assert.equal(d.presencaSite, "nao_abre");
  assert.ok(!d.secundarias.includes("Site que aparece como não seguro"));
  assert.equal(detectarMotivo(negocio(), diag), "site_sem_https");
});

test("leitura barrada por proteção contra robô não vira afirmação nenhuma", () => {
  const diag = diagOk({ alcancavel: false, tempoCarregamentoMs: 400, erro: "Bloqueado para leitura automática" });
  const d = montarDossie(negocio(), diag);
  assert.notEqual(d.oportunidade.titulo, "Site fora do ar");
  assert.equal(d.presencaSite, "nao_lido");
  assert.ok(!d.evidencias.some((e) => e.fonte === "medicao"), "nada medido para afirmar");
  assert.ok(d.alertas.some((a) => /proteção contra robô/.test(a)));
  assert.equal(detectarMotivo(negocio(), diag), "sem_problema_claro");
  // Com a página lida por outro caminho, o dossiê segue pelo que foi lido.
  const lido = montarDossie(negocio(), diag, { perfil: perfil() });
  assert.equal(lido.presencaSite, "lido");
});

test("cada problema medido tem o seu texto", () => {
  const semHttps = montarDossie(negocio(), diagOk({ temHttps: false }), { perfil: perfil({ tempoMs: 900 }) });
  assert.equal(semHttps.oportunidade.titulo, "Site que aparece como não seguro");
  assert.doesNotMatch(semHttps.oportunidade.cta, /travando/);
  const semCelular = montarDossie(negocio(), diagOk({ temViewport: false }), { perfil: perfil({ tempoMs: 900 }) });
  assert.equal(semCelular.oportunidade.titulo, "Site que não se ajusta ao celular");
});
