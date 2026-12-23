# Known Issues

Issues spotted during project audits, with resolved items marked.

## Security & Database Rules
1. **~~`report_water` has no Karachi bounding-box check~~ (Fixed 2026-12-22)**
   Fixed in `migrations/07_security_fixes.sql` and `supabase.sql`: `public.report_water` rejects coordinates outside `p_lat between 24.4 and 25.5` and `p_lng between 66.5 and 67.6`.
2. **~~Reporters can self-confirm their own alert to keep it fresh~~ (Fixed 2026-12-22)**
   Fixed in `migrations/07_security_fixes.sql` and `supabase.sql`: `public.cast_vote` blocks self-confirmation on `'still_there'`.
3. **~~Storage bucket has no file size or MIME-type limit in SQL~~ (Fixed 2026-12-23)**
   Fixed in `migrations/09_final_fixes.sql` and `supabase.sql`: `storage.buckets` sets `file_size_limit = 2097152` (2 MB) and `allowed_mime_types = array['image/jpeg']` on `alert-photos`, and browser `shrink()` retries at lower quality if needed.
4. **EXIF stripping happens only in the browser (accepted limitation)**
   `shrink()` re-encodes photos as JPEG on a `<canvas>` client-side to strip GPS metadata. Server-side EXIF stripping would require a Supabase Edge Function.
5. **`cast_vote('fixed')` points go only to the closing voter (intended behavior)**
   Only the 2nd distinct user who votes `'fixed'` receives +1 point; this prevents two users from farming points on the first tap and rewards the neighbour who verifies and closes the resolved alert.

## App-Only State & Minor Bugs
6. **~~Block leaderboard~~ (Fixed 2026-12-23) and ~~Contact form~~ (Fixed 2026-12-23)**
   Block leaderboard reads real aggregated block points from the database (`get_block_leaderboard`). Contact form sends messages to `public.contact_messages` via `send_contact_message()` (readable in the Supabase Table Editor).
7. **~~Alert list sort order~~ (Fixed 2026-12-23)**
   `drawList()` now sorts by `freshness` descending (freshest alerts first).
8. **~~`README.md` limits are outdated~~ (Fixed 2026-12-22)**
   `README.md` matches the database rules and current limitations.
9. **Publishable key in `config.js` (by design)**
   The publishable (`anon`) key in `config.js` is public by design and safe with Row Level Security. Never put a `service_role` key in the project.
