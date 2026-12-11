-- Supabase Schema for AgriTech Solutions — My Crop Schedule (Smart Farming Schedule & Task Tracker)
-- Run this in Supabase Dashboard -> SQL Editor if farmer_crops / crop_schedule_tasks do not exist yet.

create table if not exists public.farmer_crops (
  id uuid primary key default gen_random_uuid(),
  auth0_id text not null,
  crop_name text not null,
  sowing_date date not null,
  state text,
  district text,
  soil_type text,
  farm_area numeric,
  area_unit text not null default 'acres',
  irrigation_method text,
  summary text,
  expected_harvest_date date,
  language text not null default 'en',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_farmer_crops_auth0_id on public.farmer_crops (auth0_id);

create table if not exists public.crop_schedule_tasks (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid not null references public.farmer_crops(id) on delete cascade,
  auth0_id text not null,
  stage text,
  category text not null default 'soil_prep',
  title text not null,
  days_from_sowing integer not null default 0,
  due_date date not null,
  instructions text,
  efficiency_tip text,
  is_irrigation boolean not null default false,
  is_completed boolean not null default false,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_crop_schedule_tasks_crop_id on public.crop_schedule_tasks (crop_id);
create index if not exists idx_crop_schedule_tasks_auth0_due on public.crop_schedule_tasks (auth0_id, due_date);

alter table public.farmer_crops enable row level security;
alter table public.crop_schedule_tasks enable row level security;

-- Because Auth0 SPA handles authentication client-side (matching the `farmers` table pattern),
-- allow anon key operations scoped by the app's auth0_id queries.
drop policy if exists "Allow anon access to farmer_crops" on public.farmer_crops;
create policy "Allow anon access to farmer_crops"
  on public.farmer_crops
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow anon access to crop_schedule_tasks" on public.crop_schedule_tasks;
create policy "Allow anon access to crop_schedule_tasks"
  on public.crop_schedule_tasks
  for all
  to anon, authenticated
  using (true)
  with check (true);
