// Dono pelo CNPJ: o mapeamento da resposta da BrasilAPI/minhareceita, a
// escolha do CNPJ certo entre candidatos e o que vai para o lead.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validarCnpj,
  extrairCnpjs,
  mapearRespostaCnpj,
  donoDoCnpj,
  escolherCnpj,
  pontuarCandidato,
  decidirTelefone,
  cidadeDoEndereco,
  mudancaDoDono,
  acharDono,
} from "../.teste-build/receita.js";

// Formato real da BrasilAPI (campos que importam), com dados sintéticos.
const resposta = (extra = {}) => ({
  cnpj: "11222333000181",
  razao_social: "SORRISO FELIZ ODONTOLOGIA LTDA",
  nome_fantasia: "SORRISO FELIZ",
  descricao_situacao_cadastral: "ATIVA",
  municipio: "SANTA MARIA",
  uf: "RS",
  cep: "97050600",
  logradouro: "PINHEIRO MACHADO",
  numero: "2380",
  ddd_telefone_1: "5532221111",
  ddd_telefone_2: "55999931947",
  email: "Contato@SorrisoFeliz.com.br",
  natureza_juridica: "Sociedade Empresária Limitada",
  opcao_pelo_mei: false,
  qsa: [
    { nome_socio: "MARIA DA SILVA", qualificacao_socio: "Sócio", cnpj_cpf_do_socio: "***123456**" },
    { nome_socio: "JOAO DOS SANTOS", qualificacao_socio: "Sócio-Administrador", cnpj_cpf_do_socio: "***654321**" },
  ],
  ...extra,
});

const negocio = {
  nome: "Sorriso Feliz Odontologia",
  endereco: "R. Pinheiro Machado, 2380 - Sl 601 - Centro, Santa Maria - RS, 97050-600, Brasil",
  cidade: "Santa Maria",
  uf: "RS",
  telefone: "+55 55 3222-1111",
};

test("CNPJ: dígito verificador e extração de texto", () => {
  assert.equal(validarCnpj("11.222.333/0001-81"), true);
  assert.equal(validarCnpj("11.222.333/0001-82"), false);
  assert.equal(validarCnpj("11111111111111"), false);
  const html = "Rodapé CNPJ 11.222.333/0001-81 · pedido 12345678901234 · de novo 11222333000181";
  assert.deepEqual(extrairCnpjs(html), ["11222333000181"]);
});

test("mapeia a resposta: telefones normalizados, sócios legíveis, sem CPF", () => {
  const d = mapearRespostaCnpj(resposta());
  assert.equal(d.situacao, "ATIVA");
  assert.deepEqual(d.telefones, ["555532221111", "5555999931947"]);
  assert.equal(d.email, "contato@sorrisofeliz.com.br");
  assert.deepEqual(d.socios[1], { nome: "Joao dos Santos", qualificacao: "Sócio-Administrador" });
  assert.ok(!JSON.stringify(d).includes("***"), "nada de CPF mascarado no resultado");
  assert.equal(mapearRespostaCnpj({ cnpj: "123" }), null);
  assert.equal(mapearRespostaCnpj(null), null);
});

test("dono: administrador antes de sócio; MEI pela razão social sem o CPF", () => {
  assert.equal(donoDoCnpj(mapearRespostaCnpj(resposta())).nome, "Joao dos Santos");
  const mei = mapearRespostaCnpj(
    resposta({ qsa: [], opcao_pelo_mei: true, razao_social: "ANA PAULA SOUZA 01234567890" }),
  );
  assert.deepEqual(donoDoCnpj(mei), { nome: "Ana Paula Souza", qualificacao: "Titular" });
  assert.equal(donoDoCnpj(mapearRespostaCnpj(resposta({ qsa: [] }))), null);
});

test("escolha do CNPJ: cidade, situação e nome decidem", () => {
  const certo = mapearRespostaCnpj(resposta());
  const outraCidade = mapearRespostaCnpj(resposta({ cnpj: "11444777000161", municipio: "PORTO ALEGRE" }));
  const baixada = mapearRespostaCnpj(resposta({ cnpj: "11444777000161", descricao_situacao_cadastral: "BAIXADA" }));
  const homonimo = mapearRespostaCnpj(
    resposta({ cnpj: "11444777000161", nome_fantasia: "PADARIA CENTRAL", razao_social: "PADARIA CENTRAL LTDA", logradouro: "OUTRA RUA", cep: "97000000" }),
  );

  assert.equal(pontuarCandidato(negocio, outraCidade), 0);
  assert.equal(pontuarCandidato(negocio, baixada), 0);
  assert.equal(pontuarCandidato(negocio, homonimo), 0);

  const escolha = escolherCnpj(negocio, [
    { dados: homonimo, fonte: "busca" },
    { dados: certo, fonte: "busca" },
  ]);
  assert.equal(escolha.dados.cnpj, "11222333000181");
  assert.equal(escolherCnpj(negocio, [{ dados: homonimo, fonte: "busca" }]), null);
});

test("CNPJ do rodapé do site sem nada em comum é a agência, e não conta", () => {
  const agencia = mapearRespostaCnpj(
    resposta({ nome_fantasia: "PIXEL WEB", razao_social: "PIXEL WEB LTDA", logradouro: "OUTRA RUA", cep: "97000000" }),
  );
  assert.equal(escolherCnpj(negocio, [{ dados: agencia, fonte: "site" }]), null);
});

test("telefone: celular do cadastro vira principal só se for outro número", () => {
  assert.deepEqual(decidirTelefone("+55 55 3222-1111", ["555532221111", "5555999931947"]), {
    donoTelefone: "5555999931947",
    virarPrincipal: true,
  });
  assert.equal(decidirTelefone("5555999931947", ["5555999931947"]).virarPrincipal, false);
  assert.deepEqual(decidirTelefone(null, ["555532221111"]), {
    donoTelefone: "555532221111",
    virarPrincipal: false,
  });
});

test("cidade e UF do endereço do Google", () => {
  assert.deepEqual(cidadeDoEndereco(negocio.endereco), { cidade: "Santa Maria", uf: "RS" });
  assert.deepEqual(
    cidadeDoEndereco("R. Dr. Montaury, 419 - Centro, Flores da Cunha - RS, 95270-000, Brasil"),
    { cidade: "Flores da Cunha", uf: "RS" },
  );
  assert.equal(cidadeDoEndereco("Rua sem cidade"), null);
  assert.equal(cidadeDoEndereco(null), null);
});

test("mudança no lead: troca o WhatsApp só de quem não foi contatado", () => {
  const r = {
    achou: true, cnpj: "11222333000181", razaoSocial: "X", situacao: "ATIVA",
    dono: { nome: "Joao dos Santos", qualificacao: "Sócio-Administrador" },
    telefones: ["5555999931947"], email: null, donoTelefone: "5555999931947",
    virarPrincipal: true, pontos: 1, fonte: "busca",
    chance: { pontos: 80, nivel: "alta", motivos: ["um sócio só", "celular no cadastro"] },
  };
  const novo = { telefone: "+55 55 3222-1111", whatsapp: "555532221111", status: "novo", aberto_em: null };
  const m = mudancaDoDono(novo, r, "2026-11-09T12:00:00.000Z");
  assert.equal(m.whatsapp, "5555999931947");
  assert.equal(m.telefone, "+55 55 99993-1947");
  assert.equal(m.telefone_origem, "receita");
  assert.equal(m.telefone_atendimento, "+55 55 3222-1111");
  assert.equal(m.dono_nome, "Joao dos Santos");

  const enviado = mudancaDoDono({ ...novo, status: "enviado" }, r, "x");
  assert.equal(enviado.whatsapp, undefined);
  assert.equal(enviado.dono_telefone, "5555999931947");
  assert.equal(mudancaDoDono({ ...novo, aberto_em: "x" }, r, "x").whatsapp, undefined);

  const nada = mudancaDoDono(novo, { achou: false, motivo: "sem_cnpj" }, "agora");
  assert.equal(nada.dono_buscado_em, "agora");
  assert.equal(nada.dono_nome, null);
});

test("acharDono: Serper fora, Brave responde, BrasilAPI fora, minhareceita responde", async () => {
  const pedidos = [];
  const buscar = async (url) => {
    pedidos.push(String(url));
    if (url.includes("serper")) return new Response("", { status: 500 });
    if (url.includes("search.brave.com")) return Response.json({ web: { results: [{ description: "CNPJ <strong>11.222.333</strong>/0001-81" }] } });
    if (url.includes("brasilapi")) return new Response("", { status: 503 });
    if (url.includes("minhareceita")) return Response.json(resposta());
    return new Response("", { status: 404 });
  };
  const r = await acharDono(negocio, { chaves: { serper: "s", brave: "b" }, buscar });
  assert.equal(r.achou, true);
  assert.equal(r.fonte, "busca");
  assert.equal(r.dono.nome, "Joao dos Santos");
  assert.equal(r.donoTelefone, "5555999931947");
  assert.ok(pedidos.some((p) => p.includes("minhareceita")));
  assert.ok(pedidos.some((p) => p.includes("serper")));
});

test("acharDono: sem chave não busca na web; CNPJ colado vale com cidade igual", async () => {
  const pedidos = [];
  const outroNome = resposta({ cnpj: "11444777000161", nome_fantasia: "NOME DIFERENTE", razao_social: "OUTRA RAZAO LTDA", logradouro: "OUTRA RUA", cep: "97000000" });
  const buscar = async (url) => {
    pedidos.push(String(url));
    if (url.includes("11444777000161")) return Response.json(outroNome);
    return new Response("", { status: 404 });
  };
  assert.deepEqual(await acharDono(negocio, { buscar }), { achou: false, motivo: "sem_cnpj" });
  assert.equal(pedidos.length, 0);
  const r = await acharDono(negocio, { cnpjInformado: "11.444.777/0001-61", buscar });
  assert.equal(r.achou, true);
  assert.equal(r.fonte, "informado");
});

test("nome do Google sem a cauda de palavras-chave", async () => {
  const { nomeEssencial } = await import("../.teste-build/receita.js");
  assert.equal(nomeEssencial("Sofia Horn | Dentista Lajeado | Canal"), "Sofia Horn");
  assert.equal(nomeEssencial("Dr. Leandro Dumke - MD Odontologia"), "Dr. Leandro Dumke");
  assert.equal(nomeEssencial("Max Odonto"), "Max Odonto");
});

test("falsos positivos medidos em 09/11: outro ramo, CEP da cidade, sócio do nome", () => {
  const dentista = { nome: "Sofia Horn | Dentista Lajeado", endereco: "Av. Benjamin Constant, 852 - Centro, Lajeado - RS, 95900-104, Brasil", cidade: "Lajeado", uf: "RS", telefone: null, ramo: "Odontologia" };
  const advocacia = mapearRespostaCnpj(resposta({ municipio: "LAJEADO", nome_fantasia: "", razao_social: "HOPPE & HORN ADVOCACIA EMPRESARIAL", logradouro: "BENJAMIN CONSTANT", numero: "852", cep: "95900104", cnae_fiscal_descricao: "Serviços advocatícios" }));
  assert.equal(pontuarCandidato(dentista, advocacia), 0);
  const clinica = mapearRespostaCnpj(resposta({ municipio: "LAJEADO", nome_fantasia: "", razao_social: "HORN ODONTOLOGIA LTDA", logradouro: "BENJAMIN CONSTANT", numero: "852", cep: "95900104", cnae_fiscal_descricao: "Atividade odontológica" }));
  assert.ok(pontuarCandidato(dentista, clinica) > 0);

  const flores = { nome: "Carolina Gavazzoni | Ortodontia", endereco: "R. Dr. Montaury, 419 - Centro, Flores da Cunha - RS, 95270-000, Brasil", cidade: "Flores da Cunha", uf: "RS", telefone: null };
  const matadouro = mapearRespostaCnpj(resposta({ municipio: "FLORES DA CUNHA", nome_fantasia: "", razao_social: "MATADOURO GAVAZZONI LTDA", logradouro: "OUTRA", numero: "1", cep: "95270000", cnae_fiscal_descricao: "Abate de suínos" }));
  assert.equal(escolherCnpj(flores, [{ dados: matadouro, fonte: "busca" }]), null);

  const dois = mapearRespostaCnpj(resposta({ qsa: [
    { nome_socio: "RODRIGO FONTANA", qualificacao_socio: "Sócio-Administrador" },
    { nome_socio: "IGUIANE FONTANA", qualificacao_socio: "Sócio" },
  ] }));
  assert.equal(donoDoCnpj(dois, "DRA. IGUIANE FONTANA").nome, "Iguiane Fontana");
  assert.equal(donoDoCnpj(dois).nome, "Rodrigo Fontana");
});

test("chance de falar com o dono: MEI com celular é alta; empresa grande é baixa e não troca o número", async () => {
  const { chanceDeFalarComDono, acharDono } = await import("../.teste-build/receita.js");
  const mei = mapearRespostaCnpj(resposta({ qsa: [], opcao_pelo_mei: true, razao_social: "JOAO DOS SANTOS 01234567890", porte: "MICRO EMPRESA" }));
  const alta = chanceDeFalarComDono(mei, "5555999931947", "Joao Santos Estética");
  assert.equal(alta.nivel, "alta");
  assert.ok(alta.motivos.includes("celular no cadastro") && alta.motivos.includes("MEI ou empresário individual"));
  const grande = mapearRespostaCnpj(resposta({ porte: "DEMAIS" }));
  assert.equal(chanceDeFalarComDono(grande, "555532221111").nivel, "baixa");
  const buscar = async (url) => {
    if (url.includes("serper")) return Response.json({ organic: [{ snippet: "CNPJ 22.333.444/0001-81" }] });
    if (url.includes("brasilapi")) return Response.json(resposta({ cnpj: "22333444000181", porte: "DEMAIS" }));
    return new Response("", { status: 404 });
  };
  const r = await acharDono(negocio, { chaves: { serper: "s" }, buscar });
  assert.equal(r.achou, true);
  assert.equal(r.virarPrincipal, false, "empresa grande não troca o WhatsApp");
  const m = mudancaDoDono({ telefone: "+55 55 3222-1111", whatsapp: null, status: "novo", aberto_em: null }, r, "x");
  assert.equal(m.whatsapp, undefined);
  assert.ok(m.dono_chance.startsWith("baixa"), m.dono_chance);
});

test("CNPJá: mapeia sócios, porte, telefone e rua com o tipo escrito por extenso", async () => {
  const { mapearRespostaCnpja, semelhancaEndereco } = await import("../.teste-build/receita.js");
  const d = mapearRespostaCnpja({
    taxId: "11222333000181", alias: "Sorriso Feliz",
    company: { name: "SORRISO FELIZ LTDA", size: { acronym: "ME" }, nature: { text: "Sociedade Empresária Limitada" },
      members: [{ person: { name: "Joao dos Santos" }, role: { text: "Sócio-Administrador" } }] },
    status: { text: "Ativa" }, address: { city: "Santa Maria", state: "RS", street: "Rua Pinheiro Machado", number: "2380", zip: "97050600" },
    phones: [{ area: "55", number: "999931947" }], emails: [{ address: "Contato@Sorriso.com.br" }], mainActivity: { text: "Atividade odontológica" },
  });
  assert.equal(d.situacao, "ATIVA");
  assert.equal(d.porte, "MICRO EMPRESA");
  assert.deepEqual(d.telefones, ["5555999931947"]);
  assert.equal(d.socios[0].nome, "Joao dos Santos");
  assert.equal(d.email, "contato@sorriso.com.br");
  assert.equal(semelhancaEndereco("R. Pinheiro Machado, 2380 - Centro, Santa Maria - RS", { ...d, cep: "" }), 1);
  assert.equal(mapearRespostaCnpja({ taxId: "123" }), null);
});
