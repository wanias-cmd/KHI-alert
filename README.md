<p align="center">
  <img src="logo.png" alt="KHI Alert logo" width="220">
</p>

<h1 align="center">KHI Alert</h1>

<p align="center">
  <b>Live street updates for Karachi.</b><br>
  Neighbours report what is happening in their lanes. Neighbours confirm it. Old reports fade away.
</p>

<p align="center">
  <a href="https://YOUR-NAME.github.io/KHI-alert/">Live site</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#trust-rules">Trust rules</a> ·

</p>

---

## Contents

1. [About](#about)
2. [Features](#features)
3. [How it works](#how-it-works)
4. [Trust rules](#trust-rules)
5. [Tech stack](#tech-stack)
6. [Getting started](#getting-started)
7. [Project structure](#project-structure)
8. [Database](#database)
9. [Security](#security)
10. [Testing checklist](#testing-checklist)
11. [Deployment](#deployment)
12. [Team](#team)
13. [AI disclosure](#ai-disclosure)
14. [Credits](#credits)

---

## About

KHI Alert is a phone-friendly live map for Karachi. Residents share what is happening in their lanes: no water, overflowing gutters, broken roads, open manholes, power cuts, fallen wires and more. Other neighbours confirm each report, so the map shows what is true right now, not what was true last month.

Reports that nobody confirms fade and then disappear. The rules that keep the map honest live in the database, not in the browser, so they cannot be skipped by editing the page.

The app is plain HTML, CSS and JavaScript. There is no framework and no build step. It runs on GitHub Pages, with Supabase as the backend.

## Features

**Map and reports**

- Live map (OpenStreetMap tiles through MapLibre GL) with real Karachi coordinates and a "find me" button
- Anyone can browse the map without an account
- Report by road address: type a street, press **Find on map**, choose one of up to 5 results, then drag the pin to fine-tune. **Use my location** is the fallback
- Locations outside Karachi are rejected, both in the browser and in the database
- 9 built-in problem types, each with an inline SVG icon. Logged-in users can add a new problem type, and it then appears in the dropdown for everyone
- Optional photo and short note. Photos are re-encoded in the browser, which strips hidden GPS data
- Each alert card shows the address and who reported it

**Community**

- Confirm ("Still there"), close ("Fixed") or flag an alert. Each action needs an account
- Live updates for everyone through Supabase Realtime
- **Paani Aaya / Paani Gaya**: log when water starts and stops in your gali. After enough logs, the app shows the usual arrival time nearby
- **Mohalla Scout**: points, levels, badges and a weekly quest
- Personal dashboard: reports, confirmations, fixes helped, water logs, active alerts and earned badges
- Block leaderboard: choose a block name and your points count towards your block
- Contact form: "Send salam" sends a message to the team

**Complaint file**

- Pick a problem type and generate a ready-to-send letter to the responsible agency (KWSC, SSWMB, K-Electric or the town committee)
- Includes map links, times, confirmation counts and photo links
- Copy, print or share on WhatsApp

**Accounts and language**

- Sign up and log in with email and password, plus a public display name
- English, Roman Urdu and Urdu
- No emojis anywhere. All icons are inline SVG

## How it works

```mermaid
flowchart LR
  A[Browser<br/>index.html, app.js] -->|read| V[alerts_live view]
  A -->|RPC calls| F[Database functions<br/>trust rules]
  A -->|photos| S[Storage: alert-photos]
  F --> T[(Postgres tables<br/>Row Level Security)]
  V --> T
  T -->|Realtime| A
  A -->|address search| N[Nominatim]
```

1. **Reading.** The map and list read the `alerts_live` view. It returns only active, recent alerts, together with a freshness score. Anyone can read it.
2. **Writing.** Every action (report, confirm, fix, flag, water log, new problem type, block name, contact message) goes through a database function. The functions check login, distance, limits and bounds. The tables themselves cannot be written to directly.
3. **Live updates.** Supabase Realtime tells every open browser when an alert changes, and the app also refreshes every 60 seconds.

### Freshness

```
freshness = base_strength x 0.5 ^ (hours since last confirmation / lifespan of the problem type)
```

Freshness halves every lifespan. A flood or power cut has a lifespan of 4 hours. A manhole, road or streetlight problem has a lifespan of 7 days. A confirmation resets the clock and brings the strength back to 1.0. Alerts that nobody has confirmed for 24 hours drop off the map.

### Points, levels and badges

| Action | Points |
| --- | --- |
| Someone confirms your alert | +2 for you |
| You confirm someone else's alert | +1 |
| You are the second person to mark an alert Fixed, which closes it | +1 |
| You log Paani Aaya or Paani Gaya | +1 (up to 6 a day) |

| Level | Points needed |
| --- | --- |
| New Neighbour | 0 |
| Gali Guide | 20 |
| Block Captain | 75 |
| City Hero | 200 |

| Badge | How to earn it |
| --- | --- |
| Paani Watcher | Log water 3 times |
| Khadda Spotter | Report 3 alerts |
| Night Light Guardian | Report 1 streetlight problem |

**Weekly quest:** confirm 3 alerts that you did not report yourself, within 7 days. Never approach danger to do it.

### Block leaderboard

Choose a block name (3 to 30 characters). The leaderboard adds up the points of everyone who chose the same name, ignoring capital letters and extra spaces, and shows the top 10 blocks. A block appears only once at least 2 people have joined it, so a single person is never exposed. The leaderboard shows no names or emails.

## Trust rules

These are enforced in the database. They cannot be bypassed from the browser.

| Rule | Value |
| --- | --- |
| Distance needed to confirm an alert | 100 m (setting `confirm_radius_m`) |
| Confirm your own alert | Not allowed |
| Confirmations per person per alert | 1 per hour |
| "Fixed" closes an alert | Only when 2 different people say so within 24 hours |
| Flags that hide an alert | 3, from 3 different people |
| Duplicate alerts of the same type | Blocked within 25 m of an active one |
| Reports per user | 5 per hour |
| Water logs per user | 6 per day |
| New problem types per user | 3 per day |
| Contact messages per user | 3 per 24 hours |
| Allowed area for reports and water logs | Karachi (latitude 24.4 to 25.5, longitude 66.5 to 67.6) |
| Photo upload | Own folder only, JPEG, up to 2 MB |

## Tech stack

| Part | Technology |
| --- | --- |
| Front end | HTML, CSS, JavaScript (no framework, no build step) |
| Map | MapLibre GL with OpenStreetMap tiles |
| Backend | Supabase: Postgres with PostGIS, Auth, Realtime, Storage, Row Level Security |
| Address search | OpenStreetMap Nominatim |
| Hosting | GitHub Pages |

## Getting started

### Option 1: demo mode (no setup)

1. Clone the repository and open the folder in VS Code.
2. Install the **Live Server** extension. Right-click `index.html` and choose **Open with Live Server**.
3. Leave `url` and `key` in `config.js` empty. The app runs in demo mode with sample alerts, and everything is kept in your browser.

### Option 2: connect your own Supabase project

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste all of `supabase.sql` and press **Run**. It is safe to run twice. Then run `seed.sql` for demo alerts.
   If you already have an older database, run the files in `migrations/` in numeric order instead.
3. **Authentication, Sign In / Providers:** keep **Email** enabled. Turn **Confirm email** off while testing, and on before you share the site publicly.
4. **Authentication, URL Configuration:** set **Site URL** to your GitHub Pages address, for example `https://YOUR-NAME.github.io/KHI-alert/`. Add that address and your Live Server address (for example `http://127.0.0.1:5500`) to **Redirect URLs**.
5. Turn **Anonymous sign-ins** off. The app no longer uses them.
6. **Project Settings, API:** copy the **Project URL** and the **anon (publishable) key** into `config.js`.
7. Reload the page. The status line under the title shows a green "Live" dot.

The publishable key is public by design. It is safe because Row Level Security protects the data. **Never put a `service_role` key in this project.**

### Testing from home

The 100 m confirm radius stops you from confirming alerts from your desk. For a demo, widen it, and set it back afterwards:

```sql
update app_settings set value = 100000 where key = 'confirm_radius_m';
-- afterwards:
update app_settings set value = 100 where key = 'confirm_radius_m';
```

## Project structure

```
KHI-alert/
  index.html           Page structure
  style.css            Design and layout
  app.js               App logic (map, reports, login, dashboard, leaderboard)
  i18n.js              Translations
  liquid.js            Button effect
  config.js            Supabase URL and publishable key
  game.html            Extra page
  logo.png             Logo
  favicon.svg          Browser tab icon, plus PNG versions
  supabase.sql         Complete database for a fresh project
  seed.sql             Demo alerts
  migrations/          Database changes in order, for existing projects
```

### Migrations

| File | What it does |
| --- | --- |
| `01_auth_profiles.sql` | Profile row for every new user, backfill, open water times |
| `02_alert_address.sql` | Address column and address in `report_alert` |
| `04_alert_types.sql` | Icons, agencies and user-added problem types |
| `05_reporter_name.sql` | Reporter name in `alerts_live` |
| `06_my_stats.sql` | Dashboard statistics and badges |
| `07_security_fixes.sql` | No self-confirming, Karachi bounds on water logs |
| `08_hardening.sql` | Photo path check, tighter function permissions |
| `09_final_fixes.sql` | Photo size and type limits, block leaderboard |
| `10_auto_expire_24h.sql` | Alerts drop off the map 24 hours after the last confirmation |
| `11_contact_messages.sql` | Contact messages saved to the database |

All migrations are safe to run twice.

## Database

**Tables:** `profiles`, `alert_types`, `alerts`, `votes`, `flags`, `water_events`, `app_settings`, `contact_messages`.

**View:** `alerts_live` (active alerts with freshness, confirmation count, address and reporter name).

**Functions:** `handle_new_user`, `report_alert`, `cast_vote`, `flag_alert`, `report_water`, `water_usual`, `add_alert_type`, `get_my_stats`, `set_my_block`, `get_block_leaderboard`, `send_contact_message`.

**Storage:** public bucket `alert-photos`. Each user can upload only into their own folder.

## Security

- Row Level Security is on for every table. Tables have no direct write policies, so all changes go through functions.
- Every function that changes data checks `auth.uid()`, uses a fixed `search_path`, and is open to logged-in users only. Only `water_usual`, the leaderboard and the `alerts_live` view are open to visitors.
- Users cannot edit their own points.
- User text is shown with `textContent` or an escaping helper, never as raw HTML. Photo links are checked before use.
- The photo path is validated in the database: own folder, `.jpg`, safe characters, at most 120 characters.
- Contact messages cannot be read through the API. The team reads them in the Supabase Table Editor.
- Display names are public. Sign-up asks people not to use their full name.

## Testing checklist

Use two accounts in two browsers, for example a normal window and a private window.

1. Open the site logged out. The map loads and the header shows **Log in**.
2. Try to post, confirm, flag or log water while logged out. The login window opens each time.
3. Sign up as User A and User B. The header shows each name and points.
4. User A reports an alert by address. It appears in User B's browser without a reload.
5. User B confirms it. User B gets +1 point and User A gets +2.
6. User A tries to confirm their own alert. It is refused.
7. Both users press Fixed. The alert closes only after the second person.
8. Tap Paani Aaya and Paani Gaya. The header points go up each time.
9. Add a new problem type as User A. User B sees it after reloading.
10. Open the dashboard. The numbers match what you did, and badges unlock.
11. Join the same block name with both users. The leaderboard shows the combined points.
12. Send a message from the contact form, then read it in the Supabase Table Editor.

## Deployment

1. Push the project to a GitHub repository.
2. **Settings, Pages:** choose the branch and the root folder.
3. Add the GitHub Pages address to **Site URL** and **Redirect URLs** in Supabase.
4. Before you share the link: **Confirm email** on, **Anonymous sign-ins** off, and `confirm_radius_m` back at `100`.
5. Open the live link on a phone, logged out and logged in.

## Known limitations

- Photo metadata is stripped in the browser only. Stripping it on the server would need an Edge Function
- Block names are chosen by users, so anyone can join any block name
- Only the second person who marks an alert Fixed gets a point (intended, so unclosed alerts cannot be farmed)
- Contact messages are read in the Supabase dashboard, not inside the app
- Address search uses the free public Nominatim service: one request per button press, no search-as-you-type


## Team

| Name | Role | What they built |
| --- | --- | --- |
| Wania Sheeba | Map and reporting | Map, report a problem, first draft of the project |
| Izmah Zakai | Accounts and community features | Login, dashboard, leaderboard, fixes |
| Irza Mudasir | Design | UI, UX, navbar, Logo Design |
| Maira Khan | Testing | Testing |

## AI disclosure

AI tools (Claude by Anthropic, and Antigravity) helped write and structure parts of this code. The design, the rules and all testing were reviewed by the team.

## Credits

- Map data from [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
- Address search by [Nominatim](https://nominatim.org/)
- Maps drawn with [MapLibre GL JS](https://maplibre.org/)
- Backend by [Supabase](https://supabase.com)
