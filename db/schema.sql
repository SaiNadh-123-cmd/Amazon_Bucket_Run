-- ============================================================================
-- Amazon Goods Services — PostgreSQL Schema
-- Database: amazon_goods_services
-- Run via: npm run db:setup   (or psql -d amazon_goods_services -f db/schema.sql)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Companies
create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  company_code char(6) not null unique check (company_code ~ '^[0-9]{6}$'),
  created_at timestamptz not null default now()
);

-- 2. Users (RBAC: consumer | supplier | worker)
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null check (role in ('consumer', 'supplier', 'worker')),
  worker_type text check (
    (role = 'worker' and worker_type in ('driver', 'maintainer', 'distributor'))
    or (role <> 'worker' and worker_type is null)
  ),
  company_id uuid not null references companies(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists idx_users_company_role on users(company_id, role);

-- 3. Inventory Items
create table if not exists inventory_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  category text not null default 'Winter Essentials',
  quantity integer not null default 0 check (quantity >= 0),
  min_threshold integer not null default 15 check (min_threshold >= 0),
  status text not null check (status in ('In Stock', 'Low Stock', 'Out of Stock')) default 'In Stock',
  updated_at timestamptz not null default now(),
  unique (company_id, name)
);

create index if not exists idx_inventory_company on inventory_items(company_id);

-- 4. Orders
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  consumer_id uuid not null references users(id) on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  assigned_worker_id uuid references users(id) on delete set null,
  item_name text not null,
  quantity integer not null check (quantity > 0),
  delivery_address text not null,
  lat double precision not null default 47.6062,
  lng double precision not null default -122.3321,
  status text not null check (status in ('Pending', 'Dispatched', 'In Transit', 'Delivered')) default 'Pending',
  eta text,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_company_status on orders(company_id, status);
create index if not exists idx_orders_consumer on orders(consumer_id);
create index if not exists idx_orders_worker on orders(assigned_worker_id);

-- 5. Tasks (Zero Double-Booking enforced at both app & DB partial unique index level)
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  assigned_worker_id uuid references users(id) on delete set null,
  worker_type text not null check (worker_type in ('driver', 'maintainer', 'distributor')),
  title text not null,
  description text not null default '',
  priority text not null check (priority in ('Low', 'Medium', 'High', 'Critical')) default 'Medium',
  status text not null check (status in ('Open', 'In Progress', 'Completed')) default 'Open',
  due_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_tasks_company_status on tasks(company_id, status);
create index if not exists idx_tasks_worker on tasks(assigned_worker_id);

-- Partial unique index reinforcing Zero Double-Booking for active In Progress tasks
create unique index if not exists idx_unique_active_task_per_worker
  on tasks(assigned_worker_id)
  where status = 'In Progress' and assigned_worker_id is not null;

-- 6. Fleet Vehicles
create table if not exists fleet_vehicles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  driver_id uuid references users(id) on delete set null,
  vehicle_code text not null,
  status text not null check (status in ('Active', 'In Maintenance', 'Idle')) default 'Idle',
  current_lat double precision not null default 47.6101,
  current_lng double precision not null default -122.2015,
  last_service_date date,
  unique (company_id, vehicle_code)
);

create index if not exists idx_fleet_company on fleet_vehicles(company_id);

-- 7. Notifications (company- and role-scoped smart alerts)
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  target_role text check (target_role in ('consumer', 'supplier', 'worker', 'all')),
  title text not null,
  message text not null,
  severity text not null check (severity in ('info', 'warning', 'critical')) default 'info',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_scope
  on notifications(company_id, target_role, is_read, created_at desc);
