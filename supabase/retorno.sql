-- Retorno e mensagem enviada (aplicado em 23/09/2026).
-- Tudo aditivo: colunas novas com padrão, nenhum dado existente muda.

-- O dossiê passa a saber para qual canal foi escrito, quando foi enviado
-- e com que texto final (ele pode editar antes de mandar).
alter table public.dossies add column if not exists canal text;
alter table public.dossies add column if not exists enviada_em timestamptz;
alter table public.dossies add column if not exists mensagem_enviada text;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'dossies' and policyname = 'dossies_dono_atualiza') then
    create policy "dossies_dono_atualiza" on public.dossies for update using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
  end if;
end $$;

-- Quantos retornos o canal já recebeu e quando foi o último: a fila de
-- retorno para depois do segundo, e conta os dias a partir do último toque.
alter table public.canais_lead add column if not exists retornos integer not null default 0;
alter table public.canais_lead add column if not exists ultimo_retorno_em timestamptz;
