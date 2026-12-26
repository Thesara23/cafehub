-- Stop safely if existing accounts would collide. Never merge or delete accounts.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "User" GROUP BY lower(btrim("email")) HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Email normalization conflicts require owner review; no accounts were changed.';
  END IF;
END $$;

UPDATE "User" SET "email" = lower(btrim("email")) WHERE "email" <> lower(btrim("email"));
CREATE UNIQUE INDEX "User_email_lower_key" ON "User" (lower("email"));
