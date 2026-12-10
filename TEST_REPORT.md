# Eventix — Automated Test Report

**Test Runner:** Vitest v3.2.7 + Supertest  
**Database Engine:** Persistent file-backed SQLite (`better-sqlite3`, WAL mode, isolated temp `.sqlite` file per test suite)  
**Command:** `npm --prefix backend test -- --reporter=verbose`

## Summary

| Metric | Result |
|---|---|
| Test Files Passed | **3 / 3** |
| Total Tests Passed | **22 / 22** |
| Failed Tests | **0** |
| Skipped Tests | **0** |
| Total Duration | **6.05s** |

## Detailed Test Cases

### 1. `tests/auth.test.js` (7 / 7 passed — 635ms)
- `registers a new user with hashed password and returns a JWT token`
- `prevents privilege escalation when role is supplied on public registration`
- `rejects duplicate email registration (case-insensitive) with 409`
- `rejects invalid registration payloads with 400`
- `logs in an existing user with valid credentials and returns JWT`
- `rejects login with invalid password or unknown email with 401`
- `protects /api/auth/me with JWT authentication`

### 2. `tests/events.test.js` (7 / 7 passed — 1556ms)
- `requires authentication for protected event endpoints`
- `forbids non-admin users from creating, updating, deleting events, or adding seats`
- `allows admin to create an event and rejects duplicate event codes`
- `validates category, ticket_price, seats_available, and event_date on creation`
- `lists only upcoming events via GET /api/events`
- `searches events by name, venue, category, date range, and price range`
- `updates event details, checks unique event code on update, adds seats, and deletes events`

### 3. `tests/bookings.test.js` (8 / 8 passed — 2646ms)
- `books tickets, decrements seats, snapshots price at booking time, and computes total`
- `rejects invalid ticket counts (0, negative, decimal, non-numeric) without modifying seats`
- `rejects booking when requested tickets exceed available seats`
- `prevents booking past events`
- `handles concurrent booking requests safely without overselling seats`
- `cancels a booking by its owner, restores seats, and rejects unauthorized or duplicate cancellation`
- `prevents cancelling a booking after the event has already started`
- `provides admin stats, all events, and recent bookings to admin users only`

## Frontend Build & Type Check

- `npm --prefix frontend run build` (`tsc -b && vite build`): **Passed** (1,698 modules transformed in 1.89s, 0 TypeScript errors).

## Live Full-Stack Integration Check

Verified against live Express (`http://localhost:5001`) + Vite dev proxy (`http://localhost:5173`):
- `GET /api/health` → `200 OK`
- `POST /api/auth/login` (`demo@eventix.com`) → `200 OK`
- `GET /api/events` → returned 8 upcoming seeded events
- `POST /api/events/1/book` (`{ tickets: 2 }`) → `confirmed`, `total_price: 3998`
- `POST /api/bookings/1/cancel` → `cancelled`, seats restored
- `GET /api/admin/stats` (`admin@eventix.com`) → `200 OK`
