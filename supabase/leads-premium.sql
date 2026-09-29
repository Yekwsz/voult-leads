-- Leads Premium (pedido do Pietro em 29/09/2026): negócios escolhidos a dedo,
-- cada um com a mensagem própria e o vídeo da prévia do site.
-- Tudo aditivo: tabela nova, nenhum dado existente muda.
create table if not exists public.leads_premium (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  nome text not null,
  nicho text,
  nota numeric(2,1),
  avaliacoes integer,
  telefone text,
  whatsapp text,
  endereco text,
  link_atual text,
  elogios jsonb not null default '[]'::jsonb,
  observacao text,
  mensagem text,
  video_url text,
  status text not null default 'novo' check (status in ('novo', 'enviado', 'respondeu', 'reuniao', 'fechou', 'perdeu')),
  enviado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (usuario_id, slug)
);

alter table public.leads_premium enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'leads_premium' and policyname = 'leads_premium_dono_le') then
    create policy "leads_premium_dono_le" on public.leads_premium for select using (usuario_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'leads_premium' and policyname = 'leads_premium_dono_atualiza') then
    create policy "leads_premium_dono_atualiza" on public.leads_premium for update using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'leads_premium' and policyname = 'leads_premium_dono_insere') then
    create policy "leads_premium_dono_insere" on public.leads_premium for insert with check (usuario_id = auth.uid());
  end if;
end $$;
