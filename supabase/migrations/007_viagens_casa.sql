-- App único — passo 4 (viagens, compras da casa e hábitos)
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run" (depois do 004, 005 e 006).

-- Viagens (o essencial do Rumo, para uma pessoa só)
create table if not exists public.trips (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 120),
  destination  text,
  start_date   date not null,
  end_date     date not null,
  currency     text not null default 'BRL', -- moeda local dos gastos (EUR, USD…)
  budget_cents bigint,                      -- orçamento total em reais
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
drop trigger if exists trips_touch on public.trips;
create trigger trips_touch before update on public.trips for each row execute function public.touch_updated_at();
alter table public.trips enable row level security;
drop policy if exists "trips_own" on public.trips;
create policy "trips_own" on public.trips for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Itens da viagem: roteiro do dia, reservas, mala e gastos
create table if not exists public.trip_items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  trip_id       uuid not null references public.trips(id) on delete cascade,
  kind          text not null check (kind in ('roteiro','reserva','mala','gasto')),
  title         text not null check (char_length(title) between 1 and 200),
  date          date,
  time          text,            -- HH:MM
  end_date      date,
  end_time      text,
  category      text,            -- reserva: voo, hospedagem…; gasto: comida, transporte…
  code          text,            -- código da reserva
  location      text,
  amount_cents  bigint,          -- na moeda do item
  currency      text,
  rate          numeric,         -- reais por 1 unidade da moeda (vazio = 1)
  paid          boolean not null default false,
  pay_due       date,            -- prazo para pagar a reserva
  cancel_until  date,            -- cancelamento grátis até
  done          boolean not null default false,
  position      int not null default 0,
  tx_id         uuid,            -- lançamento no financeiro, se foi lançado
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists trip_items_trip_idx on public.trip_items (trip_id);
drop trigger if exists trip_items_touch on public.trip_items;
create trigger trip_items_touch before update on public.trip_items for each row execute function public.touch_updated_at();
alter table public.trip_items enable row level security;
drop policy if exists "trip_items_own" on public.trip_items;
create policy "trip_items_own" on public.trip_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Lista de compras (mercado e coisas para a casa)
create table if not exists public.shopping (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  qty        text,
  list       text not null default 'mercado' check (list in ('mercado','casa')),
  done       boolean not null default false,
  done_at    timestamptz,
  created_at timestamptz not null default now()
);
alter table public.shopping enable row level security;
drop policy if exists "shopping_own" on public.shopping;
create policy "shopping_own" on public.shopping for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Hábitos e o registro de cada dia
create table if not exists public.habits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 120),
  icon       text,
  days       smallint[] not null default '{0,1,2,3,4,5,6}', -- dias da semana (0 = domingo)
  active     boolean not null default true,
  position   int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.habits enable row level security;
drop policy if exists "habits_own" on public.habits;
create policy "habits_own" on public.habits for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.habit_logs (
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  date     date not null,
  primary key (habit_id, date)
);
alter table public.habit_logs enable row level security;
drop policy if exists "habit_logs_own" on public.habit_logs;
create policy "habit_logs_own" on public.habit_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
