# KHI Alert: Live Street Updates for Karachi

A phone-friendly live map where Karachi residents share what is happening in their lanes: water supply, overflowing gutters, broken roads, power cuts and more. Neighbours confirm each report. Unconfirmed alerts fade away, so the map stays fresh.

## Features
- Live map (OpenStreetMap tiles via MapLibre GL) with real Karachi coordinates and "find me" button
- Report 8 kinds of alerts; neighbours confirm, close ("Fixed") or flag them
- Alerts fade using time since last confirmation and a lifespan per problem type
- Live updates for everyone through Supabase Realtime
- Paani Aaya? water timing log per gali
- Mohalla Scout points, levels, badges, weekly quest and block leaderboard
- Complaint file generator (KWSC, SSWMB, K-Electric, town committee) with map links, Copy and WhatsApp share
- Abuse limits: duplicate-pin check (30 m), 3 reports per 10 minutes, flag button (hidden after 3 flags)

## Tech
HTML, CSS, JavaScript, MapLibre GL, Supabase (Postgres + Realtime + Row Level Security), GitHub Pages.

## Trust rules (enforced in the database, not the app)
- Only people within 100 m of an alert can confirm it
- "Fixed" closes an alert only when two different people say so
- Duplicate alerts within 25 m are blocked; max 5 reports per hour
- Three flags from different people hide an alert
- Freshness halves every lifespan without confirmation (flood 4 h, manhole 7 days)
- Photos are re-encoded in the browser, which strips hidden GPS data

## Run locally
1. Clone the repo and open the folder in VS Code.
2. Install the "Live Server" extension, right-click `index.html`, choose "Open with Live Server".
3. With no keys in `config.js` it runs in demo mode (data stays in your browser).

## Connect the live database
1. Create a free project at supabase.com.
2. Authentication > Sign In / Providers: turn on **Anonymous** sign-ins.
3. SQL Editor: paste everything from `supabase.sql` and press Run, then run `seed.sql` for demo alerts.
4. Project Settings > API: copy the Project URL and the anon public key into `config.js`.
5. Reload. The line under the title shows a green "Live" status.
6. For a demo from home: `update app_settings set value = 100000 where key = 'confirm_radius_m';` (set back to 100 afterwards).

## Files
`index.html` page structure · `style.css` design · `app.js` logic · `liquid.js` button effect · `config.js` Supabase keys · `supabase.sql` database and rules · `seed.sql` demo alerts

## Team
Add names and what each person built here.

## AI disclosure
AI tools (Claude by Anthropic) helped write and structure parts of this code.
