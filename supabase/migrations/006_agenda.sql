-- App único — passo 3 (agenda)
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run" (depois do 004 e do 005).
-- Horários guardados como no relógio da pessoa (fuso do perfil): data AAAA-MM-DD e hora HH:MM.

-- Compromissos criados no app (aparecem também no calendário do iPhone pela assinatura)
create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  date        date not null,
  end_date    date,                 -- último dia, se durar mais de um
  start_time  text,                 -- HH:MM; vazio = dia todo
  end_time    text,
  location    text,
  notes       text,
  repeat      text not null default '' check (repeat in ('','dia','semana','mes','ano')),
  until       date,
  exceptions  text[] not null default '{}', -- dias em que a repetição foi cancelada
  remind_min  int,                  -- avisar N minutos antes (vazio = sem aviso)
  demand_id   uuid references public.demands(id) on delete set null,
  source      text not null default 'manual',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists events_user_date_idx on public.events (user_id, date);
drop trigger if exists events_touch on public.events;
create trigger events_touch before update on public.events for each row execute function public.touch_updated_at();
alter table public.events enable row level security;
drop policy if exists "events_own" on public.events;
create policy "events_own" on public.events for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Calendários de fora lidos pelo app (ex.: calendário do iCloud compartilhado como "Calendário público")
create table if not exists public.calendars (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  url        text not null,
  color      text not null default '#5B9CFF',
  active     boolean not null default true,
  last_ok    timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
alter table public.calendars enable row level security;
drop policy if exists "calendars_own" on public.calendars;
create policy "calendars_own" on public.calendars for all using (user_id = auth.uid()) with check (user_id = auth.uid());
