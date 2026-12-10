-- An account total combines its computers' cards, one per card kind (lib/devices.ts highlights). There are more kinds
-- than one payload may carry (LIMITS.cards), so a person whose computers hold 17 or more kinds between them could not
-- publish: the total broke the old 16-card CHECK. Looser only: every existing row already satisfies the new limit.
-- The old CHECK came from ADD COLUMN in 002 with a generated name; find it by its definition rather than guess.
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'leaderboard_entries'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%jsonb_array_length(cards)%'
  LOOP
    EXECUTE format('ALTER TABLE leaderboard_entries DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE leaderboard_entries ADD CONSTRAINT leaderboard_entries_cards_check
  CHECK (cards IS NULL OR (jsonb_typeof(cards) = 'array' AND jsonb_array_length(cards) <= 32));
