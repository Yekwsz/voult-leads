-- Leads Premium (13/10/2026): abrir a conversa e enviar a mensagem viraram
-- registros diferentes. Antes, tocar em "Abrir conversa" já marcava o lead
-- como enviado e gravava a legenda por cima de `mensagem`, mesmo quando nada
-- tinha saído. Agora o clique só anota que a conversa foi aberta, e o status
-- muda quando ele confirma que enviou.
--
-- Tudo aditivo: colunas novas, anuláveis, nenhum dado existente muda.
alter table public.leads_premium
  add column if not exists aberto_em timestamptz,
  add column if not exists aberto_etapa text,
  add column if not exists mensagem_enviada text;

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.leads_premium'::regclass
      and conname = 'leads_premium_aberto_etapa_check'
  ) then
    alter table public.leads_premium
      add constraint leads_premium_aberto_etapa_check
      check (aberto_etapa is null or aberto_etapa in ('inicial', 'retomada1', 'retomada2'));
  end if;
end $$;

-- Os status que o app usa desde 09/10 ('visto' e 'encaminhou'), para quem
-- recriar a tabela a partir de leads-premium.sql. No banco de produção a
-- restrição já tem esses valores.
alter table public.leads_premium drop constraint if exists leads_premium_status_check;
alter table public.leads_premium
  add constraint leads_premium_status_check
  check (status in ('novo', 'enviado', 'visto', 'respondeu', 'encaminhou', 'reuniao', 'fechou', 'perdeu'));
