# ROOTQ FarmVisit

ROOTQ FarmVisit is a responsive Next.js and MongoDB farm-tourism booking application. Public listings come from ROOTQ-approved farm records. Tourists book as guests; owners and administrators continue to use their existing sign-in and approval flow.

## Requirements

- Node.js 22.18 or newer
- MongoDB connection string (Atlas or a replica-set deployment)
- Local farm images only if running the optional demo seed

## Local setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set `MONGODB_URI`, `MONGODB_DB`, `ROOTQ_ADMIN_USERNAME`, and the existing admin password hash. Generate independent random values of at least 32 characters for `BOOKING_QR_SECRET` and `RATE_LIMIT_SECRET`; do not commit `.env.local`.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

   Run the command separately for each secret. In production, set `APP_ORIGIN` to the exact public website origin.

3. Start the website and existing owner/admin API:

   ```sh
   npm run dev
   ```

   Next.js runs on `http://localhost:3000`; the owner/admin API listens on port `3001`.

## Customer booking flow

- `/` presents the ROOTQ landing page and live farm discovery.
- `/farms` searches and filters approved Kanthalloor listings by experience, price, date availability, visitor count and sort order. Filters are shareable through the URL; results are paginated.
- `/farms/[slug]` shows verified farm details, GridFS photos, pricing, visiting hours, a live monthly availability calendar, directions and a WhatsApp contact link.
- `/book/[slug]` collects a date/time, visitor counts, optional experiences, contact details and pay-at-farm payment. Tourists do not need an account.
- `/booking/[bookingId]` shows the booking status and signed QR ticket, and provides optional PDF export, mobile ticket sharing/saving, calendar and WhatsApp actions. Scanning the QR with a phone camera opens the booking ticket page.
- `/ticket/[token]` validates the signed QR token and opens the corresponding booking ticket page directly on a phone. The QR contains a secure ticket link, not private customer details.
- `/my-booking` looks up a booking using its ID and the phone number supplied when booking.
- After a booking is confirmed, its ticket page generates a unique signed QR. An authenticated farm owner can scan it from `/farmer/dashboard`; the farm-scoped check-in permits only confirmed bookings for the current Kanthalloor date, records entry atomically once, and displays the customer's contact details, visitor counts, selected experiences, payment status and price breakdown. A farm-wide QR is not used to reveal booking data.

The server validates every booking with Zod, recomputes prices, checks farm/tenant scope and lead time, and reserves slot capacity using one conditional MongoDB update. Idempotency keys protect retries. Indian phone numbers are normalized to `+91`. Payment is currently pay-at-farm only; online UPI and Razorpay payments are not enabled.

## Farmer workspace, products and reporting

Approved owners can edit their farm profile (owner/contact details, farm category/name, description, Kanthalloor address, map link, crops and experiences), manage uploaded farm photos, configure booking prices/open days/time slots, scan booking tickets and view live booking/visitor/payment/product summaries. Profile edits sync to the canonical `farms` listing and legacy `farm_owners` profile.

Farm produce is stored in the `farm_products` MongoDB collection with `farmId`, `ownerId` and `tenantId` scope, name, category, description, price/unit, stock, review status and timestamps. Owners can create, edit and delete only their own farm's products. New or edited products require ROOTQ review; the admin can approve/reject them. This phase is a management catalogue only—there is no customer storefront, checkout, inventory reservation or product payment flow.

The admin operations view uses MongoDB aggregations for owner/farm approvals, bookings, visitors, verified revenue, amounts due, check-ins, product moderation/stock and data-storage collection counts. Revenue counts only payments marked `verified`; pay-at-farm bookings remain due, not paid. No `farm_subscriptions` or `subscriptions` collection exists in the configured database yet, so the admin dashboard marks subscription reporting as not configured rather than showing fabricated figures. Define SaaS plan, invoice, renewal and payment models before enabling subscription billing.

## Owner setup and farm photographs

The existing ROOTQ Admin approval process now creates the corresponding farm record. The approved owner can sign in to `/farmer/dashboard` to configure adult/child prices, UPI ID, opening days/hours, slot length and slot capacity. Availability slots are materialized from that owner-configured schedule.

The same dashboard can upload up to 20 JPEG, PNG or WebP farm photos (5 MB each). The protected upload endpoint verifies the owner/admin session, checks file signatures, strips metadata, resizes images with `sharp`, stores the full-size WebP and thumbnail in GridFS bucket `farmImages`, and records a small blur preview. Public image requests stream only images attached to approved farms.

Existing owner profile photo URLs are not copied into the customer directory: new public customer listings use MongoDB GridFS images only. Owners should upload photos they own or are authorized to share.

## Demo seed data

The repository does not include farm photos. The seed script expects six owner-provided images:

```text
seed-images/apple-farm.jpg
seed-images/strawberry-farm.jpg
seed-images/orange-farm.jpg
seed-images/vegetable-farm.jpg
seed-images/spice-farm.jpg
seed-images/flower-farm.jpg
```

Only run the seed against an isolated development database. The sample farm profiles, prices and slots are explicitly marked as demo data; public farm APIs exclude them in every environment. The seed command refuses production mode and requires an explicit opt-in:

```powershell
$env:SEED_DEMO_DATA = 'true'
npm run seed:demo
```

No sample bookings or external/copyrighted photos are generated. If the local image files are missing, the script stops before connecting to MongoDB.

## Environment variables

See `.env.example`. The booking flow requires:

- `MONGODB_URI` and optionally `MONGODB_DB`
- `BOOKING_QR_SECRET` (minimum 32 characters; signs unguessable QR payloads)
- `RATE_LIMIT_SECRET` (minimum 32 characters; HMAC-hashes rate-limit identities)
- `NEXT_PUBLIC_SITE_URL` for production canonical/sitemap URLs
- `APP_ORIGIN` for the existing owner/admin API in production

## Validation

```sh
npm run lint
npx tsc --noEmit
npm test
npm run build
```

The unit tests cover seasonal/weekend price calculations, unavailable pricing, capacity bounds and India-local date handling. For an HTTP end-to-end booking test, start the development app and run the test against an isolated development/test database:

```sh
npm run test:e2e:booking
```

The end-to-end test creates a temporary approved farm, slot, and pricing rule directly in MongoDB (no seed images required), then checks cash booking, idempotent retry, ticket generation and phone-protected lookup. It removes only the records created by that test. Set `BASE_URL` if the app is not at `http://localhost:3000`.

## API routes

- `GET /api/farms` — approved listings, search, URL filters, and experience/crop options sourced from approved farm records
- `GET /api/farms/[slug]` — approved farm details and prices
- `GET /api/farms/[slug]/availability?month=YYYY-MM` — live available slots
- `POST /api/bookings` — guest booking; server-side prices and atomic seat reservation
- `POST /api/bookings/lookup` — booking ID + Indian phone lookup
- `GET /api/bookings/[bookingId]/ticket` — minimal ticket data and QR image
- `GET /api/tickets/[token]/pdf` — optional downloadable/printable PDF ticket
- `GET /api/images/[id]` — immutable streaming of a public approved-farm GridFS image
- `POST /api/farms/[id]/images` — owner/admin-protected GridFS image upload (proxied to the existing API)
- `POST /api/owners/check-in` — owner-authenticated booking QR verification and one-time farm entry check-in
- `GET|PUT /api/owners/profile` — owner-scoped farm profile read/update; changes sync to the public farm record
- `GET|POST /api/owners/products` — list/create products for the signed-in owner's farm
- `PUT|DELETE /api/owners/products/[id]` — update/delete only that owner's product
- `GET /api/owners/dashboard/analytics` — tenant-scoped booking, visitor, payment and stock summaries
- `GET /api/admin/analytics` — admin-only platform aggregates and collection document counts
- `GET /api/admin/products` — admin-only product moderation queue
- `POST /api/admin/products/[id]/review` — approve/reject a pending product

English is the current interface language. `lib/i18n.ts` defines the English/Malayalam/Tamil locale keys with English fallback, ready for translation without changing booking logic.

The booking QR opens `/ticket/[token]` and uses `NEXT_PUBLIC_SITE_URL` when configured; set it to a URL reachable by the phone scanning the ticket. Without it, the QR uses the current request origin, so a `localhost` URL will only work on that same device.

## Existing services and limits

Owner and admin login/approval remain in the existing Node API. Its in-memory sessions are not suitable for horizontally scaled production; use a shared session store before deploying multiple API instances. Farm booking setup, slot generation and public customer APIs use MongoDB directly.

Payment is pay-at-farm only for now. Google Pay/PhonePe or Razorpay integration can be added after agreeing on the payment workflow with farm owners. QR scanning is available to authenticated farm owners; separate staff accounts, subscription billing and offline Flutter synchronization are not implemented.
