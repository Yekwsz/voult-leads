// O limite do WhatsApp para quem não responde, e o retorno que pode ir por
// outro canal. Ver os comentários de `semRespostaNoWhatsapp` e
// `retornoPeloEmail` em src/lib/canais.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  diasDesdeContato,
  precisaRetorno,
  retornoPeloEmail,
  semRespostaNoWhatsapp,
} from "../.teste-build/canais.js";

const DIA = 86_400_000;
const agora = Date.parse("2026-09-24T12:00:00-03:00");
const haDias = (n) => new Date(agora - n * DIA).toISOString();

const lead = (canais) => ({
  negocio: { placeId: "x", nome: "Clínica Teste" },
  canais,
});
const whats = (estado) => ({ numero: "5551991234567", ...estado });
const mail = (estado) => ({ endereco: "contato@clinica.com.br", ...estado });

test("limite: conta a primeira mensagem e os retornos dos últimos 30 dias", () => {
  const leads = [
    lead({ whatsapp: whats({ status: "contato_iniciado", contatadoEm: haDias(5) }) }),
    lead({
      whatsapp: whats({
        status: "contato_iniciado",
        contatadoEm: haDias(10),
        retornos: 2,
        ultimoRetornoEm: haDias(4),
      }),
    }),
  ];
  assert.deepEqual(semRespostaNoWhatsapp(leads, agora), { conversas: 2, mensagens: 4 });
});

test("limite: quem respondeu, até com um não, sai da conta", () => {
  const leads = [
    lead({ whatsapp: whats({ status: "respondeu", contatadoEm: haDias(5) }) }),
    lead({ whatsapp: whats({ status: "perdeu", contatadoEm: haDias(5) }) }),
    lead({ whatsapp: whats({ status: "em_negociacao", contatadoEm: haDias(5) }) }),
    lead({ whatsapp: whats({ status: "numero_vazio", contatadoEm: haDias(5) }) }),
  ];
  assert.deepEqual(semRespostaNoWhatsapp(leads, agora), { conversas: 0, mensagens: 0 });
});

test("limite: mensagem de mais de 30 dias e outros canais não contam", () => {
  const leads = [
    lead({ whatsapp: whats({ status: "contato_iniciado", contatadoEm: haDias(31) }) }),
    lead({ email: mail({ status: "contato_iniciado", contatadoEm: haDias(2) }) }),
    lead({ whatsapp: whats({ status: "nao_contatado", contatadoEm: null }) }),
  ];
  assert.deepEqual(semRespostaNoWhatsapp(leads, agora), { conversas: 0, mensagens: 0 });
});

test("limite: primeira mensagem antiga com retorno recente conta só o retorno", () => {
  const leads = [
    lead({
      whatsapp: whats({
        status: "contato_iniciado",
        contatadoEm: haDias(40),
        retornos: 1,
        ultimoRetornoEm: haDias(20),
      }),
    }),
  ];
  assert.deepEqual(semRespostaNoWhatsapp(leads, agora), { conversas: 1, mensagens: 1 });
});

test("limite: data ilegível no banco não vira mensagem", () => {
  const leads = [
    lead({ whatsapp: whats({ status: "contato_iniciado", contatadoEm: "ontem" }) }),
  ];
  assert.deepEqual(semRespostaNoWhatsapp(leads, agora), { conversas: 0, mensagens: 0 });
});

test("retorno por e-mail: quem espera no WhatsApp e tem e-mail nunca usado", () => {
  const pronto = lead({
    whatsapp: whats({ status: "contato_iniciado", contatadoEm: haDias(5) }),
    email: mail({ status: "nao_contatado", contatadoEm: null }),
  });
  assert.equal(retornoPeloEmail(pronto, agora), true);
});

test("retorno por e-mail: não entra sem e-mail, com e-mail já usado, cedo demais ou sem retorno sobrando", () => {
  const semEmail = lead({ whatsapp: whats({ status: "contato_iniciado", contatadoEm: haDias(5) }) });
  const emailUsado = lead({
    whatsapp: whats({ status: "contato_iniciado", contatadoEm: haDias(9) }),
    email: mail({ status: "contato_iniciado", contatadoEm: haDias(5) }),
  });
  const cedo = lead({
    whatsapp: whats({ status: "contato_iniciado", contatadoEm: haDias(1) }),
    email: mail({ status: "nao_contatado", contatadoEm: null }),
  });
  const esgotado = lead({
    whatsapp: whats({
      status: "contato_iniciado",
      contatadoEm: haDias(12),
      retornos: 2,
      ultimoRetornoEm: haDias(6),
    }),
    email: mail({ status: "nao_contatado", contatadoEm: null }),
  });
  assert.equal(retornoPeloEmail(semEmail, agora), false);
  assert.equal(retornoPeloEmail(emailUsado, agora), false);
  assert.equal(retornoPeloEmail(cedo, agora), false);
  assert.equal(retornoPeloEmail(esgotado, agora), false);
});

test("fila entre canais: o e-mail de ontem adia o retorno do WhatsApp", () => {
  const trocouDeCanal = lead({
    whatsapp: whats({ status: "contato_iniciado", contatadoEm: haDias(10) }),
    email: mail({ status: "contato_iniciado", contatadoEm: haDias(1) }),
  });
  assert.equal(precisaRetorno(trocouDeCanal, agora), false);
  assert.equal(diasDesdeContato(trocouDeCanal, agora), 1);

  const tresDiasDepois = lead({
    whatsapp: whats({ status: "contato_iniciado", contatadoEm: haDias(12) }),
    email: mail({ status: "contato_iniciado", contatadoEm: haDias(3) }),
  });
  assert.equal(precisaRetorno(tresDiasDepois, agora), true);
});

test("fila entre canais: quem respondeu em qualquer canal sai da fila de todos", () => {
  const respondeuNoEmail = lead({
    whatsapp: whats({ status: "contato_iniciado", contatadoEm: haDias(10) }),
    email: mail({ status: "respondeu", contatadoEm: haDias(6) }),
  });
  assert.equal(precisaRetorno(respondeuNoEmail, agora), false);
  assert.equal(diasDesdeContato(respondeuNoEmail, agora), -1);
});
