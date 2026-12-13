-- App único — passo 2 (financeiro)
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Valores em centavos (bigint). Datas no formato AAAA-MM-DD. Meses de referência no formato AAAA-MM.

-- Cartões de crédito
create table if not exists public.fin_cards (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  color        text not null default '#5B9CFF',
  limit_cents  bigint not null default 0,
  closing_day  int not null default 1 check (closing_day between 1 and 31),
  due_day      int not null default 10 check (due_day between 1 and 31),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Contas a pagar e a receber: fixas (todo mês) ou de uma vez (boleto, Pix agendado)
create table if not exists public.fin_bills (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 120),
  kind         text not null default 'saida' check (kind in ('saida','entrada')),
  amount_cents bigint not null default 0,
  category     text not null default 'outros',
  method       text not null default 'boleto' check (method in ('boleto','pix','debito','cartao','dinheiro')),
  card_id      uuid references public.fin_cards(id) on delete set null,
  recurrence   text not null default 'mensal' check (recurrence in ('mensal','unica')),
  due_day      int check (due_day between 1 and 31), -- para as mensais
  due_date     date,                                  -- para as de uma vez
  starts_on    text,                                  -- AAAA-MM: primeiro mês em que vale (mensais)
  ends_on      text,                                  -- AAAA-MM: último mês (opcional)
  auto         boolean not null default false,        -- débito automático / cai sozinho
  barcode      text,                                  -- linha digitável do boleto
  pix_code     text,                                  -- Pix copia e cola
  notes        text,
  active       boolean not null default true,
  source       text not null default 'manual',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Lançamentos: gastos, receitas e pagamentos de fatura
create table if not exists public.fin_transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date         date not null,
  kind         text not null default 'saida' check (kind in ('saida','entrada','fatura')),
  amount_cents bigint not null check (amount_cents >= 0),
  description  text,
  category     text not null default 'outros',
  method       text not null default 'pix' check (method in ('boleto','pix','debito','cartao','dinheiro')),
  card_id      uuid references public.fin_cards(id) on delete set null,
  bill_id      uuid references public.fin_bills(id) on delete set null,
  ref_month    text,           -- AAAA-MM: mês da conta paga ou da fatura paga
  paid         boolean not null default true,
  installment  int,            -- parcela n de installments
  installments int,
  group_id     uuid,           -- junta as parcelas de uma compra
  source       text not null default 'manual', -- manual, texto, voz, foto, importado
  raw_input    text,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists fin_tx_user_date_idx on public.fin_transactions (user_id, date);
create index if not exists fin_tx_bill_idx on public.fin_transactions (bill_id, ref_month);
create index if not exists fin_bills_user_idx on public.fin_bills (user_id, active);

-- Avisos de vencimento já enviados (para não repetir)
create table if not exists public.fin_alerts_sent (
  user_id    uuid not null references auth.users(id) on delete cascade,
  key        text not null, -- bill:<id>:<AAAA-MM>:<d3|d1|d0> ou card:<id>:<AAAA-MM>:<…>
  sent_at    timestamptz not null default now(),
  primary key (user_id, key)
);

-- Endereço secreto do calendário (assinatura no iPhone)
alter table public.profiles add column if not exists calendar_token text unique;
alter table public.profiles add column if not exists bills_alert_time text not null default '09:00';
alter table public.profiles add column if not exists last_bills_on date;

-- updated_at automático
drop trigger if exists fin_cards_touch on public.fin_cards;
create trigger fin_cards_touch before update on public.fin_cards for each row execute function public.touch_updated_at();
drop trigger if exists fin_bills_touch on public.fin_bills;
create trigger fin_bills_touch before update on public.fin_bills for each row execute function public.touch_updated_at();
drop trigger if exists fin_tx_touch on public.fin_transactions;
create trigger fin_tx_touch before update on public.fin_transactions for each row execute function public.touch_updated_at();

-- Segurança: cada usuário só enxerga e altera os próprios dados
alter table public.fin_cards enable row level security;
alter table public.fin_bills enable row level security;
alter table public.fin_transactions enable row level security;
alter table public.fin_alerts_sent enable row level security;

drop policy if exists "fin_cards_own" on public.fin_cards;
create policy "fin_cards_own" on public.fin_cards for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "fin_bills_own" on public.fin_bills;
create policy "fin_bills_own" on public.fin_bills for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "fin_tx_own" on public.fin_transactions;
create policy "fin_tx_own" on public.fin_transactions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "fin_alerts_own" on public.fin_alerts_sent;
create policy "fin_alerts_own" on public.fin_alerts_sent for select using (user_id = auth.uid());
