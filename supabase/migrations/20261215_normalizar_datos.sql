-- AquaPro · normalización de datos (v3)
-- Divide el JSON de app_data en tablas por entidad. app_data se conserva solo como respaldo de migración.

-- 1. Tablas por entidad -------------------------------------------------------
create table if not exists public.products (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  name text, type text, size text,
  price numeric default 0, cost numeric default 0, stock numeric default 0, min numeric default 0, unit text,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

create table if not exists public.customers (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  name text, phone text, address text, balance numeric default 0, email text, document text,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

create table if not exists public.sales (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  date text, customer text, product text,
  qty numeric default 0, total numeric default 0,
  currency text, method text, source text,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

create table if not exists public.refills (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  date text, customer text, size text,
  qty numeric default 0, price numeric default 0, total numeric default 0,
  currency text, method text, container text, source text,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

create table if not exists public.movements (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  date text, product text, kind text, qty numeric default 0, note text,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

create table if not exists public.expenses (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  date text, note text, category text, amount numeric default 0, currency text, method text,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

create table if not exists public.production (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  date text, product text, qty numeric default 0, lot text,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

create table if not exists public.payments (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  date text, customer text,
  amount numeric default 0, original numeric default 0, original_currency text, method text,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

create table if not exists public.audit_log (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  date text, user_email text, action text, detail text,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

create table if not exists public.paused_sales (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  date text, cart jsonb, discount numeric default 0,
  extra jsonb default '{}'::jsonb,
  primary key (business_id, id)
);

-- 2. Estado único por local ---------------------------------------------------
create table if not exists public.settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  brand text default 'AquaPro',
  rate numeric default 40,
  default_currency text default 'USD',
  tax numeric default 0
);

create table if not exists public.cash_state (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  open boolean not null default false,
  opening numeric default 0,
  balance numeric default 0,
  opened_at text
);

create table if not exists public.cash_history (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id text not null,
  date text, opening numeric, expected numeric, closing numeric, difference numeric,
  primary key (business_id, id)
);

-- 3. Índices -----------------------------------------------------------------
create index if not exists sales_business_date_idx on public.sales (business_id, date);
create index if not exists refills_business_date_idx on public.refills (business_id, date);
create index if not exists audit_business_date_idx on public.audit_log (business_id, date desc);

-- 4. RLS y permisos ----------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['products','customers','sales','refills','movements','expenses','production','payments','audit_log','paused_sales','settings','cash_state','cash_history'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists staff_access on public.%I', t);
    execute format('create policy staff_access on public.%I for all to authenticated using (public.is_super_admin() or business_id = public.staff_business_id()) with check (public.is_super_admin() or business_id = public.staff_business_id())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- 5. Realtime ----------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['products','customers','sales','refills','movements','expenses','production','payments','audit_log','paused_sales','settings','cash_state','cash_history'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object or undefined_object then null;
    end;
  end loop;
end $$;
