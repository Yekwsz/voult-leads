-- Dossiê comercial por lead (aplicado em 21/09/2026).
create table if not exists public.dossies (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  oportunidade text not null,
  prioridade text not null,
  dossie jsonb not null,
  mensagem text,
  revisao jsonb,
  criado_em timestamptz not null default now()
);
create index if not exists dossies_usuario_negocio_idx on public.dossies (usuario_id, negocio_id, criado_em desc);
alter table public.dossies enable row level security;
create policy "dossies_dono_le" on public.dossies for select using (usuario_id = auth.uid());
create policy "dossies_dono_insere" on public.dossies for insert with check (usuario_id = auth.uid());
create policy "dossies_dono_apaga" on public.dossies for delete using (usuario_id = auth.uid());
