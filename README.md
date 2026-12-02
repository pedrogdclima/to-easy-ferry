# TO Easy Ferry

An unofficial Progressive Web App for Toronto Island Ferry users. Check the schedule, see the next departure countdown, and receive real-time service alerts — without signing up for the City's mailing list.

## What the app does

- **Next departures** — live countdown to the next ferry for each of the three routes, in either direction
- **Full schedule** — complete timetable for Ward's Island, Hanlan's Point, and Centre Island
- **Service alerts** — real-time disruption notices parsed from the City of Toronto's ferry mailing list and displayed in-app automatically
- **Fare & terminal info** — current fares, ticket purchasing link, TTC access, and terminal hours
- **PWA** — installable on iOS and Android, works offline using the last-fetched schedule and alerts

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Vanilla HTML / CSS / JavaScript (no framework) |
| Backend | Node.js + Express v5 |
| Alert parsing | Anthropic API (`claude-opus-4-8`) |
| Inbound email | Resend (inbound webhook) |
| Persistence | Flat-file JSON (`data/alerts.json`) |
| Offline | Service worker with network-first caching |

## Project structure

```
to-easy-ferry/
├── app.js                  # Express server — API routes, webhook handler, admin routes
├── lib/
│   ├── alerts-store.js     # Read/write alerts.json, filter expired entries
│   ├── email-parser.js     # Claude API call — extracts structured alert data from email
│   └── admin-auth.js       # Passcode auth middleware and cookie utilities
├── data/
│   └── alerts.json         # Persisted alerts (gitignored, created on first write)
├── views/
│   └── admin/
│       ├── index.html      # Admin dashboard — view, add, edit, delete alerts
│       └── login.html      # Passcode login form
├── public/
│   ├── index.html
│   ├── css/styles.css
│   ├── js/
│   │   ├── app.js          # Frontend logic — tabs, countdowns, alert polling
│   │   └── schedule-data.js # Schedule times and route definitions
│   ├── icons/              # App icons (SVG + PNG)
│   ├── manifest.json       # PWA manifest
│   └── sw.js               # Service worker
└── .env.example
```

## How service alerts work

1. The City of Toronto sends disruption notices to its ferry mailing list
2. A dedicated email address (hosted on Resend) is subscribed to that list
3. Resend forwards each inbound email to `POST /api/inbound-email` as a webhook
4. The server calls the Claude API to extract structured data (`type`, `title`, `message`, `expiresAt`) from the raw email body
5. The alert is saved to `data/alerts.json` and served via `GET /api/alerts`
6. The frontend polls `/api/alerts` every 60 seconds and updates the display without a page reload

## Admin page

A minimal dashboard at `/admin` for managing alerts manually — useful for correcting Claude's output, adding alerts proactively, or removing stale ones.

- View all alerts in `alerts.json`, including expired ones
- Add, edit, and delete alerts
- Protected by a passcode stored in `ADMIN_PASSCODE`; not linked from the public app

The admin page and its API routes (`/api/admin/*`) are excluded from the service worker cache and always require a live server connection.

**To access:** visit `http://your-server/admin` and enter the passcode set in `.env`.

Authentication uses a stateless HMAC cookie derived from `ADMIN_PASSCODE`. Changing the passcode and restarting the server invalidates all existing sessions.

## Getting started

### Prerequisites

- Node.js 22+
- npm
- An [Anthropic API key](https://console.anthropic.com/)
- A [Resend](https://resend.com) account with a verified domain and inbound routing configured (optional — alerts still work without it, the webhook just won't receive emails)

### Install dependencies

```bash
npm install
```

### Configure environment

```bash
cp .env.example .env
```

Fill in `.env`:

```ini
ANTHROPIC_API_KEY=sk-ant-...
RESEND_WEBHOOK_SECRET=whsec_...   # from Resend → Webhooks → Signing secret
ADMIN_PASSCODE=choose-a-strong-passcode
PORT=3030                          # optional, defaults to 3030
```

Leave `RESEND_WEBHOOK_SECRET` commented out during local development — the server will skip signature verification and log a warning.

### Run

```bash
npm start          # production
npm run dev        # development (auto-restarts on file changes)
```

Open [http://localhost:3030](http://localhost:3030).  
Admin dashboard: [http://localhost:3030/admin](http://localhost:3030/admin).

### Inject a test alert (dev only)

```bash
curl -X POST http://localhost:3030/api/test-alert \
  -H "Content-Type: application/json" \
  -d '{"type":"warning","title":"Reduced Service — Centre Island","message":"Due to high winds, Centre Island ferry is running on a reduced schedule."}'
```

This endpoint bypasses Claude and writes directly to the store. It is disabled when `NODE_ENV=production`.

### Test the full Claude pipeline

```bash
curl -X POST http://localhost:3030/api/inbound-email \
  -H "Content-Type: application/json" \
  -d '{"data":{"subject":"Toronto Island Ferry Service Update","text":"The following scheduled ferry trip on Thursday, December 3, will be cancelled: 10:30am to Wards. We apologize for the inconvenience.\n\nParks, Forestry & Recreation, City of Toronto"}}'
```

## Notes

- Schedule times are based on the City of Toronto's published timetable. Verify current times at [toronto.ca](https://www.toronto.ca/explore-enjoy/parks-recreation/toronto-island-park/toronto-island-ferry-service/).
- Hanlan's Point and Centre Island are seasonal routes (approximately mid-April to mid-October).
- This is an unofficial app and is not affiliated with the City of Toronto.
