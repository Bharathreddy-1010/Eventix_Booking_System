# Eventix — Full-Stack Event Ticket Booking System

Live link: https://eventixbookingsystem-hihj-dwsbbjeqg.vercel.app/

Demo link: https://drive.google.com/file/d/1EHDIDJLy9QCQKWMQeIlvjeSgBTDZHCI_/view?usp=sharing

Eventix is a full-stack Event Discovery and Ticket Booking platform built with **React, TypeScript, Tailwind CSS, GSAP + ScrollTrigger, Lenis**, and a **Node.js + Express** REST API backed by **PostgreSQL** (`pg`) and persistent file-backed **SQLite** (`better-sqlite3`), developed following **Test-Driven Development (TDD)** and deployed on **Vercel**.

---

## Visual Design Direction

Eventix uses a **Dark Luxury Editorial** design system centralized in [`frontend/src/styles/tokens.css`](frontend/src/styles/tokens.css):
- **Typography:** **`Playfair Display`** (upright & italic serif) for editorial headings paired with **`Inter`** (400/500/600/700) for body and UI (`16px` base).
- **Palette:** Deep obsidian background (`#0D0D0D`), surface cards (`#141414`), warm ivory text (`#F5F3EF`), muted warm gray (`#A1A19C`), hairline borders (`#262626`), Coral Orange accents (`#FF4B32`), and soft coral italic accents (`#FF8C7A`).
- **Full-Screen Video Backgrounds:** Full-viewport crisp ticket animation (`home page .mp4`) behind the homepage, full-height concert split screen (`login page.mp4` starting at `11s`) on Login and Sign Up, and full-viewport live showcase reel (`common animation.mp4`) across Event Details, My Bookings, and Admin Dashboard.
- **Shape & Grid:** Clean `8px`–`12px` corners, `1px solid #262626` borders, single-row category text tabs (`All`, `Music`, `Sports`, `Theatre`, `Conferences`), and date-first event listing cards.

---

## Technology Stack

### Frontend
- **React 19** + **Vite 6** + **TypeScript**
- **Tailwind CSS v4** + centralized CSS Design Tokens
- **GSAP + ScrollTrigger** & **Lenis** (smooth scroll orchestration)
- **React Router v7**, **Axios**, **Lucide React**

### Backend & Deployment
- **Node.js (ES Modules)** + **Express 4**
- **PostgreSQL (`pg` Pool)** — production relational store with `FOR UPDATE` row locking and schema constraints (plus persistent file-backed **SQLite (`better-sqlite3`)** local fallback with WAL mode and `BEGIN IMMEDIATE` transactions)
- **JWT (`jsonwebtoken`)** + **Password Hashing (`bcryptjs`)**
- **Helmet** + **CORS**
- **Vercel Serverless** (`api/index.mjs` + `vercel.json`)
- **Vitest 3** + **Supertest 7** (TDD automated test suite)

---

## Architecture & Project Structure

```text
Eventix/
├── api/
│   └── index.mjs            # Vercel serverless API entrypoint (cold-start schema & seed)
├── backend/
│   ├── src/
│   │   ├── config/          # Environment & configuration loader
│   │   ├── controllers/     # HTTP request/response handlers (incl. assistantController)
│   │   ├── database/        # Dual-engine PostgreSQL & SQLite clients, migrations, seeder
│   │   ├── middleware/      # JWT authentication, RBAC, centralized error handler
│   │   ├── models/          # Data access & atomic transactional queries
│   │   ├── routes/          # Express route definitions (auth, events, bookings, admin, assistant, uploads)
│   │   ├── services/        # Business rules, Groq client, NaviBoo assistant, NLU parser, image uploads
│   │   ├── utils/           # Typed AppError classes
│   │   ├── app.js           # Express app factory
│   │   └── server.js        # Server entrypoint & graceful shutdown
│   ├── tests/               # Vitest + Supertest TDD suites (12 files, 85 tests)
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── animations/      # Lenis + GSAP ScrollTrigger provider
│   │   ├── components/      # Reusable UI, native <dialog> modals, EventCard, ChatbotWidget (NaviBoo)
│   │   ├── hooks/           # Auth context & reduced-motion hook
│   │   ├── layouts/         # Semantic page layout & footer
│   │   ├── pages/           # Home, EventDetails, Login, Register, MyBookings, AdminDashboard
│   │   ├── services/        # Axios client & modular API clients (incl. assistantApi)
│   │   ├── styles/          # Design tokens & Tailwind entry
│   │   └── types/           # Shared TypeScript interfaces
│   └── .env.example
├── prompts/                 # Complete unedited AI session transcript
├── screenshots/             # Captured application walkthrough screenshots & index
├── TEST_REPORT.md           # Full automated test execution report
├── vercel.json              # Vercel monorepo & /api/* rewrite configuration
└── README.md
```

---

## Features & Business Rules Enforced

- **Authentication & RBAC:** JWT-protected API, bcrypt password hashing, account role selection (`user` or `admin`) on signup, strict per-admin event ownership (`created_by` bound to JWT `sub` claim), and cross-admin isolation across Admin Console & NaviBoo.
- **Event Discovery & Search (Guest-Friendly):** Public upcoming event listing and multi-criteria search (`name`, `venue`, `category`, `date_from`/`date_to`, `min_price`/`max_price`) without requiring login; attempting to book prompts sign-in and redirects seamlessly back to checkout.
- **Interactive Payment Checkout Popup:** Realistic multi-step checkout window supporting **UPI** (`Google Pay`, `PhonePe`, `Paytm`, `BHIM`), **Netbanking** (major banks), **Credit / Debit Cards**, and **Wallets**, recording validated payment labels and server-generated `PAY-*` transaction references on bookings.
- **Unique Event Codes:** Case-insensitive uniqueness enforced at both service and database schema layers (`409 Conflict` on duplicates).
- **Concurrency-Safe Atomic Booking:** Uses transactional `FOR UPDATE` row locking in PostgreSQL and `BEGIN IMMEDIATE` transactions + conditional seat decrement (`WHERE seats_available >= tickets`) in SQLite to prevent overselling under concurrent requests.
- **Price Snapshots & Audit Integrity:** Stores `ticket_price_at_booking`, `total_price`, and `booking_date` on every booking record.
- **Past Event Protection:** Past/started events cannot be booked or cancelled.
- **Owner-Only Cancellation:** Only the booking owner can cancel before the event starts; duplicate cancellations are rejected (`409`), and seats are atomically restored.
- **Admin Dashboard:** Create/update/delete events, upload persistent custom cover images directly from disk (`POST /api/uploads/image`) or choose from 24 presets, pick event schedules from a Google Forms-style calendar & clock dialog (`DateTimePickerField`), add seats (`POST /api/events/:id/add-seats`), view aggregate statistics, and inspect recent bookings.
- **NaviBoo AI Assistant (`POST /api/assistant/chat`):** Interactive floating chat drawer powered optionally by **Groq API (`openai/gpt-oss-120b`)** with deterministic local NLU fallback—handles event discovery/filtering, atomic ticket booking & clarification, booking tracking/cancellation, page navigation, and RBAC-enforced Admin actions (guided event creation, seat additions, updates, deletions, analytics).

---

## NaviBoo AI Assistant

**NaviBoo** is Eventix's built-in role-aware AI assistant accessible from the floating drawer on every page ([`ChatbotWidget.tsx`](frontend/src/components/ChatbotWidget.tsx)).

### Capabilities by Role
- **Guest (Before Login):** Navigates directly to Login (`/login`), Create Account (`/register`), or Events (`/`) via natural-language prompts or quick action chips.
- **Authenticated User:**
  - **Discovery & Search:** Find upcoming events by category, venue, or price range (e.g., `"Find music concerts in Bengaluru under 2000"`) with clickable inline event cards.
  - **Ticket Booking & Clarification:** Book directly (`"Book 2 tickets for CON-2026-ARJ"`) or clarify ticket count across turns, using the same atomic PostgreSQL `FOR UPDATE` / SQLite `BEGIN IMMEDIATE` transaction engine.
  - **Tracking & Cancellation:** Track booking status (`"Track my bookings"`, `"Track booking #1"`) and cancel owned bookings with automatic seat restoration.
  - **Page Navigation & Live Sync:** Navigate via React Router (`"Take me to my bookings page"`) and automatically refresh open views (`Home`, `EventDetails`, `MyBookings`, `AdminDashboard`) after mutations.
- **Admin (`role === 'admin'`):**
  - **Guided & Single-Shot Event Creation:** Create events in one prompt or across multi-turn prompts with automatic default cover selection, plus strict duplicate-code protection.
  - **Inventory & Analytics:** Add seats (`"Add 50 seats to event 1"`), update price/venue, delete events, view recent bookings, and inspect KPI revenue stats—while strictly rejecting non-admin attempts with `403 Forbidden`.

### Hybrid Groq GPT-OSS + Deterministic Architecture
- **Optional Groq LLM (`openai/gpt-oss-120b`):** Configured via `GROQ_API_KEY` (and optional `GROQ_MODEL`, defaulting to `openai/gpt-oss-120b` with `reasoning_effort: 'low'` and a `6s` timeout guard) in `backend/.env` or Vercel Environment Variables ([`groqClient.js`](backend/src/services/groqClient.js)).
- **Resilient Fallback & Security:** All mutations route strictly through validated [`eventService.js`](backend/src/services/eventService.js) and [`bookingService.js`](backend/src/services/bookingService.js) (never letting the LLM execute raw SQL or bypass RBAC). If `GROQ_API_KEY` is unset or Groq fails/times out, [`assistantParser.js`](backend/src/services/assistantParser.js) seamlessly handles NLU and response generation locally.
- **Diagnostics:** `GET /api/health` exposes non-secret `groqEnabled` and `groqModel` fields, and `POST /api/assistant/chat` returns `provider` (`"groq"` or `"local"`) alongside `groqStatus`.

---

## Local Setup & Execution

### 1. Prerequisites
- Node.js `v20+` (verified on `v24.10.0`)
- npm `v10+`

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
npm install
npm run seed      # Initializes database schema (PostgreSQL via DATABASE_URL or SQLite via DB_PATH) and seeds accounts & 8 upcoming events
npm run dev       # Starts API on http://localhost:5001
```

### 3. Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev       # Starts Vite SPA on http://localhost:5173
```

### 4. Demo Accounts (Seeded in Development)
| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@eventix.com` | `Admin@Eventix2026` |
| **User** | `demo@eventix.com` | `EventixUser123!` |

*(You can also click the **Demo User** / **Demo Admin** quick-fill buttons on `/login` or register a brand-new user account on `/register`.)*

---

## API Documentation

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/auth/register` | Public | Register a new `user` or `admin` account |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT |
| `GET` | `/api/auth/me` | Protected | Get logged-in user profile |
| `GET` | `/api/events` | Public | List all upcoming events without requiring login |
| `GET` | `/api/events/search` | Public | Search by `name`, `venue`, `category`, `date_from`, `date_to`, `min_price`, `max_price` |
| `GET` | `/api/events/:id` | Public | Get single event details |
| `POST` | `/api/events` | Admin | Create a new event |
| `PUT` | `/api/events/:id` | Admin | Update event details |
| `DELETE` | `/api/events/:id` | Admin | Delete an event (when no bookings exist) |
| `POST` | `/api/events/:id/add-seats` | Admin | Add seats (`{ "seats": 50 }`) |
| `POST` | `/api/events/:id/book` | Protected | Book tickets with optional checkout rail (`{ "tickets": 2, "payment_method": "upi" }`) |
| `GET` | `/api/bookings/me` | Protected | List logged-in user's bookings |
| `POST` | `/api/bookings/:id/cancel` | Protected (Owner) | Cancel booking & restore seats |
| `GET` | `/api/admin/events` | Admin | List all events (including past) |
| `GET` | `/api/admin/stats` | Admin | Aggregate event & revenue stats |
| `GET` | `/api/admin/bookings` | Admin | View recent bookings |
| `POST` | `/api/uploads/image` | Admin | Upload PNG/JPEG/WebP/GIF cover image (up to 2 MB, persisted in DB) |
| `GET` | `/api/uploads/:id` | Public | Fetch uploaded event cover image binary for display across all users |
| `POST` | `/api/assistant/chat` | Protected | NaviBoo AI assistant for discovery, booking, tracking, cancelling, navigation, and Admin operations |

---

## Testing Instructions & Results

Run the automated backend test suite (which executes against real temporary file-backed SQLite databases):

```bash
npm --prefix backend test
```

Latest verified results (see [`TEST_REPORT.md`](TEST_REPORT.md)):
- **12 / 12 test files passed, 85 / 85 tests passed** (`0` failed, `0` skipped — run on isolated file-backed SQLite databases, including **10 / 10** NaviBoo AI tests, **7 / 7** multi-admin JWT isolation tests in `tests/admin-isolation.test.js`, **3 / 3** persistent DB cover upload tests in `tests/uploads.test.js`, public event discovery + booking payment persistence tests, plus **63 / 63** verified against live PostgreSQL via `TEST_DATABASE_URL` prior to assistant/isolation/upload additions).
- Frontend production build (`npm --prefix frontend run build`) verified with **0 TypeScript errors** (`1,706` modules).

---

## Screenshots

See [`screenshots/README.md`](screenshots/README.md) for the complete screenshot index.

### Homepage & Event Discovery
![Homepage Hero](screenshots/homepage-hero.png)
![Upcoming Events Discovery](screenshots/events-discovery.png)

### Event Details & Booking Flow
![Event Details](screenshots/event-details.png)
![Reserve Tickets Modal](screenshots/booking-modal.png)
![Booking Confirmed](screenshots/booking-confirmation.png)

### My Bookings & Authentication
![My Bookings Ticket Ledger](screenshots/my-bookings.png)
![Login Page](screenshots/login-page.png)

### Admin Console
![Box Office Admin Dashboard](screenshots/admin-dashboard.png)
![Admin Inventory and Recent Bookings](screenshots/admin-recent-bookings.png)

---

## My AI Usage

### AI Tools Used
- **Antigravity (AI Coding Assistant)** — used interactively across planning, backend TDD, frontend engineering, and documentation.

### How I Used AI
1. **Design & Architecture Alignment:** Analyzed the reference layouts and built a cohesive dark luxury editorial design system (`Playfair Display` + `Inter`, `#0D0D0D` / `#141414` / `#F5F3EF` / `#FF4B32`, full-screen video backgrounds) alongside a **Node.js + Express** clean layered architecture supporting both **PostgreSQL** (`pg`) and persistent **SQLite** (`better-sqlite3`).
2. **Test-Driven Development (Red → Green → Refactor):** Wrote failing Vitest + Supertest tests first across authentication/RBAC, event CRUD/search, public discovery, atomic concurrent bookings with payment validation, cancellations, seat management, database integrity, PostgreSQL SQL translation, Vercel serverless initialization, NaviBoo AI NLU, multi-admin JWT isolation, and persistent cover uploads—committing each Red, Green, and Refactor step until all **85 tests across 12 suites** passed.
3. **Frontend & Accessibility:** Built shared CSS design tokens, accessible native `<dialog>` modals (guided by Modern Web Guidance), keyboard focus rings, single-row category tabs, date-first event cards, and full route coverage (`Home`, `EventDetails`, `MyBookings`, `Login`, `Register`, `AdminDashboard`).
4. **Transparency & Auditability:** Every AI-assisted commit includes the `Co-authored-by:` trailer, and the complete, unedited session transcript is preserved in [`prompts/antigravity-session-transcript.jsonl`](prompts/antigravity-session-transcript.jsonl), [`prompts/prompts.md`](prompts/prompts.md).

### Reflection on AI Impact
Using AI in structured phases (Analysis → Foundation → Backend TDD → Frontend → Verification) kept architectural boundaries clean and prevented over-engineering. Maintaining strict Red-Green-Refactor commits and verifying against real file-backed SQLite concurrency tests ensured business correctness did not rely on assumptions.
