-- Ops › Listing cost (Claude Design CostList, v106). Only adds: one module.
-- Must match MODULES in lib/modules.ts (a test checks this). No table or
-- column changes; the page reads properties, units, rates and channels.
INSERT INTO "Module" ("id", "key", "name", "description", "sortOrder") VALUES
  ('module_listing_cost', 'listing_cost', 'Listing cost', 'Monthly Channex cost per listing', 95)
ON CONFLICT ("key") DO NOTHING;

-- Super Admin gets every module.
INSERT INTO "RoleModule" ("roleId", "moduleId")
SELECT 'role_super_admin', "id" FROM "Module"
ON CONFLICT DO NOTHING;
