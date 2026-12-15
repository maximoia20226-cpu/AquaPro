-- AquaPro · esquema de Supabase
-- Ejecuta este archivo completo en Supabase Dashboard > SQL Editor.
-- Después crea el primer usuario administrador en Authentication y su ficha en staff.

create extension if not exists pgcrypto;

-- 1. Personal autorizado -------------------------------------------------------
create table if not exists public.staff (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text,
  role text not null default 'operator' check (role in ('admin','operator','cashier')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Base principal de la aplicación ------------------------------------------
create table if not exists public.app_data (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- 3. Solicitudes del autoservicio QR ------------------------------------------
create table if not exists public.qr_orders (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('sale','refill')),
  customer jsonb not null,
  items jsonb not null,
  delivery text not null check (delivery in ('pickup','delivery')),
  payment_method text not null check (payment_method in ('Efectivo','Transferencia','Pago móvil','Tarjeta')),
  currency text not null check (currency in ('USD','VES')),
  container text,
  transfer_reference text,
  notes text not null default '',
  status text not null default 'pending' check (status in ('pending','registered','cancelled')),
  source text not null default 'public-qr',
  created_at timestamptz not null default now(),
  registered_at timestamptz,
  registered_by uuid,
  registered_total numeric,
  registered_currency text
);

create index if not exists qr_orders_created_at_idx on public.qr_orders (created_at desc);

-- 4. Funciones de autorización ------------------------------------------------
create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.staff s where s.id = auth.uid() and s.active);
$$;

create or replace function public.staff_role()
returns text
language sql stable security definer set search_path = public
as $$
  select s.role from public.staff s where s.id = auth.uid() and s.active;
$$;

-- 5. Seguridad por filas (RLS) ------------------------------------------------
alter table public.staff enable row level security;
alter table public.app_data enable row level security;
alter table public.qr_orders enable row level security;

-- staff: cada usuario ve su ficha; solo el admin gestiona el resto.
drop policy if exists staff_self_read on public.staff;
create policy staff_self_read on public.staff for select to authenticated using (id = auth.uid());

drop policy if exists staff_admin_read on public.staff;
create policy staff_admin_read on public.staff for select to authenticated using (public.staff_role() = 'admin');

drop policy if exists staff_admin_insert on public.staff;
create policy staff_admin_insert on public.staff for insert to authenticated with check (public.staff_role() = 'admin');

drop policy if exists staff_admin_update on public.staff;
create policy staff_admin_update on public.staff for update to authenticated using (public.staff_role() = 'admin') with check (public.staff_role() = 'admin');

drop policy if exists staff_admin_delete on public.staff;
create policy staff_admin_delete on public.staff for delete to authenticated using (public.staff_role() = 'admin');

-- app_data: solo personal activo.
drop policy if exists app_data_staff on public.app_data;
create policy app_data_staff on public.app_data for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- qr_orders: el público puede crear solicitudes válidas; el personal las gestiona.
drop policy if exists qr_orders_public_insert on public.qr_orders;
create policy qr_orders_public_insert on public.qr_orders for insert to anon, authenticated
with check (
  type in ('sale','refill')
  and status = 'pending'
  and source = 'public-qr'
  and jsonb_typeof(customer) = 'object'
  and length(coalesce(customer->>'name','')) between 2 and 100
  and length(coalesce(customer->>'phone','')) between 7 and 25
  and jsonb_typeof(items) = 'array'
  and jsonb_array_length(items) between 1 and 4
  and delivery in ('pickup','delivery')
  and payment_method in ('Efectivo','Transferencia','Pago móvil','Tarjeta')
  and currency in ('USD','VES')
  and length(coalesce(notes,'')) <= 300
  and registered_at is null
  and registered_by is null
);

drop policy if exists qr_orders_staff_read on public.qr_orders;
create policy qr_orders_staff_read on public.qr_orders for select to authenticated using (public.is_staff());

drop policy if exists qr_orders_staff_update on public.qr_orders;
create policy qr_orders_staff_update on public.qr_orders for update to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists qr_orders_staff_delete on public.qr_orders;
create policy qr_orders_staff_delete on public.qr_orders for delete to authenticated using (public.is_staff());

-- 6. Permisos de tabla (RLS sigue filtrando filas) ----------------------------
grant usage on schema public to anon, authenticated;
grant insert on public.qr_orders to anon, authenticated;
grant select, update, delete on public.qr_orders to authenticated;
grant select, insert, update, delete on public.staff to authenticated;
grant select, insert, update, delete on public.app_data to authenticated;

-- 7. Realtime para sincronización en vivo ------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.app_data;
exception when duplicate_object or undefined_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.qr_orders;
exception when duplicate_object or undefined_object then null; end $$;
