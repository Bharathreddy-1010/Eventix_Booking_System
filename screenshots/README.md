# Application Screenshots

Automated browser screenshot capture via Chrome DevTools MCP could not run in this environment because Google Chrome remote debugging (`DevToolsActivePort`) was not active.

To capture and add screenshots before submitting:
1. Start the backend (`npm --prefix backend start`) and frontend (`npm --prefix frontend run dev`).
2. Open `http://localhost:5173` in your browser.
3. Capture screenshots of:
   - `homepage-hero.png` — Featured upcoming event hero, rectangular search, and single-row category tabs
   - `events-discovery.png` — Upcoming Events grid & multi-criteria filter bar
   - `booking-modal.png` — Native `<dialog>` ticket quantity stepper & confirmation
   - `my-bookings.png` — Booking history & cancellation flow
   - `admin-dashboard.png` — Admin Command Center stats, events table, and recent bookings
