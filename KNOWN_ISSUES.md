   # Known Issues

Issues spotted during Phase 0 analysis that are intentionally left unchanged for now so you can decide how to handle them later.

## Security & Database Rules
1. **`report_water` has no Karachi bounding-box check**
   Unlike `report_alert`, `public.report_water(p_event, p_lng, p_lat)` in `supabase.sql` does not verify `p_lat between 24.4 and 25.5` and `p_lng between 66.5 and 67.6`. Someone could log water events outside Karachi and earn up to 6 points per day.
2. **Reporters can self-confirm their own alert to keep it fresh**
   In `cast_vote`, when `p_type = 'still_there'` and `voter_id = reporter_id`, the database skips awarding points, **but** it still updates `last_confirmed_at = now()` and `base_strength = 1.0` (once per hour). A reporter can keep their own alert at 100% freshness indefinitely.
3. **Photo upload bucket has no size or MIME-type restriction**
   The `alert-photos` Storage policy checks only folder ownership (`auth.uid()`). It does not restrict file size or MIME type at the bucket level, and it uses the user's UUID directly in the public object URL path (`${me}/${Date.now()}.jpg`).
4. **EXIF stripping happens only in the browser**
   `shrink()` re-encodes images on a `<canvas>` client-side to strip GPS metadata. A direct API upload to Storage could bypass this.
5. **`cast_vote('fixed')` points go only to the closing voter**
   Only the 2nd distinct user who votes `'fixed'` receives +1 point; the 1st `'fixed'` voter gets 0 points.

## App-Only State & Minor Bugs
6. **Badges, weekly quest, block leaderboard, and Salam form are `localStorage`-only**
   Only `profiles.display_name` and `profiles.points` are stored in Supabase. Badges (`Paani Watcher`, `Khadda Spotter`, `Night Light Guardian`), quest count (`0/3`), the user's block name, and `Send salam` messages stay in `localStorage` only. The leaderboard compares the user against hardcoded sample blocks (`Block 3`, `Block C`, `Gali 4 area`).
7. **Alert list sort order**
   `drawList()` sorts by `p.freshness - q.freshness` (ascending), showing the oldest/most-faded alerts at the top.
8. **`README.md` limits are outdated**
   `README.md` still says `30 m` duplicate check and `3 reports per 10 minutes`, while `supabase.sql` enforces `25 m` and `5 reports per hour`.
9. **Live keys committed in `config.js`**
   `config.js` currently has a Supabase URL and publishable key committed (public by design, safe with RLS). Clear both values to run in offline demo mode.
