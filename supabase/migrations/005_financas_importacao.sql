-- App único — passo 2, parte 2: importação do RitMo e orçamento por categoria
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run" (depois do 004).

-- Marca de onde veio cada registro importado (ex.: "ritmo:<id>"). Importar de novo atualiza, não duplica.
alter table public.fin_cards add column if not exists import_ref text;
alter table public.fin_bills add column if not exists import_ref text;
alter table public.fin_transactions add column if not exists import_ref text;
create unique index if not exists fin_cards_import_idx on public.fin_cards (user_id, import_ref);
create unique index if not exists fin_bills_import_idx on public.fin_bills (user_id, import_ref);
create unique index if not exists fin_tx_import_idx on public.fin_transactions (user_id, import_ref);

-- Categorias: as padrão do app mais as suas (nome, ícone) e o limite do mês de cada uma
create table if not exists public.fin_categories (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key          text not null check (char_length(key) between 1 and 40),
  name         text not null check (char_length(name) between 1 and 60),
  icon         text not null default '📦',
  kind         text not null default 'saida' check (kind in ('saida','entrada')),
  grp          text not null default 'livre',
  budget_cents bigint not null default 0,
  hidden       boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.fin_categories enable row level security;
drop policy if exists "fin_categories_own" on public.fin_categories;
create policy "fin_categories_own" on public.fin_categories for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Tarefas também podem vir de uma foto (bilhete, print)
alter table public.tasks drop constraint if exists tasks_source_check;
alter table public.tasks add constraint tasks_source_check check (source in ('texto','voz','whatsapp','foto'));
