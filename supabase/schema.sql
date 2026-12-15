-- AquaPro · esquema de Supabase multi-local (estado final para proyectos nuevos)
-- Ejecuta este archivo completo en Supabase Dashboard > SQL Editor.
-- Después crea el usuario administrador en Authentication y su ficha en staff con is_super_admin = true.

create extension if not exists pgcrypto;

-- 1. Negocios (locales) --------------------------------------------------------
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Personal autorizado -------------------------------------------------------
create table if not exists public.staff (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text,
  role text not null default 'operator' check (role in ('admin','operator','cashier')),
  active boolean not null default true,
  business_id uuid references public.businesses(id) on delete set null,
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Base principal por local --------------------------------------------------
create table if not exists public.app_data (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- 4. Solicitudes del autoservicio QR -------------------------------------------
create table if not exists public.qr_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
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
create index if not exists qr_orders_business_idx on public.qr_orders (business_id, created_at desc);

-- 5. Funciones de autorización ------------------------------------------------
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff s where s.id = auth.uid() and s.active);
$$;

create or replace function public.staff_role()
returns text language sql stable security definer set search_path = public as $$
  select s.role from public.staff s where s.id = auth.uid() and s.active;
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff s where s.id = auth.uid() and s.active and s.is_super_admin);
$$;

create or replace function public.staff_business_id()
returns uuid language sql stable security definer set search_path = public as $$
  select s.business_id from public.staff s where s.id = auth.uid() and s.active;
$$;

-- 6. Seguridad por filas (RLS) ------------------------------------------------
alter table public.businesses enable row level security;
alter table public.staff enable row level security;
alter table public.app_data enable row level security;
alter table public.qr_orders enable row level security;

-- Negocios
drop policy if exists businesses_public_read on public.businesses;
create policy businesses_public_read on public.businesses for select to anon using (active);

drop policy if exists businesses_staff_read on public.businesses;
create policy businesses_staff_read on public.businesses for select to authenticated using (public.is_super_admin() or id = public.staff_business_id() or active);

drop policy if exists businesses_super_insert on public.businesses;
create policy businesses_super_insert on public.businesses for insert to authenticated with check (public.is_super_admin());

drop policy if exists businesses_super_update on public.businesses;
create policy businesses_super_update on public.businesses for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists businesses_super_delete on public.businesses;
create policy businesses_super_delete on public.businesses for delete to authenticated using (public.is_super_admin());

-- Personal
drop policy if exists staff_self_read on public.staff;
create policy staff_self_read on public.staff for select to authenticated using (id = auth.uid());

drop policy if exists staff_admin_read on public.staff;
create policy staff_admin_read on public.staff for select to authenticated using (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id()));

drop policy if exists staff_admin_insert on public.staff;
create policy staff_admin_insert on public.staff for insert to authenticated with check (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id() and is_super_admin = false));

drop policy if exists staff_admin_update on public.staff;
create policy staff_admin_update on public.staff for update to authenticated using (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id())) with check (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id() and is_super_admin = false));

drop policy if exists staff_admin_delete on public.staff;
create policy staff_admin_delete on public.staff for delete to authenticated using (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id()));

-- Datos de la aplicación
drop policy if exists app_data_staff on public.app_data;
create policy app_data_staff on public.app_data for all to authenticated using (public.is_super_admin() or business_id = public.staff_business_id()) with check (public.is_super_admin() or business_id = public.staff_business_id());

-- Solicitudes QR
drop policy if exists qr_orders_public_insert on public.qr_orders;
create policy qr_orders_public_insert on public.qr_orders for insert to anon, authenticated
with check (
  business_id is not null
  and exists (select 1 from public.businesses b where b.id = business_id and b.active)
  and type in ('sale','refill')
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
create policy qr_orders_staff_read on public.qr_orders for select to authenticated using (public.is_super_admin() or business_id = public.staff_business_id());

drop policy if exists qr_orders_staff_update on public.qr_orders;
create policy qr_orders_staff_update on public.qr_orders for update to authenticated using (public.is_super_admin() or business_id = public.staff_business_id()) with check (public.is_super_admin() or business_id = public.staff_business_id());

drop policy if exists qr_orders_staff_delete on public.qr_orders;
create policy qr_orders_staff_delete on public.qr_orders for delete to authenticated using (public.is_super_admin() or business_id = public.staff_business_id());

-- 7. Permisos de tabla (RLS sigue filtrando filas) ----------------------------
grant usage on schema public to anon, authenticated;
grant select on public.businesses to anon, authenticated;
grant insert, update, delete on public.businesses to authenticated;
grant select, insert, update, delete on public.staff to authenticated;
grant select, insert, update, delete on public.app_data to authenticated;
grant insert on public.qr_orders to anon, authenticated;
grant select, update, delete on public.qr_orders to authenticated;

-- 8. Realtime para sincronización en vivo ------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.app_data;
exception when duplicate_object or undefined_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.qr_orders;
exception when duplicate_object or undefined_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.businesses;
exception when duplicate_object or undefined_object then null; end $$;
