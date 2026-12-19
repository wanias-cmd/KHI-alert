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

## Run locally
1. Clone the repo and open the folder in VS Code.
2. Install the "Live Server" extension, right-click `index.html`, choose "Open with Live Server".
3. With no keys in `config.js` it runs in demo mode (data stays in your browser).

## Connect the live database
1. Create a free project at supabase.com.
2. SQL Editor: paste everything from `supabase.sql` and press Run.
3. Project Settings > API: copy the Project URL and the anon public key into `config.js`.
4. Reload. The page header line shows a green "Live" status.

## Files
`index.html` page structure · `style.css` design · `app.js` logic and data layer · `liquid.js` button effect · `config.js` Supabase keys · `supabase.sql` database

## Team
Add names and what each person built here.

## AI disclosure
AI tools (Claude by Anthropic) helped write and structure parts of this code.
