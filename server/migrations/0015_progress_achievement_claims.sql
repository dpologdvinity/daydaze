-- Server-owned achievement payout receipts, committed with progress revisions.
ALTER TABLE progress ADD COLUMN achievement_claims TEXT NOT NULL DEFAULT '[]';
