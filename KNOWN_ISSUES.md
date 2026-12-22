# Known Issues

Issues spotted during project audits, with resolved items marked.

## Security & Database Rules
1. **~~`report_water` has no Karachi bounding-box check~~ (Fixed 2026-12-22)**
   Fixed in `migrations/07_security_fixes.sql` and consolidated `supabase.sql`: `public.report_water` rejects coordinates outside `p_lat between 24.4 and 25.5` and `p_lng between 66.5 and 67.6` with `'That spot is outside Karachi'`.
2. **~~Reporters can self-confirm their own alert to keep it fresh~~ (Fixed 2026-12-22)**
   Fixed in `migrations/07_security_fixes.sql` and consolidated `supabase.sql`: `public.cast_vote` raises `'You cannot confirm your own alert'` when `p_type = 'still_there'` and `v_alert.reporter_id = auth.uid()`, without updating `last_confirmed_at`, `base_strength`, or points.
3. **Storage size and file type limits are set in the Supabase dashboard, not in SQL**
   The `alert-photos` Storage policy checks folder ownership (`auth.uid()`), and `report_alert` validates `p_photo` (`<uid>/...jpg`, max 120 chars, safe chars). Storage size and file type limits are set in the Supabase dashboard, not in SQL.
4. **EXIF stripping happens only in the browser**
   `shrink()` re-encodes images on a `<canvas>` client-side to strip GPS metadata. A direct API upload to Storage could bypass this.
5. **`cast_vote('fixed')` points go only to the closing voter**
   Only the 2nd distinct user who votes `'fixed'` receives +1 point; the 1st `'fixed'` voter gets 0 points.

## App-Only State & Minor Bugs
6. **Block leaderboard and Salam form are `localStorage`-only**
   Badges, weekly quest, and participation counts now come from the database via `get_my_stats()` (Task 8). Only the block leaderboard (which compares the user against sample blocks `Block 3`, `Block C`, `Gali 4 area`) and `Send salam` messages stay in `localStorage`.
7. **Alert list sort order**
   `drawList()` sorts by `p.freshness - q.freshness` (ascending), showing the oldest/most-faded alerts at the top.
8. **~~`README.md` limits are outdated~~ (Fixed 2026-12-22)**
   `README.md` now matches `supabase.sql` (`25 m` duplicate check, `5 reports per hour`, Karachi bounds on water logs, and updated feature/limitation notes).
9. **Live keys committed in `config.js`**
   `config.js` currently has a Supabase URL and publishable key committed (public by design, safe with RLS). Clear both values to run in offline demo mode.
