# Eventix — Automated Test Report

**Test Runner:** Vitest v3.2.7 + Supertest v7.0.0  
**Database Engines Verified:**  
- Async file-backed SQLite (`better-sqlite3`, WAL mode, isolated temp `.sqlite` file per test suite — default local run)  
- PostgreSQL (`pg` Pool with `FOR UPDATE` locking & PL/pgSQL constraints — verified against local PostgreSQL 16+ via `TEST_DATABASE_URL`)  
**Command:** `npm --prefix backend test -- --reporter=verbose`

---

## Summary (Latest Run)

| Metric | Result |
|---|---|
| Test Files Passed | **12 / 12** |
| Total Tests Executed & Passed | **85 / 85** *(+1 conditional `TEST_DATABASE_URL` integration test)* |
| Failed Tests | **0** |
| Skipped Tests | **0** |
| Total Duration | **21.68s** |

> **PostgreSQL Verification Run:** Running `TEST_DATABASE_URL=postgresql://postgres@localhost:55432/postgres npm --prefix backend test` against a live local PostgreSQL cluster (verified at `702fb00` prior to AI assistant addition) passed **9 / 9** files and **63 / 63** tests (`13.80s`), including `executes real PostgreSQL cold-start init, login, and upcoming events query via Vercel handler`.

---

## Detailed Test Cases by Module (Start to Current)

### 1. `tests/auth.test.js` (14 / 14 passed — 977ms)
**User Registration (`POST /api/auth/register`)**
- `registers a new user, hashes password with bcrypt, and returns a JWT token`
- `normalizes trimmed and uppercase email addresses on registration`
- `allows creating an admin account when role is set to admin during registration`
- `normalizes valid role casing and rejects unsupported registration roles with 400`
- `rejects duplicate email registration (case-insensitive) with 409`
- `rejects invalid email formats (including consecutive dots) with 400`
- `rejects missing required fields or short/whitespace-only names with 400`
- `rejects short passwords and whitespace-only passwords with 400`

**User Login & JWT Authentication (`POST /api/auth/login`, `GET /api/auth/me`)**
- `logs in an existing user with valid credentials and returns a verifiable JWT`
- `rejects login with incorrect password or unknown email with 401`
- `rejects login when email or password is missing with 400`
- `rejects missing, malformed, tampered, or expired JWTs on protected endpoints`
- `rejects JWT tokens missing a valid numeric sub or role claim inside authMiddleware`
- `authenticates /api/auth/me with a valid Bearer JWT`

### 2. `tests/events.test.js` (9 / 9 passed)
**Authentication & Role Authorization**
- `allows public event discovery while requiring authentication for mutations and booking`
- `forbids non-admin users from creating, updating, deleting events, or adding seats`

**Event Creation & Unique Code Validation (`POST /api/events`)**
- `allows admin to create an event and rejects duplicate event codes case-insensitively with 409`
- `validates category, ticket_price, seats_available, and event_date on creation`
- `rejects empty-string, null, or boolean ticket_price and seats_available values with 400`

**Upcoming Events Listing & Details (`GET /api/events`, `GET /api/events/:id`)**
- `lists only upcoming events ordered chronologically via GET /api/events`
- `returns event details publicly for valid IDs and 404 for unknown event IDs`

**Event Update & Deletion (`PUT /api/events/:id`, `DELETE /api/events/:id`)**
- `updates event details, checks unique event code case-insensitively, and rejects invalid numeric updates`
- `deletes events cleanly and returns 404 when updating or deleting non-existent events`

### 3. `tests/event-search.test.js` (6 / 6 passed)
- `allows public search and filtering of upcoming events without authentication`
- `excludes past events from search results even when filters match`
- `filters by event name (name or q) and venue case-insensitively`
- `filters by category, treats ALL case-insensitively as unfiltered, and rejects invalid categories`
- `filters by inclusive price range, date range, and combined parameters`
- `rejects inverted price/date ranges and malformed search filter parameters with 400`

### 4. `tests/bookings.test.js` (11 / 11 passed)
- `requires authentication to book tickets or inspect booking history`
- `books tickets, decrements seats, snapshots price at booking time, and computes fractional totals cleanly`
- `rejects invalid ticket counts (0, negative, decimal, blank, boolean, non-numeric, unsafe integer) without modifying seats`
- `returns 404 when booking a non-existent event and 400 for malformed event IDs`
- `rejects booking when requested tickets exceed available seats`
- `rejects booking a sold-out event with 409 sold-out error`
- `prevents booking past events`
- `handles concurrent booking requests safely without overselling seats`
- `provides admin stats, all events, and recent bookings to admin users only`
- `records validated payment_method, payment_label, and server payment_reference across booking history`
- `rejects unsupported payment methods with 400 without modifying seats`

### 5. `tests/cancellations.test.js` (6 / 6 passed — 1845ms)
- `requires authentication and validates booking ID format/existence on cancellation`
- `enforces strict booking ownership (rejecting other users and non-owner admins with 403)`
- `cancels an owned booking, restores seats so sold-out events reopen, and preserves history across DB reopen`
- `rejects duplicate sequential and concurrent cancellations without double-restoring seats`
- `prevents cancelling a booking after the event has already started and leaves seats unchanged`
- `maintains total_seats >= seats_available invariant if seat availability changed prior to cancellation`

### 6. `tests/seats.test.js` (5 / 5 passed — 1194ms)
- `requires authentication and forbids non-admin users from adding seats`
- `allows admin to add seats and increments both seats_available and total_seats`
- `rejects zero, negative, decimal, blank, null, boolean, and unsafe integer seat additions with 400`
- `returns 404 when adding seats to a non-existent event and 400 for invalid event IDs`
- `tracks accurate seats_available and total_seats across bookings, seat additions, and cancellations`

### 7. `tests/database.test.js` (5 / 5 passed — 1194ms)
- `uses persistent database storage and rejects in-memory or blank connection targets`
- `enforces schema CHECK constraints and foreign key referential integrity`
- `rolls back seat deductions atomically when booking insertion fails inside transaction`
- `persists booking totals, foreign references, and cancellation status across full application and DB restart`
- `prevents concurrent overselling under parallel contention for exact last seats`

### 8. `tests/postgres-client.test.js` (6 / 6 passed — 311ms)
- `disables SSL for localhost/sslmode=disable and enables SSL for remote Neon/Supabase URLs`
- `rejects non-postgres DATABASE_URL strings cleanly`
- `runs Postgres queries, transactions with BEGIN/COMMIT/ROLLBACK, and Postgres DDL migrations`
- `creates an async SQLite client when databaseUrl is absent and executes $1 queries and atomic rollbacks`
- `seeds admin, demo user, and sample events idempotently via async DB client`
- `maps PostgreSQL unique constraint violations (23505) to 409 conflict in errorHandler`

### 9. `tests/vercel-handler.test.js` (3 / 3 passed — 38ms)
- `rejects requests cleanly with 500 when DATABASE_URL is missing`
- `runs migrations and seeding once per cold start, serves /api endpoints, and retries after init errors`
- `allows same-host POST requests on Vercel production alias domains even when VERCEL_URL differs`
- *(Conditional on `TEST_DATABASE_URL`)* `executes real PostgreSQL cold-start init, login, and upcoming events query via Vercel handler`

### 10. `tests/assistant.test.js` (10 / 10 passed)
- `rejects unauthenticated requests and blank messages`
- `discovers and filters upcoming events by category, venue, and max price`
- `resolves navigation intents and blocks non-admins from navigating to /admin`
- `books tickets atomically by event name/code and supports clarification when quantity is omitted`
- `enforces insufficient seat and past event checks during chatbot booking`
- `tracks bookings and cancels owned bookings while restoring seats and enforcing ownership`
- `allows admin to create events, add seats, update, delete, and query analytics while rejecting non-admins with 403`
- `supports multi-turn guided event creation for admins when fields are missing initially`
- `uses Groq API for NLU intent parsing and natural responses when GROQ_API_KEY is configured, and falls back cleanly on error`
- `merges missing deterministic parameters when Groq returns only intent and exposes non-secret groq status on /api/health`

### 11. `tests/admin-isolation.test.js` (7 / 7 passed — 2374ms)
- `isolates /api/admin/events so each admin JWT sees only events it created`
- `isolates /api/admin/stats and /api/admin/bookings per admin JWT account`
- `forbids Admin B from updating, adding seats, or deleting Admin A events with 403`
- `ignores spoofed created_by in POST body and rejects tampered JWT sub claims`
- `keeps public event discovery open across admins while isolating user bookings and global event codes`
- `isolates NaviBoo AI assistant admin listings, stats, bookings, and mutations per admin JWT`
- `assigns seeded default events to the primary seeded admin so newly signed-up admins do not inherit them`

### 12. `tests/uploads.test.js` (3 / 3 passed — 852ms)
- `requires authentication and admin role to upload cover images`
- `stores uploaded admin cover image persistently and serves it publicly to other users`
- `rejects unsupported MIME types (e.g. svg/html), malformed payloads, and images over 2MB`

---

## TDD Progression History (Red → Green → Refactor)

| Feature / Milestone | RED Commit | GREEN Commit | REFACTOR Commit |
|---|---|---|---|
| Baseline 22-test suite & initial integration | — | — | Pre-TDD baseline (`22 / 22` in `6.05s`) |
| 1. User Registration Validation | `f24a522` | `6bc0bb5` | `34333de` |
| 2. Login & JWT Claim Validation | `aad554c` | `bdd476f` | `f2ff15c` |
| 3. Event Management & Numeric Validation | `302d81a` | `449d94a` | `390cac1` |
| 4. Event Search & Range Filtering | `3a8545d` | `8eb7a69` | `7e69b72` |
| 5. Atomic Ticket Booking & Bounds | `8426e1f` | `025b8eb` | `520cb12` |
| 6. Booking Cancellations & Seat Invariant | `ce99f21` | `064a6a6` | `6bdfe69` |
| 7. Seat Management & Overflow Bounds | `a41fa39` | `933393f` | `216884a` |
| 8. Database Integrity & Rollback Safety | `3420cc2` | `a0afa05` | `7111163` |
| 9. Admin Signup Role Selection | `f91caea` | `576917d` | `c36df63` *(+ UI `ce8b78d`)* |
| 10. PostgreSQL Client & Async Seed/Migration | `4dab0ae`, `7fa1d4c` | `a456d1c`, `db17ba4`, `6d76563` | — |
| 11. Vercel Serverless Handler & Deploy Config | `ff2a7d1` | `6ce38a3`, `e3a93f2` | — |
| 12. Vercel Same-Host Production Alias CORS Fix | `8f9ea8a` | `702fb00` | — |
| 13. NaviBoo AI Assistant & Groq NLU API | `59a250a` | `a1f3442` | `a1f3442` *(+ UI `ca1652c`)* |
| 14. Multi-Admin JWT Ownership Isolation | `17e4615` | `0f90bfb` | *Deduplicated admin stats/event SQL (`80 / 80` passing)* |
| 15. DB-Backed Cover Image Upload (`/api/uploads`) | `0595f7c` | `7f79b2c` | `df7476c` |
| 16. Public Guest Event Discovery (`GET /api/events`) | `626974a` | `df9cc95` | — |
| 17. Booking Payment Rail Validation & Persistence | `f48aefa` | `5bb6c2c` | `3b393b7` *(+ Checkout UI)* |

---

## Frontend Build & Type Check

- `npm --prefix frontend run build` (`tsc -b && vite build`): **Passed** (`1,706` modules transformed in `1.87s`, `0` TypeScript errors).

## Initial Local Full-Stack Integration Check (Baseline Milestone)

Verified during initial foundation against local Express (`http://localhost:5001`) + Vite dev proxy (`http://localhost:5173`):
- `GET /api/health` → `200 OK`
- `POST /api/auth/login` (`demo@eventix.com`) → `200 OK`
- `GET /api/events` → returned 8 upcoming seeded events
- `POST /api/events/1/book` (`{ tickets: 2 }`) → `confirmed`, `total_price: 3998`
- `POST /api/bookings/1/cancel` → `cancelled`, seats restored
- `GET /api/admin/stats` (`admin@eventix.com`) → `200 OK`
