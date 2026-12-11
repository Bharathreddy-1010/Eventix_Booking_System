# Eventix — Full-Stack Event Ticket Booking System

Eventix is a full-stack Event Discovery and Ticket Booking platform built with **React, TypeScript, Tailwind CSS, GSAP + ScrollTrigger, Lenis**, and a **Node.js + Express + persistent SQLite** REST API following **Test-Driven Development (TDD)**.

---

## Visual Design Direction

Eventix uses an **Editorial Box-Office & Printed Gig-Poster** design system centralized in [`frontend/src/styles/tokens.css`](frontend/src/styles/tokens.css):
- **Typography:** **`Barlow Condensed` (700)** for headings and prominent calendar dates paired with **`IBM Plex Sans` (400/500/600)** for body and UI (`16px` base).
- **Palette:** Pure white background (`#FFFFFF`), primary ink (`#141414`), secondary text (`#5C5C5C`), hairline borders (`#DADADA`), and crimson box-office accent (`#C8102E`) reserved exclusively for primary buttons, links, and active states.
- **Shape & Grid:** Sharp `4px` corner radius, `1px solid` borders with zero box shadows, gradients, or glassmorphism, built on an `8px` spacing grid.
- **Layout:** Full-width solid navbar with underlined active link, featured upcoming event hero with rectangular search, single-row category text tabs (`All`, `Music`, `Sports`, `Theatre`, `Conferences`), and date-first event listing cards.

---

## Technology Stack

### Frontend
- **React 19** + **Vite 6** + **TypeScript**
- **Tailwind CSS v4** + centralized CSS Design Tokens
- **GSAP + ScrollTrigger** & **Lenis** (smooth scroll orchestration)
- **React Router v7**, **Axios**, **Lucide React**

### Backend
- **Node.js** + **Express**
- **SQLite (`better-sqlite3`)** — persistent file-backed database with WAL mode, foreign keys, check constraints, and `BEGIN IMMEDIATE` transactions
- **JWT (`jsonwebtoken`)** + **Password Hashing (`bcryptjs`)**
- **Helmet** + **CORS**
- **Vitest** + **Supertest** (TDD automated test suite)

---

## Architecture & Project Structure

```text
Eventix/
├── backend/
│   ├── src/
│   │   ├── config/          # Environment & configuration loader
│   │   ├── controllers/     # HTTP request/response handlers
│   │   ├── database/        # File-backed SQLite connection, migrations, seeder
│   │   ├── middleware/      # JWT authentication, RBAC, centralized error handler
│   │   ├── models/          # Data access & atomic SQLite transactions
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # Business rules & validation
│   │   ├── utils/           # Typed AppError classes
│   │   ├── app.js           # Express app factory
│   │   └── server.js        # Server entrypoint & graceful shutdown
│   ├── tests/               # Vitest + Supertest TDD suites
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── animations/      # Lenis + GSAP ScrollTrigger provider
│   │   ├── components/      # Reusable UI, native <dialog> modals, EventCard
│   │   ├── hooks/           # Auth context & reduced-motion hook
│   │   ├── layouts/         # Semantic page layout & footer
│   │   ├── pages/           # Home, EventDetails, Login, Register, MyBookings, AdminDashboard
│   │   ├── services/        # Axios client & modular API clients
│   │   ├── styles/          # Design tokens & Tailwind entry
│   │   └── types/           # Shared TypeScript interfaces
│   └── .env.example
├── prompts/                 # Complete unedited AI session transcript
├── screenshots/             # Screenshots directory & capture guide
├── TEST_REPORT.md           # Full automated test execution report
└── README.md
```

---

## Features & Business Rules Enforced

- **Authentication & RBAC:** JWT-protected API, bcrypt password hashing, public signup locked to `user` role, admin-only mutations.
- **Event Discovery & Search:** Upcoming event listing and multi-criteria search (`name`, `venue`, `category`, `date_from`/`date_to`, `min_price`/`max_price`).
- **Unique Event Codes:** Case-insensitive uniqueness enforced at both service and SQLite schema layers (`409 Conflict` on duplicates).
- **Concurrency-Safe Atomic Booking:** Uses SQLite `BEGIN IMMEDIATE` transactions + conditional seat decrement (`WHERE seats_available >= tickets`) to prevent overselling under concurrent requests.
- **Price Snapshots & Audit Integrity:** Stores `ticket_price_at_booking`, `total_price`, and `booking_date` on every booking record.
- **Past Event Protection:** Past/started events cannot be booked or cancelled.
- **Owner-Only Cancellation:** Only the booking owner can cancel before the event starts; duplicate cancellations are rejected (`409`), and seats are atomically restored.
- **Admin Dashboard:** Create/update/delete events, add seats (`POST /api/events/:id/add-seats`), view aggregate statistics, and inspect recent bookings.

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
npm run seed      # Creates SQLite DB at backend/data/eventix.sqlite and seeds admin, demo user & 8 events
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
| `POST` | `/api/auth/register` | Public | Register a new `user` account |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT |
| `GET` | `/api/auth/me` | Protected | Get logged-in user profile |
| `GET` | `/api/events` | Protected | List all upcoming events |
| `GET` | `/api/events/search` | Protected | Search by `name`, `venue`, `category`, `date_from`, `date_to`, `min_price`, `max_price` |
| `GET` | `/api/events/:id` | Protected | Get single event details |
| `POST` | `/api/events` | Admin | Create a new event |
| `PUT` | `/api/events/:id` | Admin | Update event details |
| `DELETE` | `/api/events/:id` | Admin | Delete an event (when no bookings exist) |
| `POST` | `/api/events/:id/add-seats` | Admin | Add seats (`{ "seats": 50 }`) |
| `POST` | `/api/events/:id/book` | Protected | Book tickets (`{ "tickets": 2 }`) |
| `GET` | `/api/bookings/me` | Protected | List logged-in user's bookings |
| `POST` | `/api/bookings/:id/cancel` | Protected (Owner) | Cancel booking & restore seats |
| `GET` | `/api/admin/events` | Admin | List all events (including past) |
| `GET` | `/api/admin/stats` | Admin | Aggregate event & revenue stats |
| `GET` | `/api/admin/bookings` | Admin | View recent bookings |

---

## Testing Instructions & Results

Run the automated backend test suite (which executes against real temporary file-backed SQLite databases):

```bash
npm --prefix backend test
```

Latest verified result (see [`TEST_REPORT.md`](TEST_REPORT.md)):
- **3 test files passed, 22 / 22 tests passed** (`auth.test.js`: 7, `events.test.js`: 7, `bookings.test.js`: 8).
- Frontend production build (`npm --prefix frontend run build`) verified with **0 TypeScript errors**.

---

## Screenshots

See [`screenshots/README.md`](screenshots/README.md) for the screenshot checklist and capture instructions (Chrome DevTools remote debugging was not active in this environment during build).

---

## My AI Usage

### AI Tools Used
- **Antigravity (AI Coding Assistant)** — used interactively across planning, backend TDD, frontend engineering, and documentation.

### How I Used AI
1. **Design & Architecture Alignment:** Analyzed the reference layouts and later refined the UI into a bold, editorial box-office & gig-poster design system (`Barlow Condensed` + `IBM Plex Sans`, `#FFFFFF` / `#141414` / `#DADADA` / `#C8102E`, `4px` corners, `8px` grid) alongside the **Node.js + Express + SQLite** clean layered architecture.
2. **Test-Driven Development (Red → Green → Refactor):** Wrote failing Vitest + Supertest tests first for authentication/RBAC, event CRUD/search, and atomic concurrent bookings/cancellations, committed each Red step, and then implemented the minimal repository/service/controller/route code to pass all 22 tests.
3. **Frontend & Accessibility:** Built shared CSS design tokens, accessible native `<dialog>` modals (guided by Modern Web Guidance), keyboard focus rings, single-row category tabs, date-first event cards, and full route coverage (`Home`, `EventDetails`, `MyBookings`, `Login`, `Register`, `AdminDashboard`).
4. **Transparency & Auditability:** Every AI-assisted commit includes the `Co-authored-by:` trailer, and the complete, unedited session transcript is preserved in [`prompts/antigravity-session-transcript.jsonl`](prompts/antigravity-session-transcript.jsonl).

### Reflection on AI Impact
Using AI in structured phases (Analysis → Foundation → Backend TDD → Frontend → Verification) kept architectural boundaries clean and prevented over-engineering. Maintaining strict Red-Green-Refactor commits and verifying against real file-backed SQLite concurrency tests ensured business correctness did not rely on assumptions.
