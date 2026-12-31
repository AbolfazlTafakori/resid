-- The green value was the platform-wide default of the previous UI. Existing
-- merchants keep their logo and copy while their old default accent moves to
-- the current TazhadPAY blue design. Deliberately leave explicit other colors
-- untouched.
UPDATE merchant_brands
SET accent_color = '#0055FF', updated_at = now()
WHERE lower(trim(accent_color)) = '#047857';
--> statement-breakpoint
ALTER TABLE merchant_brands
  ALTER COLUMN accent_color SET DEFAULT '#0055FF';
