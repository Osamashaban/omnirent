-- Default Ops roles from the Claude Design OpsPersonas page (v106), approved
-- by Ossama on 26 Dec 2026. Only adds. Both roles can be edited or deleted
-- from Users & roles like any other role. If a role with the same name
-- already exists, it is left as it is.
--
-- Ops manager (Ahmed Saeed): Alerts, Onboarding, Leads, Properties, Brokers,
-- Property types, Listing cost, Countries & cities; also Payments, because
-- the persona "records payments".
-- CS manager (Nour Hassan): Alerts, Onboarding, Leads, Properties (view only).
INSERT INTO "Role" ("id", "name", "updatedAt") VALUES
  ('role_ops_manager', 'Ops manager', CURRENT_TIMESTAMP),
  ('role_cs_manager', 'CS manager', CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "RoleModule" ("roleId", "moduleId", "level")
SELECT r."id", m."id", 'act' FROM "Role" r
JOIN "Module" m ON m."key" IN ('alerts', 'onboarding', 'leads', 'properties_view', 'brokers', 'property_types', 'listing_cost', 'countries_cities', 'payments')
WHERE r."id" = 'role_ops_manager'
ON CONFLICT DO NOTHING;

INSERT INTO "RoleModule" ("roleId", "moduleId", "level")
SELECT r."id", m."id", CASE WHEN m."key" = 'properties_view' THEN 'view' ELSE 'act' END FROM "Role" r
JOIN "Module" m ON m."key" IN ('alerts', 'onboarding', 'leads', 'properties_view')
WHERE r."id" = 'role_cs_manager'
ON CONFLICT DO NOTHING;
