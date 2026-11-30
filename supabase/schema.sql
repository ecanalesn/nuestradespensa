-- =====================================================================
-- NuestraDespensa · esquema de base de datos para Supabase
-- Ejecuta este archivo entero en: Supabase → SQL Editor → New query → Run
-- =====================================================================

-- ---------- Tablas ----------

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Nuestra despensa',
  join_code text not null unique,
  avoid_allergens text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- día del mes en que empieza el ciclo de compra (26 = del 26 al 25 del mes siguiente)
alter table public.households add column if not exists cycle_start_day smallint not null default 26
  check (cycle_start_day between 1 and 28);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table if not exists public.supermarkets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  color text not null default '#16a34a',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  barcode text,
  image_url text,
  allergens text[] not null default '{}',
  family_id uuid references public.families(id) on delete set null,
  supermarket_id uuid references public.supermarkets(id) on delete set null,
  stock numeric not null default 0,
  min_stock numeric not null default 1,
  occasional boolean not null default false,   -- sin control de stock
  on_list boolean not null default false,      -- añadido a mano a la lista
  in_cart boolean not null default false,      -- ya en el carro
  buy_qty numeric,                             -- cantidad a comprar (si se fija a mano)
  created_at timestamptz not null default now()
);
-- Unidades por envase (leche pack de 6 = 6). El stock se cuenta en unidades.
alter table public.products add column if not exists pack_units numeric not null default 1 check (pack_units > 0);
-- Tamaño de cada unidad («140 g», «1 l») para comparar precios por kilo o litro
alter table public.products add column if not exists size text;
create index if not exists products_household_idx on public.products(household_id);
create index if not exists products_barcode_idx on public.products(household_id, barcode);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  supermarket_id uuid references public.supermarkets(id) on delete set null,
  purchased_at date not null default current_date,
  total numeric not null default 0,
  source text not null default 'manual',       -- 'claude' | 'ocr' | 'manual'
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists receipts_household_idx on public.receipts(household_id, purchased_at);

create table if not exists public.receipt_lines (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  description text not null,
  quantity numeric not null default 1,
  unit_price numeric not null default 0,
  line_total numeric not null default 0
);
-- Unidades por envase (pack de 3 = 3) para comparar precios por unidad; null = se deduce del texto del ticket
alter table public.receipt_lines add column if not exists pack_units numeric check (pack_units > 0);
alter table public.receipt_lines add column if not exists size text;
-- Familia de la línea para el gasto, para lo que no es de la despensa y para los productos que se borran
alter table public.receipt_lines add column if not exists family_id uuid references public.families(id) on delete set null;
create index if not exists receipt_lines_household_idx on public.receipt_lines(household_id);
create index if not exists receipt_lines_product_idx on public.receipt_lines(product_id);

-- Cómo aparece cada producto en los tickets ("LECHE ENT. 1L" → Leche entera)
create table if not exists public.product_aliases (
  household_id uuid not null references public.households(id) on delete cascade,
  alias text not null,
  product_id uuid not null references public.products(id) on delete cascade,
  primary key (household_id, alias)
);

-- Favoritos: lo que conviene mirar en cada supermercado aunque no falte en casa
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  supermarket_id uuid references public.supermarkets(id) on delete set null,
  name text not null,
  note text,                                    -- «ver precio», «14,59 €/kg»…
  product_id uuid references public.products(id) on delete set null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists favorites_household_idx on public.favorites(household_id);

-- Precios vistos en la tienda sin comprar: cuentan para comparar, no para el gasto
create table if not exists public.price_notes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  supermarket_id uuid references public.supermarkets(id) on delete set null,
  price numeric not null check (price > 0),   -- precio del envase
  pack_units numeric not null default 1 check (pack_units > 0),
  size text,
  seen_at date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists price_notes_household_idx on public.price_notes(household_id);

-- ---------- Seguridad: cada hogar solo ve sus datos ----------

create or replace function public.is_member(hid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.household_members
    where household_id = hid and user_id = auth.uid()
  );
$$;

alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.supermarkets      enable row level security;
alter table public.families          enable row level security;
alter table public.products          enable row level security;
alter table public.receipts          enable row level security;
alter table public.receipt_lines     enable row level security;
alter table public.product_aliases   enable row level security;
alter table public.favorites         enable row level security;
alter table public.price_notes       enable row level security;

drop policy if exists "hogar: ver" on public.households;
create policy "hogar: ver" on public.households
  for select using (public.is_member(id));
drop policy if exists "hogar: editar" on public.households;
create policy "hogar: editar" on public.households
  for update using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists "miembros: ver" on public.household_members;
create policy "miembros: ver" on public.household_members
  for select using (public.is_member(household_id));
drop policy if exists "miembros: editar el mío" on public.household_members;
create policy "miembros: editar el mío" on public.household_members
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "miembros: salir" on public.household_members;
create policy "miembros: salir" on public.household_members
  for delete using (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['supermarkets','families','products','receipts','receipt_lines','product_aliases','favorites','price_notes'] loop
    execute format('drop policy if exists "hogar: todo" on public.%I', t);
    execute format(
      'create policy "hogar: todo" on public.%I for all using (public.is_member(household_id)) with check (public.is_member(household_id))',
      t
    );
  end loop;
end $$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------- Funciones ----------

-- Crea un hogar con su código de invitación, familias y supermercados de ejemplo
create or replace function public.create_household(p_name text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
  code text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  if auth.uid() is null then
    raise exception 'No has iniciado sesión';
  end if;

  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.households where join_code = code);
  end loop;

  insert into public.households (name, join_code)
  values (coalesce(nullif(trim(p_name), ''), 'Nuestra despensa'), code)
  returning id into hid;

  insert into public.household_members (household_id, user_id, display_name)
  values (hid, auth.uid(), coalesce(p_display_name, ''));

  insert into public.families (household_id, name, sort_order)
  select hid, n, o::int from unnest(array[
    'Frutas y verduras', 'Carne y pescado', 'Lácteos y huevos', 'Panadería y dulces',
    'Despensa', 'Congelados', 'Bebidas', 'Limpieza', 'Higiene', 'Otros'
  ]) with ordinality as t(n, o);

  insert into public.supermarkets (household_id, name, color, sort_order)
  values (hid, 'Mercadona', '#16a34a', 1),
         (hid, 'Lidl', '#2563eb', 2),
         (hid, 'Carrefour', '#dc2626', 3);

  return hid;
end;
$$;

-- Unirse a un hogar existente con su código
create or replace function public.join_household(p_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare hid uuid;
begin
  if auth.uid() is null then
    raise exception 'No has iniciado sesión';
  end if;
  select id into hid from public.households where join_code = upper(trim(p_code));
  if hid is null then
    raise exception 'No existe ningún hogar con ese código';
  end if;
  insert into public.household_members (household_id, user_id, display_name)
  values (hid, auth.uid(), coalesce(p_display_name, ''))
  on conflict (household_id, user_id) do nothing;
  return hid;
end;
$$;

-- Sumar o restar stock sin pisar lo que haga la otra persona a la vez
create or replace function public.adjust_stock(p_product uuid, p_delta numeric)
returns void
language sql
security invoker
set search_path = public
as $$
  update public.products
  set stock = greatest(0, stock + p_delta)
  where id = p_product;
$$;

revoke all on function public.create_household(text, text) from public, anon;
revoke all on function public.join_household(text, text) from public, anon;
revoke all on function public.adjust_stock(uuid, numeric) from public, anon;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;
grant execute on function public.adjust_stock(uuid, numeric) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;

-- ---------- Tiempo real (sincronización entre móviles) ----------

do $$
declare t text;
begin
  foreach t in array array['households','household_members','supermarkets','families','products','receipts','receipt_lines','product_aliases','favorites','price_notes'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
