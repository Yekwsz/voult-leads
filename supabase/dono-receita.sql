-- Dono pelo CNPJ (09/11/2026). O telefone do Google cai em chatbot ou
-- secretária; o cadastro público do CNPJ traz o sócio-administrador e o
-- telefone que a empresa declarou. Ver src/lib/receita.ts e /api/dono.
--
-- Tudo aditivo: colunas novas e anuláveis em `leads_premium`, que a
-- política "leads_premium_dono_atualiza" já deixa o dono do lead gravar.
-- Nenhum dado existente muda até alguém clicar em "Achar dono".
-- Nenhum CPF é gravado.
alter table public.leads_premium
  add column if not exists cnpj text,
  add column if not exists dono_nome text,
  add column if not exists dono_qualificacao text,
  add column if not exists dono_telefone text,
  add column if not exists dono_email text,
  -- 'receita' quando o celular do cadastro virou o WhatsApp do lead.
  add column if not exists telefone_origem text,
  -- O número de atendimento que estava no lead antes da troca.
  add column if not exists telefone_atendimento text,
  add column if not exists dono_buscado_em timestamptz,
  -- "alta: MEI ou empresário individual, celular no cadastro" (src/lib/receita.ts)
  add column if not exists dono_chance text;
