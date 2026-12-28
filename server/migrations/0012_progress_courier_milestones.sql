-- Server-observed courier route milestones (pickup/drop proximity and
-- completion timestamp) so online deliveries require traversing the route and
-- delayed retries preserve the observed completion time.
-- Rows created before this migration keep pickup_index = NULL and continue to
-- settle under the legacy deadline rule until they complete or expire.
ALTER TABLE courier_contracts ADD COLUMN pickup_index INTEGER;
ALTER TABLE courier_contracts ADD COLUMN pickup_observed_at INTEGER;
ALTER TABLE courier_contracts ADD COLUMN drop_observed_at INTEGER;
