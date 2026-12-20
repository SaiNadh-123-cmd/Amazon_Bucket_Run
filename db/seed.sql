-- ============================================================================
-- Amazon Relief Operations (ARO) — Seed Data
-- Default Organization: ARO (Hub Code: 988573)
-- Password for all 5 seeded demo accounts: ReliefRun!2026
-- ============================================================================

insert into companies (name, company_code)
values ('ARO', '988573')
on conflict (company_code) do update set name = excluded.name;

with aro as (select id from companies where company_code = '988573')
insert into users (full_name, email, password_hash, role, worker_type, company_id)
select v.full_name, v.email, crypt('ReliefRun!2026', gen_salt('bf', 10)), v.role, v.worker_type, aro.id
from aro,
(values
  ('Elena Vance',      'driver.demo@amazonrelief.org',      'fleet_operator',   'driver'),
  ('Marcus Sterling',  'maintainer.demo@amazonrelief.org',  'fleet_operator',   'maintainer'),
  ('Priya Nair',       'distributor.demo@amazonrelief.org', 'fleet_operator',   'distributor'),
  ('Daniel Brooks',    'shelter.demo@amazonrelief.org',     'shelter_recipient', null),
  ('Hannah Lindqvist', 'hub.demo@amazonrelief.org',         'volunteer_donor',   null)
) as v(full_name, email, role, worker_type)
on conflict (email) do nothing;

with aro as (select id from companies where company_code = '988573')
insert into inventory_items (company_id, name, category, quantity, min_threshold, status)
select aro.id, v.name, v.category, v.quantity, v.min_threshold, v.status
from aro,
(values
  ('Blanket Bundles (12-pack)',        'Blanket Bundles',   140, 30, 'In Stock'),
  ('Thermal Outerwear Crate',          'Thermal Outerwear',  18, 25, 'Low Stock'),
  ('Arctic First-Aid Kits (10-pack)',  'First-Aid Kits',     62, 15, 'In Stock'),
  ('Emergency Heating Elements',       'Heating Elements',   11, 15, 'Low Stock'),
  ('Insulated Relief Supply Bucket',   'Blanket Bundles',    95, 20, 'In Stock'),
  ('Portable Solar Heater Pack',       'Heating Elements',    0, 12, 'Out of Stock')
) as v(name, category, quantity, min_threshold, status)
on conflict (company_id, name) do nothing;

with aro as (select id from companies where company_code = '988573'),
     drv as (select id from users where email = 'driver.demo@amazonrelief.org')
insert into fleet_vehicles (company_id, driver_id, vehicle_code, status, current_lat, current_lng, last_service_date)
select aro.id, v.driver_id, v.vehicle_code, v.status, v.lat, v.lng, v.last_service::date
from aro
cross join (
  select (select id from drv) as driver_id, 'ARO-TRK-104' as vehicle_code, 'Active' as status, 47.4280 as lat, -121.4160 as lng, '2026-11-28' as last_service
  union all
  select null, 'ARO-VAN-208', 'In Maintenance', 47.6101, -122.2015, '2026-10-14'
  union all
  select null, 'ARO-SPR-312', 'Idle',           47.6588, -122.3130, '2026-12-03'
) v
on conflict (company_id, vehicle_code) do nothing;

insert into orders (consumer_id, company_id, assigned_worker_id, item_name, quantity, delivery_address, lat, lng, status, eta)
select
  (select id from users where email = 'shelter.demo@amazonrelief.org'),
  (select id from companies where company_code = '988573'),
  (select id from users where email = 'driver.demo@amazonrelief.org'),
  'Blanket Bundles (12-pack)',
  4,
  '410 Alpine Ridge Rd, North Bend, WA',
  47.4957,
  -121.7868,
  'In Transit',
  '28 mins'
where not exists (select 1 from orders);

insert into orders (consumer_id, company_id, assigned_worker_id, item_name, quantity, delivery_address, lat, lng, status, eta)
select
  (select id from users where email = 'shelter.demo@amazonrelief.org'),
  (select id from companies where company_code = '988573'),
  null,
  'Insulated Relief Supply Bucket',
  2,
  '1250 Pinecrest Way, Snoqualmie, WA',
  47.5287,
  -121.8254,
  'Pending',
  'Pending dispatch'
where (select count(*) from orders) = 1;

insert into orders (consumer_id, company_id, assigned_worker_id, item_name, quantity, delivery_address, lat, lng, status, eta)
select
  (select id from users where email = 'shelter.demo@amazonrelief.org'),
  (select id from companies where company_code = '988573'),
  (select id from users where email = 'driver.demo@amazonrelief.org'),
  'Arctic First-Aid Kits (10-pack)',
  3,
  '88 Glacier View Ct, Issaquah, WA',
  47.5301,
  -122.0326,
  'Delivered',
  'Delivered'
where (select count(*) from orders) = 2;

insert into tasks (company_id, assigned_worker_id, worker_type, title, description, priority, status, due_at)
select
  (select id from companies where company_code = '988573'),
  (select id from users where email = 'maintainer.demo@amazonrelief.org'),
  'maintainer',
  'Winterize Heater Core & Chains on ARO-VAN-208',
  'Inspect auxiliary cabin heater valve, coolant freeze point, and mount reinforced snow chains.',
  'Critical',
  'In Progress',
  now() + interval '4 hours'
where not exists (select 1 from tasks);

insert into tasks (company_id, assigned_worker_id, worker_type, title, description, priority, status, due_at)
select
  (select id from companies where company_code = '988573'),
  (select id from users where email = 'distributor.demo@amazonrelief.org'),
  'distributor',
  'Stage Blanket Bundle Crate #B-88',
  'Verify relief bundle counts and load thermal outerwear into Lane 4 for evening convoy dispatch.',
  'High',
  'Open',
  now() + interval '6 hours'
where (select count(*) from tasks) = 1;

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
  ('volunteer_donor',  'Low-Stock Depletion: Thermal Outerwear Crate', 'Thermal Outerwear Crate dropped to 18 units (threshold: 25). Civic intake drive advised before freeze peak.', 'critical', false),
  ('volunteer_donor',  'Out of Stock: Portable Solar Heater Pack', 'Zero units available in ARO staging hub. Restock dispatch recommended.', 'warning', false),
  ('fleet_operator',   'Black-Ice Advisory on I-90 East', 'Surface temperatures dropping near Snoqualmie Pass. Run AI Winter Rerouting before departure.', 'warning', false),
  ('shelter_recipient','Inbound Blanket Mission — ETA 28 mins', 'Your Blanket Bundles (12-pack) mission is moving via ARO-TRK-104.', 'info', false)
) as v(target_role, title, message, severity, is_read)
where not exists (select 1 from notifications);
