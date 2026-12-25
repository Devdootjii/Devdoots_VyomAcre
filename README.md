# VyomAcre

**Rooftop leasing for India — listed, checked, and connected to the businesses that pay for it.**

<div align="center">

[![Live app](https://img.shields.io/badge/live-app-00E585?style=for-the-badge&logo=vercel&logoColor=white)](https://devdoots-vyom-acre-nine.vercel.app)
[![API docs](https://img.shields.io/badge/API-Swagger-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://devdoots-vyomacre-y0gr.onrender.com/docs)

![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?style=flat-square&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-336791?style=flat-square&logo=postgresql&logoColor=white)
![Cloudinary](https://img.shields.io/badge/Cloudinary-photos%20%26%20video-3448C5?style=flat-square&logo=cloudinary&logoColor=white)
![Built for](https://img.shields.io/badge/Build%20with%20AI-Code%20for%20Communities-00E585?style=flat-square)

</div>

<div align="center">
  <img src="assets/hero-banner.png" alt="VyomAcre — rooftop leasing for India" width="100%">
</div>

VyomAcre connects India's idle rooftops with the businesses that need them. An owner lists a
roof, we check it on satellite imagery, and solar developers send lease requests straight to the
owner's inbox — no broker, no site visit, no phone tag.

The whole loop runs in production today:

**signup → list a roof → upload photos + video → admin checks it → business requests → owner
accepts → contact unlocks → printable agreement → rent ledger, paid directly over UPI.**

---

## Watch it work

<div align="center">
  <img src="assets/demo.gif" alt="VyomAcre demo — landing page, income calculator, satellite map, owner dashboard and inbox" width="100%">
</div>

<sub>Twelve screens from the running app, about 17 seconds: landing → how it works → roof income
calculator → satellite map → rooftop marketplace → owner dashboard → owner inbox → admin →
agreement → settings → assistant → login. Full-quality MP4:
**[assets/demo.mp4](assets/demo.mp4)**.</sub>

---

## The gap

India has roughly **637 GW** of rooftop solar potential and about **23 GW** installed. Most of
that gap is not technology or money — it is that nobody knows which roofs exist, who owns them,
and whether a given roof is any good.

An owner with a spare roof has no practical way to reach the companies that would pay for it.
Deals happen through informal brokers, over phone calls, with no verification and no record of
anything.

| | Broker route | **VyomAcre** |
|---|---|---|
| Roof assessment | Agent site visit, 2–4 weeks | **Checked on satellite imagery, same day** |
| Cost to owner | Broker commission | **Zero — free forever** |
| Who finds you | Whoever the broker knows | **Every business on the map** |
| Trust in listing data | Verbal claims | **Checked on imagery + owner photos** |
| Request tracking | Phone calls and hope | **Live status: request → accepted → leased** |
| The deal itself | A handshake | **Printable agreement + month-by-month rent ledger** |

---

## At a glance

| | Today |
|---|---|
| Roles | Owner · Business (seeker) · Admin |
| Verification | Manual: an admin traces the roof on satellite imagery and records the real area |
| Media | Photos and a short video per listing, uploaded straight to Cloudinary |
| Agreement | Printable lease agreement generated from the accepted deal |
| Rent | Month-by-month ledger, paid owner ↔ company over UPI — VyomAcre never holds money |
| Map | Leaflet + Esri satellite imagery, filters by type / area / verified |
| Assistant | Chat in Hindi and English — Groq, OpenRouter or Gemini, whichever key is set |
| API | 39 endpoints behind JWT auth, Swagger at `/docs` |
| Cost to a roof owner | ₹0 — listing, checking and receiving requests are free |

---

## How it works

<div align="center">
  <img src="assets/how-it-works.png" alt="How VyomAcre works: list, check, discover, accept" width="100%">
</div>

**1 · Owner lists the roof.** Pin drop on the map, roof type, area, photos and a short video.
Two minutes, no paperwork.

**2 · We check it.** An admin opens the roof on high-resolution satellite imagery, traces the
outline and records the usable area. It is compared with the area the owner declared and with
the photos they uploaded. Nothing is marked verified until that check is done — and a listing
cannot be verified without at least **2 photos and 1 video**.

**3 · Businesses discover it.** Solar developers filter the live map by roof type and size, then
send a lease request. The deal stays on-platform: no contact details are exposed until the owner
accepts.

**4 · Owner accepts and earns.** Accepting unlocks contact, moves the roof to leased, and
produces a printable agreement with the parties, the property, the rent and the duration. The
rent schedule is created from those terms and each month can be marked paid; the company pays
the owner directly from their own UPI app.

### Why the verification is manual

The project used Google Earth Engine (Sentinel-2) for this until December 2026 and removed it.
At **10 m per pixel**, one Sentinel pixel covers roughly 1,000 sq ft — it cannot measure a
1,200 sq ft roof. A human tracing the roof on Google Maps imagery is more accurate, costs
nothing, and can be defended when a developer asks how the number was produced.

Google's Solar API is the planned replacement once volume justifies a billing account: it
serves India at 0.25 m/pixel with 70,000 free calls a month.

---

## Who can do what

| Role | Can do | Cannot do |
|---|---|---|
| **Owner** | List roofs, upload photos/video, see verification status, accept/reject requests, print the agreement, manage the rent ledger, set a UPI id | See another owner's contact details, verify a listing |
| **Seeker (business)** | Browse verified roofs, send lease requests, track them, read the agreement, pay a month over UPI | See an owner's phone number before acceptance, edit the ledger |
| **Admin** | See every roof, verify with a measured area, flag, delete listings and accounts, list users and leases, issue a temporary password | Delete their own account |

Auth is JWT-based (bcrypt hashing, python-jose tokens) with role gates enforced server-side on
every route. Log in with email and password; Google sign-in is available for existing accounts,
and a new Google user finishes sign-up by adding the phone number every account needs.

### Signing in

<div align="center">
  <img src="assets/login.png" alt="VyomAcre login screen" width="100%">
</div>

<div align="center">
  <img src="assets/signup.png" alt="VyomAcre sign-up screen" width="100%">
</div>

One form for all three roles. The backend returns a JWT carrying the role, and the frontend
routes straight to the right dashboard: owner, business or admin. "Forgot password?" sends a
one-time reset link by email; the account settings page changes the password from inside the
app.

---

## Inside the product

### The live marketplace map

<div align="center">
  <img src="assets/marketplace-map.png" alt="VyomAcre live map with satellite imagery and rooftop pins" width="100%">
</div>

Every verified rooftop is a pin on Esri satellite imagery. Filter by roof type, minimum area and
verified-only, or flip to the dark base map for a street-level view. The right rail lists live
properties as you pan.

<details>
<summary><b>Dark base map</b></summary>

<div align="center">
  <img src="assets/marketplace-map-dark.png" alt="VyomAcre map, dark base layer" width="100%">
</div>

</details>

### What could your roof earn?

<div align="center">
  <img src="assets/roof-calculator.png" alt="Roof income calculator" width="100%">
</div>

A city-aware slider that turns square feet into rupees — roughly ₹2.5/sq ft/month, city-adjusted,
with a monthly figure beside the yearly one. It answers the only question an owner has before
signing up.

### Owner dashboard, inbox and the deal

<div align="center">
  <img src="assets/owner-dashboard.png" alt="Owner dashboard with verification and lease status" width="100%">
  <br><br>
  <img src="assets/owner-inbox.png" alt="Owner inbox with lease requests" width="100%">
</div>

Each listing carries its own state — **submitted → checked → leased** — and refreshes on its own.
Lease requests land in the inbox with the business name, roof type and area; accepting one
unlocks contact, moves the roof to leased and opens the agreement, with the rent ledger under it.

<div align="center">
  <img src="assets/agreement.png" alt="Printable lease agreement with the rent ledger below it" width="100%">
</div>

The agreement is a printable document — parties, the roof and its measured area, the rent and
duration, six clauses and a signature block. Under it sits the rent ledger: one row per month,
paid or due, with a **Pay via UPI** link that opens the payer's own UPI app.

### The business side

<div align="center">
  <img src="assets/seeker-marketplace.png" alt="Seeker marketplace with verified rooftops" width="100%">
</div>

A solar developer sees only verified, available rooftops — with the owner's photos and video —
sends a request in one click, and tracks every proposal from the same screen.

### Admin mission control

<div align="center">
  <img src="assets/admin-panel.png" alt="Admin panel listing every roof with declared and measured area" width="100%">
</div>

Every roof in one grid: owner, phone, type, declared area, measured area, coordinates, date and
status — plus **Open on satellite**, the box for the area you measured, and verify / flag /
delete.

<div align="center">
  <img src="assets/admin-users.png" alt="Admin users page: every account with counts, reset password and delete" width="100%">
  <br><br>
  <img src="assets/admin-leases.png" alt="Admin leases page: every lease request with roof and seeker" width="100%">
</div>

`/admin/users` lists every account with its counts, a reset-password button and a delete button;
`/admin/leases` lists every request with the roof and the person behind it.

### Listing, media and the assistant

<div align="center">
  <img src="assets/list-roof.png" alt="List your roof form with map pin picker" width="100%">
  <br><br>
  <img src="assets/ai-assistant.png" alt="Vyom Assistant chat" width="100%">
</div>

The owner form takes a roof type, address and a pin dropped on the map (or "detect my location"),
then photos and a short video — uploaded straight to Cloudinary with progress, previews and a
remove button. The assistant answers leasing questions in Hindi and English around the clock,
with quick-start chips for the three questions everyone asks first.

### Settings

<div align="center">
  <img src="assets/settings.png" alt="Account settings: change password and the owner's UPI id" width="100%">
</div>

Your name, email, phone and role; **change password** (needs the current one); and for owners the
**UPI id the rent should go to**.

---

## Stack

| Layer | What |
|---|---|
| Frontend | React 19, Vite, Tailwind, React Router 7, Leaflet + Esri imagery, Framer Motion, lucide icons |
| Backend | FastAPI, SQLAlchemy 2.0, Pydantic v2, JWT auth (bcrypt + python-jose) |
| Database | PostgreSQL (Neon in production) |
| Media | Cloudinary — direct upload from the browser with an unsigned preset |
| Email | SMTP (Gmail app password) for password-reset links |
| AI | Groq · OpenRouter · Gemini — whichever key is configured |
| Hosting | Vercel (frontend) · Render (backend) · Neon (database) |

---

## API

Base URL: `https://devdoots-vyomacre-y0gr.onrender.com` — interactive docs at `/docs`.

### Auth

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/signup`, `/api/auth/login` | public |
| POST | `/api/auth/google` | public — access token; existing accounts log in, new ones get a signup token |
| POST | `/api/auth/google/complete` | public — finishes Google sign-up with a phone number and role |
| GET | `/api/auth/capabilities` | public — which auth features this deployment has |
| GET | `/api/auth/me` | any signed-in user |
| POST | `/api/auth/change-password` | any signed-in user — needs the current password |
| POST | `/api/auth/forgot-password` | public — always answers the same, never reveals whether the email exists |
| POST | `/api/auth/reset-password` | public — one-time token, cleared on use |
| POST | `/api/auth/upi-id` | owner — where the rent should land |

### Roofs and media

| Method | Path | Who |
|---|---|---|
| GET | `/api/roofs`, `/api/roofs/verified`, `/api/roofs/{id}` | public |
| GET | `/api/roofs/owner/{phone}` | that owner (or admin) |
| POST | `/api/roofs/add` | owner |
| PATCH | `/api/roofs/{id}/verify` | admin — body `{ measured_area_sqft, note }`; refuses until the media minimum is met |
| PATCH | `/api/roofs/{id}/reject`, `/api/roofs/{id}/status` | admin |
| GET | `/api/roofs/media-config` | public — whether uploads are on, plus the limits |
| POST | `/api/roofs/{id}/media` | owner — attach an uploaded photo or video |
| DELETE | `/api/roofs/{id}/media/{media_id}` | owner |

### Leases, agreement, rent

| Method | Path | Who |
|---|---|---|
| POST | `/api/lease-requests` | seeker |
| GET | `/api/lease-requests/mine` | seeker |
| GET | `/api/lease-requests` | owner — incoming requests |
| PATCH | `/api/lease-requests/{id}` | owner — `{ status: "accepted" \| "rejected" }`, plus optional `monthly_rent`, `lease_months`, `start_date` |
| GET | `/api/lease-requests/{id}/agreement` | owner of the roof, the seeker who sent it, or admin |
| GET | `/api/lease-requests/{id}/rent` | owner, seeker or admin — months, paid and due |
| POST | `/api/lease-requests/{id}/rent/schedule` | owner — builds the months from the agreed terms |
| PATCH | `/api/lease-requests/{id}/rent/{entry_id}` | owner — mark a month paid or due |

### Admin

| Method | Path | Who |
|---|---|---|
| GET | `/api/admin/roofs`, `/api/admin/stats` | admin |
| GET | `/api/admin/users` | admin — every account, searchable, with counts |
| GET | `/api/admin/leases` | admin — every lease request with roof and seeker |
| POST | `/api/admin/users/{id}/reset-password` | admin — one-time temporary password |
| DELETE | `/api/admin/roofs/{id}` | admin — the listing, its media and its lease requests |
| DELETE | `/api/admin/users/{id}?with_roofs=true` | admin — the account, optionally its listings |

### AI and zones

| Method | Path | Who |
|---|---|---|
| POST | `/api/ai/ask` | public — `{ question }` → a short answer |
| GET | `/api/ai/status` | public — which provider is live |
| GET | `/api/zones/scanned` | public — grid cells already scanned |

```bash
curl -X POST https://devdoots-vyomacre-y0gr.onrender.com/api/ai/ask \
  -H "Content-Type: application/json" \
  -d '{"question":"Rooftop list kaise karu?"}'
```

`PATCH /api/lease-requests/{id}` accepts only `accepted` or `rejected` — sending `leased` returns
422, because the lease status enum is deliberately separate from the roof status enum.

---

## Run it locally

### Backend

```bash
cd backend
python -m venv .venv && .venv\Scripts\activate      # Windows
pip install -r requirements.txt
```

Create `backend/.env`:

```env
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
JWT_SECRET=any-long-random-string
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

# optional — the app runs without each of these, with a clear message instead
GROQ_API_KEY=...              # AI assistant (or OPENROUTER_API_KEY, or GEMINI_API_KEY)
CLOUDINARY_CLOUD_NAME=...     # photo and video upload
CLOUDINARY_UPLOAD_PRESET=...
GOOGLE_CLIENT_ID=...          # Google sign-in
SMTP_USER=...                 # password reset by email
SMTP_PASSWORD=...
```

```bash
uvicorn main:app --reload --port 8000
```

Swagger is at `http://localhost:8000/docs`. Tables are created on startup, and any column added
later is applied by `schema_guard.py`.

### Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

`frontend/src/services/api.js` holds the API base URL — it points at the live Render backend by
default; switch the constant to `http://127.0.0.1:8000` to run fully local.

### Admin account

Admins are never created through signup. Promote an existing account:

```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```

Locked out? `python reset_password.py <email-or-phone> <new-password>` sets a password straight
from the terminal, no email needed.

---

## Repository layout

```
backend/            FastAPI app
  main.py             entry point, CORS, rate limiting, startup schema check
  models.py           SQLAlchemy models (users, roofs, media, leases, rent, zones)
  auth_*.py           accounts, signup/login, JWT, Google, password reset
  routes/             auth, roofs, leases, admin, ai, zones
  ratelimit.py        in-memory throttle for login, signup, reset, AI
  schema_guard.py     adds missing columns on boot
  emailer.py          password-reset email over SMTP
  reset_password.py   terminal password reset
  config.py           every setting, all from the environment
  database.py         engine + session
frontend/           React app
  src/components/     landing, maps, dashboards, forms, media, agreement, admin
  src/services/api.js API client
engine/             old Earth Engine scripts — no longer imported by the backend
assets/             screenshots and a demo recording from an earlier build
```

---

## Deployment notes

These cost us a day each, so they are written down.

- **CORS.** `CORS_ORIGINS` must list the deployed frontend URL, not just localhost. Missing it
  shows up as "login works locally, fails on Vercel".
- **SQLAlchemy is pinned below 2.1.** From 2.1 the `postgresql://` prefix resolves to `psycopg`
  (v3) instead of `psycopg2`, and the app dies at startup with `ModuleNotFoundError: No module
  named 'psycopg'`. `database.py` also forces the driver explicitly.
- **Neon, not a Render free database.** Render's free Postgres expires after 30 days and then
  refuses connections. Neon's free tier does not expire.
- **Render free web services sleep** after 15 minutes. The first request takes about 50 seconds —
  wake it before a demo.
- **`JWT_SECRET` must be set in production.** The app refuses to start if `APP_ENV=production`
  and the secret is still the development default from the repository — a forgeable token would
  let anyone act as an admin.
- **Rate limiting is in memory** (`ratelimit.py`): 10 login attempts a minute per IP, 5 signups,
  3 password resets, 20 AI questions. It works because the backend runs as a single instance;
  with more than one, move it to Redis.
- **Every new column needs a line in `schema_guard.py`** if it must exist on an already-created
  table — `create_all` will not add it.
- **VyomAcre never holds money.** There is no payout engine and no payment gateway: the rent
  ledger records what is owed, and "Pay via UPI" opens the company's own UPI app to pay the owner
  directly. Holding funds would make this a payment aggregator, which needs an RBI licence.
- **Photos and videos go straight to Cloudinary.** The browser uploads with an *unsigned* preset
  and then tells the backend the URL — no file passes through Render, and no API secret is in the
  bundle. Only URLs from the configured cloud are accepted, so nobody can attach an arbitrary
  address to their listing. With the variables empty the uploader shows a note instead of a
  broken button.
- **A listing needs 2 photos and 1 video before it can be verified** (video up to 30 seconds).
  Enforced server-side in `PATCH /api/roofs/{id}/verify`, so the rule cannot be skipped from the
  UI. The limits live in `config.py`.
- **The assistant speaks to any of three free providers.** Set `GROQ_API_KEY` (fastest, generous
  free tier), `OPENROUTER_API_KEY`, or keep `GEMINI_API_KEY`. With none set it answers with a
  canned message instead of failing. Force one with `AI_PROVIDER`. Gemini alone was not enough:
  its free tier is 5 requests a minute and its model names keep retiring.
- **Google sign-in is opt-in.** Set `GOOGLE_CLIENT_ID` on Render and `VITE_GOOGLE_CLIENT_ID` on
  Vercel; leave them empty and the button hides itself.
- **Password reset needs SMTP.** Without `SMTP_USER` / `SMTP_PASSWORD` the endpoint still answers
  politely but sends nothing, and the UI says so.
- **`GEE_PRIVATE_KEY_JSON` and `GEE_SERVICE_ACCOUNT` are unused** — Earth Engine was removed in
  December 2026 and both can be deleted from Render.
- **`google-generativeai` is deprecated** in favour of `google.genai`. It is only used when
  Gemini is the chosen provider; the migration is pending.

---

## Status

Working end to end, and exercised against a real database: signup → list a roof → upload photos
and a video → admin measures it on satellite imagery → business requests → owner accepts →
contact unlocks → agreement printed → rent schedule created → months marked paid → paid over UPI.

**Deliberately not built yet**

- **Farmland and building listings.** The lead form collects the interest; the marketplace stays
  rooftop-only until Lucknow has a few roofs actually leased.
- **Payments through the app.** Not possible without a registered company and an RBI payment
  aggregator licence — and not needed for a first deal.
- **Email verification and notifications.** Not worth it at a handful of accounts.
- **Solar API.** The planned replacement for the manual check, once volume justifies a Google
  Cloud billing account.

---

## Team

Team Devdoots — Divyansh Kumar (TPM, backend and AI), Ritesh (maps and geospatial), Balram (API
integration), Harsh (routing and frontend), Khushi (data and seeding).

Built for **Build with AI: Code for Communities**.

<sub>Screenshots were captured from the app running against a seeded demo database — real
components, real API responses. The demo GIF and MP4 are built from the same frames.</sub>
