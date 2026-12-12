# AutoGVoice Studio

A polished desktop app for running personalized SMS campaigns through **Google Voice** — import leads, write messages with personalization and spintax, send with human-like pacing, and track replies and reply rates.

> Built on top of the original [Auto-Gvoice](https://github.com/ourarash/autogvoice) automation script, reimagined as a full campaign dashboard.

## Highlights

- **Dashboard** — total leads, messages sent, replies, reply rate, activity chart, delivery breakdown and a live sending console.
- **Leads** — import CSV / TSV / TXT / JSON with automatic column detection and a preview, including listing exports such as Zillow open houses (agent name/number, address, city, broker, open house, ZIP, URL). Phone numbers are optional; add leads manually, search, tag, filter, paginate, bulk-select and export.
- **Composer** — a 3-step campaign wizard with an audience picker, message templates, live SMS preview, `{{tokens}}`, spintax `{a|b|c}`, signature and sending pace.
- **Campaigns** — start, pause, resume and stop campaigns; track per-recipient status and retry failures.
- **Analytics** — sends vs. replies over 7/30/90 days, reply rate by campaign, outcome mix, average reply time and a full campaign table.
- **Activity** — a chronological timeline of imports, campaign runs, replies and cleanups.
- **Settings** — Google Voice connection, headless or visible Chrome, simulation mode, sending delays, daily limit, business-hours window and data tools.

## Quick start (from source)

```bash
npm install
npm run dev        # Vite + Electron with hot reload
```

To build the production renderer and run it in Electron:

```bash
npm run build:renderer
npm start
```

## Build the Windows `.exe`

```bash
npm run build:exe
```

The portable executable is written to `release/AutoGVoice-Studio-1.1.1.exe`. Double-click it to launch — no installer required.

## Sending modes

The app ships in **Simulation mode** so you can test the full flow (and populate your analytics) without texting anyone.

- **Simulation** — campaigns run end-to-end with no real SMS.
- **Live** — drives Google Voice through Selenium. Chrome runs **headless** by default, so sending happens in the background with no browser window.

### Going live

1. Turn **Simulation mode** off in **Settings**.
2. Add your Google account email and (optionally) password.
3. Click **Launch** on a campaign. Chrome starts with a dedicated profile — headless unless you turn off **Run Chrome headless**.
4. If Google asks for verification / 2FA, the app automatically opens a visible Chrome window for that one step, then switches back to headless once you reach Google Voice.
5. Keep the audience small for your first live run and tune the delays.

Sign-in persists in the app's Chrome profile, so you usually only have to do this once. If your Google account starts asking for verification again, turn off **Run Chrome headless**, finish the sign-in in the visible window, then turn it back on.

## Personalization

Use these tokens in any message:

| Token | Value |
| --- | --- |
| `{{first_name}}` | Lead's first name |
| `{{last_name}}` | Last name |
| `{{name}}` | Full name |
| `{{company}}` | Company / brokerage |
| `{{broker}}` | Broker / listing office |
| `{{phone}}` / `{{email}}` | Contact details |
| `{{address}}` / `{{city}}` / `{{state}}` / `{{zip}}` | Listing address |
| `{{open_house}}` | Open-house time |
| `{{url}}` | Listing URL |
| `{{sender_name}}` | Your name (Settings) |
| `{{signature}}` | Your signature |

**Spintax** picks a random option per recipient to keep messages unique:

```
{Hey|Hi|Hello} {{first_name}}, {quick question|one quick thing}…
```

## Importing leads

The importer recognises common contact columns plus listing-scraper exports. For example, a Zillow open-house CSV with these headers imports every row:

```
Agent Name, Agent Number, Address, City, Broker Name, Open House, Zip Code, URL
```

Business exports such as Google Maps scrapers (`company`, `phone`, `phone_display`, `category`, `city`, `website`, `title`, …) are also supported. Scraper metadata columns that merely mention “mobile” or “business” no longer steal the real phone/company mapping, and `title` is used as the business name.

Recognised headers include `name` / `agent_name`, `title` / `business_name`, `first_name`, `last_name`, `phone` / `mobile` / `phone_unformatted` / `agent_number`, `email`, `company` / `broker_name`, `address`, `city`, `state`, `zip` / `zip_code`, `open_house`, `url` / `website` / `listing_url`, `category` / `tags` and `notes`.

> Zillow open-house exports often contain an empty `Agent Number` column — the listing data simply doesn’t include agent phones. Those rows still import with their address and listing details, but need a number added before they can be texted.

- Rows without a phone number still import as long as they have an email, address or listing URL.
- Listing details are preserved, and open-house rows are tagged `open-house`.
- Phone-less leads are clearly marked and can't be added to a campaign until you add a number (edit the lead from **Leads**).
- Duplicate detection falls back to email, listing URL or address when no phone is present.

## Reply tracking

Replies can be marked manually per recipient from the campaign detail view. In Simulation mode you can also generate realistic sample replies to explore the analytics.

## Data & privacy

All data is stored locally on your machine in Electron's user-data folder (open it from **Settings → Data & storage**). Credentials never leave your device. Use the danger-zone controls to clear leads, campaigns or the whole workspace.

## Notes & limitations

- Google Voice automation relies on the current web UI; selector or login changes on Google's side can require updates.
- Automated Google sign-in can be blocked (especially with 2FA). Completing login manually in the opened Chrome window is the most reliable path.
- Use responsibly and only message people who have consented to hear from you.

## Tech stack

Electron · React · Vite · Tailwind CSS · Recharts · Selenium WebDriver · lucide-react

## License

MIT. Based on [ourarash/autogvoice](https://github.com/ourarash/autogvoice).
