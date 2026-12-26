-- Bookings and fee accounts were written with both "2026/27" and "2026/2027"
-- for the same year. Convert the short spelling to the long one, so a fee
-- account and a booking for one year match each other and room_prices.

UPDATE "bookings"
SET "academicYear" = left("academicYear", 5) || (left("academicYear", 4)::int + 1)
WHERE "academicYear" ~ '^[0-9]{4}/[0-9]{2}$'
  AND right("academicYear", 2) = right((left("academicYear", 4)::int + 1)::text, 2);

-- A student has one account per year, so skip any row whose long spelling
-- already exists rather than fail the migration.
UPDATE "fee_accounts" AS a
SET "academicYear" = left(a."academicYear", 5) || (left(a."academicYear", 4)::int + 1)
WHERE a."academicYear" ~ '^[0-9]{4}/[0-9]{2}$'
  AND right(a."academicYear", 2) = right((left(a."academicYear", 4)::int + 1)::text, 2)
  AND NOT EXISTS (
    SELECT 1 FROM "fee_accounts" AS b
    WHERE b."userId" = a."userId"
      AND b."academicYear" = left(a."academicYear", 5) || (left(a."academicYear", 4)::int + 1)
  );
