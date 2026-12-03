-- Tempah database schema
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to re-run: it drops and recreates the functions and policies (tables are kept).

-- ─────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  slug text not null unique
    check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$')
    check (slug not in ('dashboard','login','signup','logout','o','auth','api','admin','about','help','settings','s','shop','shops','order','orders','new','app','www')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  tagline text check (char_length(tagline) <= 200),
  whatsapp text check (whatsapp ~ '^[0-9]{8,15}$'),
  pickup_info text check (char_length(pickup_info) <= 300),
  payment_info text check (char_length(payment_info) <= 300),
  accepting_orders boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (char_length(description) <= 300),
  unit text check (char_length(unit) <= 40),
  price_cents integer not null check (price_cents between 0 and 10000000),
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists menu_items_shop_idx on public.menu_items (shop_id, sort_order);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  order_no integer not null,
  customer_name text not null,
  customer_phone text not null,
  fulfil_date date not null,
  fulfil_time text,
  fulfil_method text not null check (fulfil_method in ('pickup', 'delivery')),
  address text,
  notes text,
  status text not null default 'new'
    check (status in ('new', 'confirmed', 'ready', 'completed', 'cancelled')),
  paid boolean not null default false,
  total_cents integer not null default 0,
  created_at timestamptz not null default now(),
  unique (shop_id, order_no)
);
create index if not exists orders_shop_date_idx on public.orders (shop_id, fulfil_date);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  line_no integer not null,
  name text not null,
  unit text,
  unit_price_cents integer not null,
  qty integer not null check (qty between 1 and 999)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- v2 (safe to re-run): daily limit per menu item + "order by X the day before" cutoff
alter table public.menu_items add column if not exists daily_limit integer check (daily_limit between 1 and 100000);
alter table public.shops add column if not exists order_cutoff time;
create index if not exists order_items_menu_item_idx on public.order_items (menu_item_id);

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- Customers never read or write orders directly: they go through
-- place_order() and get_order_public() below, which check everything.
-- ─────────────────────────────────────────────────────────────

alter table public.shops enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Table privileges. Newer Supabase projects don't grant these by default.
-- anon (customers) only reads shops and menus; orders go through place_order().
-- RLS policies below then decide which rows each signed-in seller can touch.
grant usage on schema public to anon, authenticated;
grant select on public.shops, public.menu_items to anon, authenticated;
grant insert, update on public.shops to authenticated;
grant insert, update, delete on public.menu_items to authenticated;
grant select, update, delete on public.orders to authenticated;
grant select on public.order_items to authenticated;

drop policy if exists "shops are public" on public.shops;
drop policy if exists "owner creates shop" on public.shops;
drop policy if exists "owner updates shop" on public.shops;
create policy "shops are public" on public.shops
  for select using (true);
create policy "owner creates shop" on public.shops
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "owner updates shop" on public.shops
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "menu is public" on public.menu_items;
drop policy if exists "owner manages menu" on public.menu_items;
create policy "menu is public" on public.menu_items
  for select using (true);
create policy "owner manages menu" on public.menu_items
  for all to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

drop policy if exists "owner reads orders" on public.orders;
drop policy if exists "owner updates orders" on public.orders;
drop policy if exists "owner deletes orders" on public.orders;
create policy "owner reads orders" on public.orders
  for select to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
create policy "owner updates orders" on public.orders
  for update to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
create policy "owner deletes orders" on public.orders
  for delete to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

drop policy if exists "owner reads order items" on public.order_items;
create policy "owner reads order items" on public.order_items
  for select to authenticated
  using (exists (
    select 1 from public.orders o join public.shops s on s.id = o.shop_id
    where o.id = order_id and s.owner_id = (select auth.uid())
  ));

-- ─────────────────────────────────────────────────────────────
-- place_order: the only way a customer can create an order.
-- Prices come from the menu table, never from the browser.
-- ─────────────────────────────────────────────────────────────

create or replace function public.place_order(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_fulfil_date date,
  p_fulfil_time text,
  p_fulfil_method text,
  p_address text,
  p_notes text,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
-- Errors carry a HINT code (e.g. 'sold_out') so the app can show them in English or Bahasa Melayu,
-- and a DETAIL json with the values to fill in.
declare
  v_shop public.shops%rowtype;
  v_menu public.menu_items%rowtype;
  v_item jsonb;
  v_qty integer;
  v_sold integer;
  v_line integer := 0;
  v_total integer := 0;
  v_order_id uuid;
  v_order_no integer;
  v_now timestamp := now() at time zone 'Asia/Kuala_Lumpur';
  v_today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  -- lock the shop row so order numbers and daily limits stay correct under concurrent orders
  select * into v_shop from public.shops where slug = lower(btrim(p_slug)) for update;
  if not found then
    raise exception 'Shop not found' using hint = 'shop_not_found';
  end if;
  if not v_shop.accepting_orders then
    raise exception '% is not taking orders right now', v_shop.name
      using hint = 'shop_closed', detail = jsonb_build_object('shop', v_shop.name)::text;
  end if;
  if coalesce(btrim(p_customer_name), '') = '' or char_length(p_customer_name) > 80 then
    raise exception 'Please enter your name' using hint = 'name_required';
  end if;
  if coalesce(btrim(p_customer_phone), '') !~ '^\+?[0-9 -]{8,20}$' then
    raise exception 'Please enter a valid phone number' using hint = 'phone_invalid';
  end if;
  if p_fulfil_date is null or p_fulfil_date < v_today or p_fulfil_date > v_today + 90 then
    raise exception 'Please pick a date from today onwards' using hint = 'date_invalid';
  end if;
  if v_shop.order_cutoff is not null and v_now > ((p_fulfil_date - 1) + v_shop.order_cutoff) then
    raise exception 'Orders for that date closed at % the day before. Please pick a later date.',
      to_char(v_shop.order_cutoff, 'HH12:MI AM')
      using hint = 'cutoff_passed', detail = jsonb_build_object('cutoff', to_char(v_shop.order_cutoff, 'HH24:MI'))::text;
  end if;
  if p_fulfil_method is null or p_fulfil_method not in ('pickup', 'delivery') then
    raise exception 'Please choose pickup or delivery' using hint = 'method_invalid';
  end if;
  if p_fulfil_method = 'delivery' and coalesce(btrim(p_address), '') = '' then
    raise exception 'Please enter your delivery address' using hint = 'address_required';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your order is empty' using hint = 'order_empty';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Too many items in one order' using hint = 'too_many_items';
  end if;

  select coalesce(max(o.order_no), 0) + 1 into v_order_no
  from public.orders o where o.shop_id = v_shop.id;

  insert into public.orders (
    shop_id, order_no, customer_name, customer_phone, fulfil_date, fulfil_time,
    fulfil_method, address, notes
  ) values (
    v_shop.id, v_order_no, btrim(p_customer_name), btrim(p_customer_phone), p_fulfil_date,
    nullif(btrim(left(p_fulfil_time, 60)), ''), p_fulfil_method,
    case when p_fulfil_method = 'delivery' then nullif(btrim(left(p_address, 300)), '') end,
    nullif(btrim(left(p_notes, 500)), '')
  ) returning id into v_order_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    begin
      v_qty := (v_item ->> 'qty')::integer;
    exception when others then
      raise exception 'Invalid quantity' using hint = 'qty_invalid';
    end;
    if v_qty is null or v_qty < 1 or v_qty > 999 then
      raise exception 'Invalid quantity' using hint = 'qty_invalid';
    end if;

    select m.* into v_menu from public.menu_items m
    where m.shop_id = v_shop.id and m.id::text = (v_item ->> 'id');
    if not found then
      raise exception 'An item in your order is no longer on the menu. Please refresh the page.'
        using hint = 'item_missing';
    end if;
    if not v_menu.available then
      raise exception '% is sold out. Please remove it from your order.', v_menu.name
        using hint = 'sold_out', detail = jsonb_build_object('name', v_menu.name)::text;
    end if;

    if v_menu.daily_limit is not null then
      -- includes lines already added to this order, since they're in the same transaction
      select coalesce(sum(oi.qty), 0) into v_sold
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.menu_item_id = v_menu.id
        and o.fulfil_date = p_fulfil_date
        and o.status <> 'cancelled';
      if v_sold + v_qty > v_menu.daily_limit then
        raise exception 'Only % % left for that date.', greatest(v_menu.daily_limit - v_sold, 0), v_menu.name
          using hint = 'limit_reached',
                detail = jsonb_build_object('name', v_menu.name, 'left', greatest(v_menu.daily_limit - v_sold, 0))::text;
      end if;
    end if;

    v_line := v_line + 1;
    insert into public.order_items (order_id, menu_item_id, line_no, name, unit, unit_price_cents, qty)
    values (v_order_id, v_menu.id, v_line, v_menu.name, v_menu.unit, v_menu.price_cents, v_qty);
    v_total := v_total + v_menu.price_cents * v_qty;
  end loop;

  update public.orders set total_cents = v_total where id = v_order_id;

  return jsonb_build_object('id', v_order_id, 'order_no', v_order_no, 'total_cents', v_total);
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- get_availability: how many of each limited item are still left on a
-- date. Returns only counts, never who ordered.
-- ─────────────────────────────────────────────────────────────

create or replace function public.get_availability(p_slug text, p_date date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(m.id::text, greatest(m.daily_limit - coalesce(s.sold, 0), 0)), '{}'::jsonb)
  from public.menu_items m
  join public.shops sh on sh.id = m.shop_id and sh.slug = lower(btrim(p_slug))
  left join lateral (
    select sum(oi.qty)::integer as sold
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where oi.menu_item_id = m.id and o.fulfil_date = p_date and o.status <> 'cancelled'
  ) s on true
  where m.daily_limit is not null;
$$;

-- ─────────────────────────────────────────────────────────────
-- get_order_public: lets a customer view their own order by its
-- unguessable id (the link they get after ordering).
-- ─────────────────────────────────────────────────────────────

create or replace function public.get_order_public(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id,
    'order_no', o.order_no,
    'customer_name', o.customer_name,
    'fulfil_date', o.fulfil_date,
    'fulfil_time', o.fulfil_time,
    'fulfil_method', o.fulfil_method,
    'address', o.address,
    'notes', o.notes,
    'status', o.status,
    'paid', o.paid,
    'total_cents', o.total_cents,
    'created_at', o.created_at,
    'shop', jsonb_build_object(
      'name', s.name, 'slug', s.slug, 'whatsapp', s.whatsapp,
      'pickup_info', s.pickup_info, 'payment_info', s.payment_info
    ),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', i.name, 'unit', i.unit, 'qty', i.qty, 'unit_price_cents', i.unit_price_cents
      ) order by i.line_no)
      from public.order_items i where i.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  join public.shops s on s.id = o.shop_id
  where o.id = p_id;
$$;

revoke all on function public.place_order(text, text, text, date, text, text, text, text, jsonb) from public;
revoke all on function public.get_order_public(uuid) from public;
revoke all on function public.get_availability(text, date) from public;
grant execute on function public.place_order(text, text, text, date, text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.get_order_public(uuid) to anon, authenticated;
grant execute on function public.get_availability(text, date) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Realtime: the seller dashboard updates live when a new order lands.
-- ─────────────────────────────────────────────────────────────

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
     ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
