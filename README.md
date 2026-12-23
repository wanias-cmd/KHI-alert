# KHI Alert: Live Street Updates for Karachi

A phone-friendly live map where Karachi residents share what is happening in their lanes: water supply, overflowing gutters, broken roads, power cuts and more. Neighbours confirm each report. Unconfirmed alerts fade away, so the map stays fresh.

## Features

- Live map (OpenStreetMap tiles via MapLibre GL) with real Karachi coordinates and a "find me" button
- Anyone can browse the map. Reporting, confirming, closing, flagging and logging water need an account
- Sign up and log in with email and password, with a public display name
- Report by road address: search a street, pick one of up to 5 results, then drag the pin to fine-tune. A "Use my location" button is the fallback. Locations outside Karachi are rejected
- 9 built-in problem types with icons, and users can add new problem types that then appear for everyone
- Neighbours confirm, close ("Fixed") or flag each alert. Each card shows who reported it
- Alerts fade using time since the last confirmation and a lifespan per problem type
- Live updates for everyone through Supabase Realtime
- Paani Aaya / Paani Gaya water timing log per gali
- Mohalla Scout: points, levels, badges and a weekly quest, plus a personal dashboard with your participation and earned badges
- Complaint file generator (KWSC, SSWMB, K-Electric, town committee) with map links, Copy, Print and WhatsApp share
- No emojis anywhere in the interface. Icons are inline SVG

## Tech

HTML, CSS, JavaScript, MapLibre GL, Supabase (Postgres, Auth, Realtime, Storage, Row Level Security), OpenStreetMap Nominatim for address search, GitHub Pages.

## Trust rules (enforced in the database, not the app)

- Only people within 100 m of an alert can confirm it
- "Fixed" closes an alert only when two different people say so
- Duplicate alerts of the same type within 25 m are blocked
- Maximum 5 reports per user per hour
- Three flags from different people hide an alert
- Reports must be inside Karachi
- Maximum 6 water taps per user per day
- Maximum 3 new problem types per user per day
- Freshness halves every lifespan without confirmation (flood 4 h, manhole 7 days)
- Photos are re-encoded in the browser, which strips hidden GPS data

## Run locally

1. Clone the repo and open the folder in VS Code.
2. Install the "Live Server" extension, right-click `index.html`, choose "Open with Live Server".
3. With no keys in `config.js` it runs in demo mode (data stays in your browser).

## Connect the live database

1. Create a free project at supabase.com.
2. SQL Editor: paste everything from `supabase.sql` and press Run, then run `seed.sql` for demo alerts. If your `supabase.sql` is the older version, also run the files in `migrations/` in numeric order.
3. Authentication, Sign In / Providers: keep **Email** enabled. Turn **Confirm email** off while testing and on before sharing the site publicly.
4. Authentication, URL Configuration: set **Site URL** to your GitHub Pages address (for example `https://YOUR-NAME.github.io/YOUR-REPO/`) and add it and your Live Server address (for example `http://127.0.0.1:5500`) to **Redirect URLs**.
5. Turn **Anonymous sign-ins** off once everything is tested. The app no longer needs them.
6. Project Settings, API: copy the Project URL and the anon (publishable) key into `config.js`. Never put a `service_role` key in the project.
7. Reload. The status line under the title shows a green "Live" dot.
8. For a demo from home: `update app_settings set value = 100000 where key = 'confirm_radius_m';` (set it back to `100` afterwards).

## Files

`index.html` page structure · `style.css` design · `app.js` logic · `liquid.js` button effect · `config.js` Supabase keys · `supabase.sql` database and rules · `seed.sql` demo alerts · `migrations/` database changes in order · `KNOWN_ISSUES.md` open problems

## Known limitations

- Contact messages go to the team's database table (`contact_messages`) and are read in the Supabase Table Editor
- Photo EXIF metadata is stripped in the browser only; server-side stripping would need an Edge Function
- Only the second user who marks an alert "Fixed" receives +1 point (intended behavior)
- Blocks appear on the leaderboard only once at least 2 members join the same block
- Address search uses the free public Nominatim service: one request per button press, no search-as-you-type. Map data is from OpenStreetMap contributors

See `KNOWN_ISSUES.md` for details.

## Team

Add names and what each person built here.

## AI disclosure

AI tools (Claude by Anthropic, and Antigravity) helped write and structure parts of this code.
