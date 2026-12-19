-- ============================================================================
-- Amazon Goods Services — Seed Data
-- Default Company: AGS (Company Code: 988573)
-- Password for all 5 seeded demo accounts: GoodsRun!2026
-- ============================================================================

-- Note: db/setup.mjs computes live bcrypt hashes automatically.
-- For manual psql execution, this precomputed bcrypt cost-10 hash corresponds to: GoodsRun!2026
-- If executing via psql, ensure pgcrypto is enabled (created in schema.sql).

-- 1. Seed default company: AGS (988573)
insert into companies (name, company_code)
values ('AGS', '988573')
on conflict (company_code) do update set name = excluded.name;

-- 2. Seed the 5 demo accounts linked to AGS (988573)
with ags as (select id from companies where company_code = '988573')
insert into users (full_name, email, password_hash, role, worker_type, company_id)
select v.full_name, v.email, crypt('GoodsRun!2026', gen_salt('bf', 10)), v.role, v.worker_type, ags.id
from ags,
(values
  ('Elena Vance',     'driver.demo@amazongoods.io',      'worker',   'driver'),
  ('Marcus Sterling', 'maintainer.demo@amazongoods.io',  'worker',   'maintainer'),
  ('Priya Nair',      'distributor.demo@amazongoods.io', 'worker',   'distributor'),
  ('Daniel Brooks',   'consumer.demo@amazongoods.io',    'consumer', null),
  ('Hannah Lindqvist','supplier.demo@amazongoods.io',    'supplier', null)
) as v(full_name, email, role, worker_type)
on conflict (email) do nothing;

-- 3. Seed winter supply inventory for AGS
with ags as (select id from companies where company_code = '988573')
insert into inventory_items (company_id, name, category, quantity, min_threshold, status)
select ags.id, v.name, v.category, v.quantity, v.min_threshold, v.status
from ags,
(values
  ('Thermal Blanket Bundle (12-pack)', 'Thermal Gear',    140, 30, 'In Stock'),
  ('Emergency Shelter Heating Kit',    'Heating',          18, 25, 'Low Stock'),
  ('Insulated Winter Supply Bucket',   'Core Buckets',     95, 20, 'In Stock'),
  ('Heavy-Duty Tire Chain Set',        'Fleet Safety',     11, 15, 'Low Stock'),
  ('Arctic First-Aid Trauma Pack',     'Medical',          62, 15, 'In Stock'),
  ('Portable Solar Lantern Crate',     'Power & Light',     0, 12, 'Out of Stock')
) as v(name, category, quantity, min_threshold, status)
on conflict (company_id, name) do nothing;

-- 4. Seed fleet vehicles for AGS
with ags as (select id from companies where company_code = '988573'),
     drv as (select id from users where email = 'driver.demo@amazongoods.io')
insert into fleet_vehicles (company_id, driver_id, vehicle_code, status, current_lat, current_lng, last_service_date)
select ags.id, v.driver_id, v.vehicle_code, v.status, v.lat, v.lng, v.last_service::date
from ags
cross join (
  select (select id from drv) as driver_id, 'AGS-TRK-104' as vehicle_code, 'Active' as status, 47.4280 as lat, -121.4160 as lng, '2026-11-28' as last_service
  union all
  select null, 'AGS-VAN-208', 'In Maintenance', 47.6101, -122.2015, '2026-10-14'
  union all
  select null, 'AGS-SPR-312', 'Idle',           47.6588, -122.3130, '2026-12-03'
) v
on conflict (company_id, vehicle_code) do nothing;

-- 5. Seed orders (only when table is empty for AGS)
insert into orders (consumer_id, company_id, assigned_worker_id, item_name, quantity, delivery_address, lat, lng, status, eta)
select
  (select id from users where email = 'consumer.demo@amazongoods.io'),
  (select id from companies where company_code = '988573'),
  (select id from users where email = 'driver.demo@amazongoods.io'),
  'Thermal Blanket Bundle (12-pack)',
  4,
  '410 Alpine Ridge Rd, North Bend, WA',
  47.4957,
  -121.7868,
  'In Transit',
  '28 mins'
where not exists (select 1 from orders);

insert into orders (consumer_id, company_id, assigned_worker_id, item_name, quantity, delivery_address, lat, lng, status, eta)
select
  (select id from users where email = 'consumer.demo@amazongoods.io'),
  (select id from companies where company_code = '988573'),
  null,
  'Insulated Winter Supply Bucket',
  2,
  '1250 Pinecrest Way, Snoqualmie, WA',
  47.5287,
  -121.8254,
  'Pending',
  'Pending dispatch'
where (select count(*) from orders) = 1;

insert into orders (consumer_id, company_id, assigned_worker_id, item_name, quantity, delivery_address, lat, lng, status, eta)
select
  (select id from users where email = 'consumer.demo@amazongoods.io'),
  (select id from companies where company_code = '988573'),
  (select id from users where email = 'driver.demo@amazongoods.io'),
  'Arctic First-Aid Trauma Pack',
  3,
  '88 Glacier View Ct, Issaquah, WA',
  47.5301,
  -122.0326,
  'Delivered',
  'Delivered'
where (select count(*) from orders) = 2;

-- 6. Seed tasks
insert into tasks (company_id, assigned_worker_id, worker_type, title, description, priority, status, due_at)
select
  (select id from companies where company_code = '988573'),
  (select id from users where email = 'maintainer.demo@amazongoods.io'),
  'maintainer',
  'Service Heater Core & Chains on AGS-VAN-208',
  'Inspect auxiliary cabin heater valve, coolant freeze point, and mount reinforced snow chains.',
  'Critical',
  'In Progress',
  now() + interval '4 hours'
where not exists (select 1 from tasks);

insert into tasks (company_id, assigned_worker_id, worker_type, title, description, priority, status, due_at)
select
  (select id from companies where company_code = '988573'),
  (select id from users where email = 'distributor.demo@amazongoods.io'),
  'distributor',
  'Stage Outbound Crate #B-88 (Heating Kits)',
  'Verify seal tags and load emergency shelter kits into Lane 4 for evening convoy pickup.',
  'High',
  'Open',
  now() + interval '6 hours'
where (select count(*) from tasks) = 1;

-- 7. Seed smart notifications
insert into notifications (company_id, user_id, target_role, title, message, severity, is_read)
select
  (select id from companies where company_code = '988573'),
  null,
  v.target_role,
  v.title,
  v.message,
  v.severity,
  v.is_read
from (values
  ('supplier', 'Low-Stock Escalation: Heating Kits', 'Emergency Shelter Heating Kit dropped to 18 units (threshold: 25). Reorder advised before storm peak.', 'critical', false),
  ('supplier', 'Out of Stock: Portable Solar Lantern Crate', 'Zero units available in AGS depot. Restock dispatch recommended.', 'warning', false),
  ('worker',   'Black-Ice Advisory on I-90 East', 'Surface temperatures dropping to -4°C near Snoqualmie Pass. Use AI Winter Rerouting before departure.', 'warning', false),
  ('consumer', 'Order En Route — ETA 28 mins', 'Your Thermal Blanket Bundle (12-pack) is actively moving via AGS-TRK-104.', 'info', false)
) as v(target_role, title, message, severity, is_read)
where not exists (select 1 from notifications);
