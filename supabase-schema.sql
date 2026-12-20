create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  phone text not null,
  role text not null default 'client' check (role in ('client', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.client_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  purpose text not null check (purpose in ('Rent', 'Sale')),
  property_type text not null check (property_type in ('House', 'Flat', 'Plot')),
  sector text not null,
  budget numeric(14, 2) check (budget is null or budget > 0),
  details text not null check (char_length(details) between 1 and 2000),
  status text not null default 'new' check (status in ('new', 'contacted', 'viewing', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists client_requests_client_created_idx
  on public.client_requests (client_id, created_at desc);

create or replace function public.is_client_portal_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

create or replace function public.create_client_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'New client'),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'phone'), ''), 'Not provided')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_client_profile on auth.users;
create trigger on_auth_user_created_client_profile
  after insert on auth.users
  for each row execute procedure public.create_client_profile();

alter table public.profiles enable row level security;
alter table public.client_requests enable row level security;

drop policy if exists "Clients and admins can read profiles" on public.profiles;
create policy "Clients and admins can read profiles"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_client_portal_admin()));

drop policy if exists "Clients can create own requests" on public.client_requests;
create policy "Clients can create own requests"
  on public.client_requests for insert to authenticated
  with check (client_id = (select auth.uid()));

drop policy if exists "Clients and admins can read requests" on public.client_requests;
create policy "Clients and admins can read requests"
  on public.client_requests for select to authenticated
  using (client_id = (select auth.uid()) or (select public.is_client_portal_admin()));

drop policy if exists "Admins can update request status" on public.client_requests;
create policy "Admins can update request status"
  on public.client_requests for update to authenticated
  using ((select public.is_client_portal_admin()))
  with check ((select public.is_client_portal_admin()));

grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant select, insert on public.client_requests to authenticated;
grant update (status) on public.client_requests to authenticated;
revoke all on function public.is_client_portal_admin() from public, anon;
grant execute on function public.is_client_portal_admin() to authenticated;

-- After the first account is created, promote its UUID to admin in the SQL editor:
-- update public.profiles set role = 'admin' where id = 'AUTH_USER_UUID';

create table if not exists public.property_inventory (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 180),
  purpose text not null check (purpose in ('Rent', 'Sale')),
  property_type text not null check (property_type in ('House', 'Flat', 'Plot')),
  sector text not null check (char_length(sector) between 1 and 160),
  price text not null check (char_length(price) between 1 and 80),
  specs text not null check (char_length(specs) between 1 and 500),
  image_path text not null,
  image_url text,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.property_inventory enable row level security;

drop policy if exists "Anyone can read active property inventory" on public.property_inventory;
create policy "Anyone can read active property inventory"
  on public.property_inventory for select
  using (is_active = true);

drop policy if exists "Admins can manage property inventory" on public.property_inventory;
create policy "Admins can manage property inventory"
  on public.property_inventory for all to authenticated
  using ((select public.is_client_portal_admin()))
  with check ((select public.is_client_portal_admin()));

grant select on public.property_inventory to anon, authenticated;
grant insert, update, delete on public.property_inventory to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'property-inventory',
  'property-inventory',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view inventory images" on storage.objects;
create policy "Anyone can view inventory images"
  on storage.objects for select
  using (bucket_id = 'property-inventory');

drop policy if exists "Admins can upload inventory images" on storage.objects;
create policy "Admins can upload inventory images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'property-inventory'
    and (select public.is_client_portal_admin())
  );

drop policy if exists "Admins can update inventory images" on storage.objects;
create policy "Admins can update inventory images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'property-inventory'
    and (select public.is_client_portal_admin())
  )
  with check (
    bucket_id = 'property-inventory'
    and (select public.is_client_portal_admin())
  );

drop policy if exists "Admins can delete inventory images" on storage.objects;
create policy "Admins can delete inventory images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'property-inventory'
    and (select public.is_client_portal_admin())
  );
