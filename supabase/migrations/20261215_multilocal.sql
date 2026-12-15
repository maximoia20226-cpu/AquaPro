-- AquaPro · migración a multi-local (v2)
-- Ejecutar una vez en el proyecto existente (bnbknpudugrzcnodlwbe).

-- 1. Negocios (locales)
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Personal: pertenece a un local y puede ser super administrador
alter table public.staff add column if not exists business_id uuid references public.businesses(id) on delete set null;
alter table public.staff add column if not exists is_super_admin boolean not null default false;

insert into public.businesses (name, slug) values ('AquaPro', 'aquapro') on conflict (slug) do nothing;
update public.staff set business_id = (select id from public.businesses where slug = 'aquapro') where business_id is null;
update public.staff set is_super_admin = true, role = 'admin' where lower(email) = 'vladimir.garcia87@gmail.com';

-- 3. app_data por local (preserva los datos existentes)
alter table public.app_data add column if not exists business_id uuid references public.businesses(id) on delete cascade;
update public.app_data set business_id = (select id from public.businesses where slug = 'aquapro') where business_id is null;
alter table public.app_data drop constraint if exists app_data_pkey;
alter table public.app_data drop column if exists id;
alter table public.app_data add primary key (business_id);

-- 4. qr_orders por local
alter table public.qr_orders add column if not exists business_id uuid references public.businesses(id) on delete cascade;
update public.qr_orders set business_id = (select id from public.businesses where slug = 'aquapro') where business_id is null;
alter table public.qr_orders alter column business_id set not null;

-- 5. Funciones de autorización multi-local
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

-- 6. RLS de negocios
alter table public.businesses enable row level security;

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

-- 7. RLS de personal con alcance por local
drop policy if exists staff_admin_read on public.staff;
create policy staff_admin_read on public.staff for select to authenticated using (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id()));

drop policy if exists staff_admin_insert on public.staff;
create policy staff_admin_insert on public.staff for insert to authenticated with check (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id() and is_super_admin = false));

drop policy if exists staff_admin_update on public.staff;
create policy staff_admin_update on public.staff for update to authenticated using (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id())) with check (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id() and is_super_admin = false));

drop policy if exists staff_admin_delete on public.staff;
create policy staff_admin_delete on public.staff for delete to authenticated using (public.is_super_admin() or (public.staff_role() = 'admin' and business_id = public.staff_business_id()));

-- 8. RLS de datos por local
drop policy if exists app_data_staff on public.app_data;
create policy app_data_staff on public.app_data for all to authenticated using (public.is_super_admin() or business_id = public.staff_business_id()) with check (public.is_super_admin() or business_id = public.staff_business_id());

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

-- 9. Permisos
grant select on public.businesses to anon, authenticated;
grant insert, update, delete on public.businesses to authenticated;
grant select, insert, update, delete on public.staff to authenticated;
grant select, insert, update, delete on public.app_data to authenticated;
grant insert on public.qr_orders to anon, authenticated;
grant select, update, delete on public.qr_orders to authenticated;

-- 10. Realtime de negocios (opcional)
do $$ begin
  alter publication supabase_realtime add table public.businesses;
exception when duplicate_object or undefined_object then null; end $$;
