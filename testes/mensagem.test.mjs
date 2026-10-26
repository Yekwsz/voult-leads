// A mensagem: nome da empresa, pontuação, revisão local. Casos tirados
// das 32 mensagens gravadas em produção até 23/09/2026.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  corrigirNomeDaEmpresa,
  limparMensagem,
  nomeCurto,
  ondeFicaARemetente,
  pontuar,
} from "../.teste-build/escrever-mensagem.js";
import { checagemLocal, comPortfolio } from "../.teste-build/abordagem.js";
import { montarDossie } from "../.teste-build/analista.js";

const REMETENTE = { nome: "Pietro", empresa: "VOULT" };

test("o nome VOULT escrito errado pela IA é reposto", () => {
  for (const errado of ["VOULL", "VOUT", "VOOUT", "VOOUL", "VOILT"]) {
    const texto = `Sou o Pietro, responsável pela ${errado}, uma empresa de tecnologia.`;
    assert.equal(
      corrigirNomeDaEmpresa(texto, "VOULT"),
      "Sou o Pietro, responsável pela VOULT, uma empresa de tecnologia.",
      errado,
    );
  }
});

test("palavras comuns e nomes de cidade não são tocados", () => {
  const texto = "Estava em Volta Redonda e vou voltar a falar com vocês. VOLTA é outra coisa.";
  assert.equal(corrigirNomeDaEmpresa(texto, "VOULT"), texto.replace("VOLTA é", "VOULT é"));
  assert.equal(corrigirNomeDaEmpresa("Volta Redonda", "VOULT"), "Volta Redonda");
});

test("cumprimento solto ganha exclamação e parágrafo sem ponto ganha ponto", () => {
  const bruto =
    "Boa tarde\n\nSou o Pietro, responsável pela VOULT, de Canoas, no Rio Grande do Sul\n\nEstava pesquisando clínicas em Curitiba.";
  assert.equal(
    pontuar(bruto),
    "Boa tarde!\n\nSou o Pietro, responsável pela VOULT, de Canoas, no Rio Grande do Sul.\n\nEstava pesquisando clínicas em Curitiba.",
  );
});

test("cumprimento colado na apresentação é separado", () => {
  const bruto = "Boa noite\nSou o Pietro, responsável pela VOULT.\n\nPosso mostrar?";
  assert.equal(pontuar(bruto), "Boa noite!\n\nSou o Pietro, responsável pela VOULT.\n\nPosso mostrar?");
});

test("parágrafos colados em linhas simples ganham linha em branco", () => {
  const bruto = "Boa noite.\nSou o Pietro, responsável pela VOULT.\nPosso te mostrar uma ideia?";
  assert.equal(pontuar(bruto), "Boa noite!\n\nSou o Pietro, responsável pela VOULT.\n\nPosso te mostrar uma ideia?");
});

test("nome do negócio sem ponto ou emoji na frente", () => {
  assert.equal(nomeCurto(".Venturini Advogados Associados"), "Venturini Advogados Associados");
  assert.equal(nomeCurto("👨‍⚕️ Dr Carlos Dalmaso | Telemedicina - Check up"), "Dr Carlos Dalmaso");
  assert.equal(nomeCurto("Banana Verde - Produtos Ecológicos"), "Banana Verde");
});

test("cumprimento já pontuado fica como está", () => {
  const bruto = "Boa tarde! Tudo certo?\n\nSou o Pietro.";
  assert.equal(pontuar(bruto), bruto);
});

test("mensagem que fala de preço é recusada", () => {
  const texto = "Boa tarde! Sou o Pietro, da VOULT. Faço um site para vocês por um valor muito bom, com desconto de lançamento, e entrego rápido para a clínica.";
  assert.equal(limparMensagem(texto), null);
});

test("'aqui da região' só para a região de Canoas", () => {
  const n = (cidade, uf) => ({ cidade, uf });
  assert.equal(ondeFicaARemetente(n("Porto Alegre", "RS"), REMETENTE), "aqui da região");
  assert.equal(ondeFicaARemetente(n("Caxias do Sul", "RS"), REMETENTE), "aqui do Rio Grande do Sul");
  assert.equal(ondeFicaARemetente(n("Curitiba", "PR"), REMETENTE), "de Canoas, no Rio Grande do Sul");
  assert.equal(ondeFicaARemetente(n("Curitiba", "PR"), { nome: "Ana", empresa: "Outra" }), null);
});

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

const dossie = montarDossie(negocio(), null, {});

test("revisão local reprova frases de consultoria repetidas", () => {
  const texto =
    "Boa tarde! Sou o Pietro, responsável pela VOULT. Um site pensado para apresentar melhor essa identidade pode reforçar a credibilidade e facilitar a decisão de quem chega.";
  const r = checagemLocal(dossie, texto, REMETENTE);
  assert.ok(r.falhas.some((f) => f.includes("consultoria")), JSON.stringify(r));
});

test("revisão local reprova jargão e citação longa", () => {
  const comSeo = "Boa tarde! Sou o Pietro, da VOULT. Posso fazer um site com SEO local básico para vocês.";
  assert.ok(checagemLocal(dossie, comSeo, REMETENTE).falhas.some((f) => f.includes("jargão")));

  const comCitacao =
    "Boa tarde! Sou o Pietro, da VOULT. No site de vocês vi a frase “Sua saúde, beleza e autoestima merecem cuidado de verdade”, muito bonita.";
  assert.ok(checagemLocal(dossie, comCitacao, REMETENTE).falhas.some((f) => f.includes("aspas")));
});

test("revisão local reprova o nome da empresa ausente ou errado", () => {
  const texto = "Boa tarde! Sou o Pietro, responsável pela VOULL. Posso mostrar uma ideia de site?";
  assert.ok(checagemLocal(dossie, texto, REMETENTE).falhas.some((f) => f.includes("VOULT")));
});

test("mensagem limpa e específica passa sem falhas", () => {
  const texto =
    "Quantos pacientes pesquisam dentista em Porto Alegre pelo celular e chamam quem mostra o que faz antes da Clínica Teste?\n\nA pessoa compara duas ou três opções em poucos minutos. Vocês fazem implantes e clareamento, mas isso não aparece para quem está decidindo.\n\nSou o Pietro, responsável pela VOULT, e a gente trabalha justamente com isso: um site que mostra os tratamentos e leva para o WhatsApp com um toque.\n\nPosso te mostrar em 2 minutos como ficaria?";
  const r = checagemLocal(dossie, texto, REMETENTE);
  assert.deepEqual(r.falhas, []);
});

test("revisão local reprova saudação no começo e fora da fórmula", () => {
  const texto =
    "Boa tarde! Tudo certo?\n\nSou o Pietro, responsável pela VOULT, uma empresa de tecnologia aqui da região.\n\nEstava pesquisando dentistas em Porto Alegre e encontrei a Clínica Teste.\n\nSe fizer sentido, posso te mostrar uma ideia de como eu imagino o site de vocês, sem compromisso.";
  const falhas = checagemLocal(dossie, texto, REMETENTE).falhas.join("|");
  assert.match(falhas, /saudação/);
  assert.match(falhas, /trabalha justamente com isso/);
});

test("premium: oferecer site reprova, e atendimento e CRM deixam de ser 'outro serviço'", () => {
  const premium =
    "Quantos pacientes pedem orçamento no WhatsApp da Clínica Teste e somem por demora na resposta?\n\nA mensagem chega no fim do expediente e a resposta sai só no outro dia. Nessa hora a pessoa já falou com outro.\n\nSou o Pietro, responsável pela VOULT, e a gente trabalha justamente com isso: um chatbot de atendimento no WhatsApp e um CRM de retorno, com agenda online.\n\nPosso te mandar um vídeo de exemplo de 2 minutos?";
  assert.deepEqual(checagemLocal(dossie, premium, REMETENTE, "premium").falhas, []);
  // a mesma mensagem na camada padrão continua sendo "outro serviço"
  assert.ok(checagemLocal(dossie, premium, REMETENTE, "padrao").falhas.some((f) => f.includes("outro serviço")));

  const comSite = premium.replace("com agenda online", "e um site novo");
  assert.ok(checagemLocal(dossie, comSite, REMETENTE, "premium").falhas.some((f) => f.includes("site")));
});

test("linha do portfólio: WhatsApp e e-mail da VOULT, nunca Instagram nem outra empresa", () => {
  const t = "Boa tarde!\n\nSou o Pietro, responsável pela VOULT.\n\nPosso te mostrar?";
  assert.match(comPortfolio(t, "whatsapp", "VOULT"), /\n\nCaso queira ver outros trabalhos, meu portfólio está em www\.voult\.net\.br$/);
  assert.match(comPortfolio(t, "email", "voult"), /www\.voult\.net\.br$/);
  assert.equal(comPortfolio(t, "instagram", "VOULT"), t);
  assert.equal(comPortfolio(t, "whatsapp", "Outra Agência"), t);
  const jaTem = `${t}\n\nwww.voult.net.br`;
  assert.equal(comPortfolio(jaTem, "whatsapp", "VOULT"), jaTem);
});

test("revisão local reprova 'autoridade' e o site fora do ar tratado como hipótese", () => {
  // A mensagem real da Iniciativa Bitcoin, 24/09/2026.
  const real =
    "Boa tarde!\n\nSou o Pietro, responsável pela VOULT, uma empresa de tecnologia de Canoas, no Rio Grande do Sul.\n\nEstava pesquisando consultorias de criptomoedas em Londrina e encontrei a Clínica Teste; ao tentar acessar o site de vocês, ele não abriu.\n\nSe o site ficar fora do ar, quem tenta conhecer o trabalho desiste antes de chegar até a consultoria, o que pode impedir clientes de confiar na autoridade que vocês oferecem.\n\nSe quiser, posso verificar o que aconteceu e te dizer, sem compromisso.";
  const foraDoAr = montarDossie(negocio(), { placeId: "x", alcancavel: false, tempoCarregamentoMs: 8000, temViewport: null, temWhatsapp: null, temTitle: null, temMetaDescription: null, temHttps: null, erro: "Tempo esgotado", rodadoEm: "" }, {});
  const falhas = checagemLocal(foraDoAr, real, REMETENTE).falhas;
  assert.ok(falhas.some((f) => f.includes("autoridade")));
  assert.ok(falhas.some((f) => f.includes("hipótese")));
  // O conserto sugerido passa nas duas regras.
  const consertado = real.replace(
    "Se o site ficar fora do ar, quem tenta conhecer o trabalho desiste antes de chegar até a consultoria, o que pode impedir clientes de confiar na autoridade que vocês oferecem.",
    "Hoje, quem clica no link para conhecer a consultoria encontra uma página que não abre.",
  );
  const depois = checagemLocal(foraDoAr, consertado, REMETENTE).falhas;
  assert.ok(!depois.some((f) => f.includes("autoridade") || f.includes("hipótese")));
});
