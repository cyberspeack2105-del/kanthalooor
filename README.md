# ROOTQ FarmVisit

ROOTQ FarmVisit is a responsive Next.js and MongoDB farm-tourism booking and farm-shop application. Public listings come from ROOTQ-approved farm records and products. Visitors and shoppers use guest flows; owners and administrators continue to use their existing sign-in and approval flow.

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

- `/` presents the published Kanthalloor Berries website. The farm identity, content, activities, seasons, facilities, products and gallery items are read from MongoDB; unpublished content is omitted.
- `/farms` searches and filters approved Kanthalloor listings by experience, price, date availability, visitor count and sort order. Filters are shareable through the URL; results are paginated.
- `/farms/[slug]` shows verified farm details, GridFS photos, pricing, visiting hours, a live monthly availability calendar, directions and a WhatsApp contact link.
- `/book/[slug]` collects a date/time, visitor counts, optional experiences and contact details. Visitors can choose pay-at-farm or direct UPI when the farm has configured its UPI ID. Tourists do not need an account.
- Direct UPI bookings reserve capacity in `pending_verification`. `/booking/[bookingId]` shows the farm's amount-specific UPI QR/intent and a WhatsApp handoff to the farm contact, alongside the separate signed entry-ticket QR. Customers must attach their payment screenshot in WhatsApp themselves; the booking is not confirmed until the owner verifies receipt.
- Cash/pay-at-farm bookings are confirmed on reservation. `/booking/[bookingId]` provides optional PDF export, mobile ticket sharing/saving, calendar and WhatsApp actions. Scanning the entry-ticket QR with a phone camera opens the booking ticket page.
- `/ticket/[token]` validates the signed QR token and opens the corresponding booking ticket page directly on a phone. The QR contains a secure ticket link, not private customer details.
- `/my-booking` looks up a booking using its ID and the phone number supplied when booking.
- `/shop` searches and filters ROOTQ-approved products with live stock; `/shop/products/[id]` shows a product, `/shop/cart` stores a guest cart in the browser, and `/shop/checkout` creates one order per farm.
- Product checkout does not collect money in ROOTQ. It creates a stock-reserving order, then opens each farm's WhatsApp chat with the order summary. The grower sends their UPI/GPay/PhonePe QR or ID; the customer pays in their UPI app and manually shares the screenshot in that WhatsApp chat.
- The farm owner marks a payment verified only after checking the WhatsApp screenshot and advances the order through accepted, preparing, ready and fulfilled. Cancelling an order releases its reserved stock. Customers can look up all farm orders from a checkout reference and their phone number at `/shop/order-status`.
- `/shop/delivery-info` is informational only. Pickup or delivery terms are agreed directly with each farm; ROOTQ does not calculate shipping, book couriers or track deliveries.
- After a booking is confirmed, its ticket page generates a unique signed QR. An authenticated farm owner can scan it from `/farmer/dashboard`; the farm-scoped check-in permits only confirmed bookings for the current Kanthalloor date, records entry atomically once, and displays the customer's contact details, visitor counts, selected experiences, payment status and price breakdown. A farm-wide QR is not used to reveal booking data.

The server validates every booking with Zod, recomputes prices, checks farm/tenant scope and lead time, and reserves slot capacity using one conditional MongoDB update. Idempotency keys protect retries. Indian phone numbers are normalized to `+91`. Direct UPI uses a standard UPI intent/QR; ROOTQ does not process funds or automatically verify transfers.

## Farmer workspace, products and reporting

Approved owners can edit their farm profile (owner/contact details, farm category/name, description, Kanthalloor address, map link, crops and experiences), manage uploaded farm photos, configure booking prices/open days/time slots and UPI ID, scan booking tickets, verify or reject pending booking payments, and view live booking/visitor/payment/product summaries. The owner/farm contact phone in the profile is used for booking WhatsApp handoffs. Profile edits sync to the canonical `farms` listing and legacy `farm_owners` profile.

Farm produce is stored in the `farm_products` MongoDB collection with `farmId`, `ownerId` and `tenantId` scope, name, category, description, price/unit, stock, GridFS photos, review status and timestamps. Owners can create, edit, upload/remove photos, and delete only their own farm's products. New or edited products and image changes require ROOTQ review; only approved, in-stock products from approved farms appear in the public shop.

Product photos are resized to WebP and stored in the separate `farmProductImages` GridFS bucket. Public image access is allowed only while the matching product and farm are approved.

Guest carts may contain products from multiple farms. Server-side checkout ignores client prices, recalculates each farm order from the current product records, and atomically decrements stock and writes all farm orders in a MongoDB transaction. An idempotency key protects repeat submissions. Orders are stored per farm in `farm_orders` with a shared checkout reference, item/price snapshots, manual payment state and fulfillment state. Stock remains reserved until the farmer fulfills or cancels the order.

The WhatsApp message is a Click-to-Chat handoff only; it cannot attach a payment screenshot automatically. Customers must attach it themselves in the WhatsApp conversation. ROOTQ never reports a product payment as verified from a redirect or customer claim, does not store the screenshot, and does not receive or split seller funds.

Farm profile edits to owner contact, description, crops and experiences sync directly. Changes to the public farm name, category, address or map link are saved as pending changes; ROOTQ Admin must approve them before the public farm identity changes. The owner can continue using the dashboard while the review is pending.

The admin operations view uses MongoDB aggregations for owner/farm approvals, bookings, visitors, verified revenue, amounts due, check-ins, product moderation/stock, subscriptions and data-storage collection counts. Revenue counts only payments marked `verified`; pay-at-farm bookings remain due, not paid.

## ROOTQ farmer subscriptions

ROOTQ Admin configures its subscription-receiving UPI ID and publishes plans (price in INR and duration in days) in the Operations & orders dashboard. Farmers see active plans in `/farmer/dashboard`, request a server-priced ROOTQ UPI QR, pay directly to ROOTQ and upload a JPEG, PNG or WebP payment screenshot. The reference, owner/farm tenant IDs, selected plan snapshot, expected amount and private GridFS proof are stored in `subscription_payment_submissions`.

The Admin payment queue shows the actual farmer, plan, payment reference, current subscription, private proof and recorded review history. It can run local English OCR to extract receipt text, amounts, dates, UPI IDs and transaction references. OCR runs on the ROOTQ API server with locally installed Tesseract data; screenshot contents are not sent to an external AI service. OCR is a reading aid only: this application has no connected bank-statement or GPay Business API, and OCR cannot confirm settlement. Admin must check the actual ROOTQ UPI/bank account and explicitly confirm both receipt and tenant binding before approving. The approval transaction updates that farmer's `farm_subscriptions` record to active and sets its validity dates; renewal time is added after an unexpired subscription. Admin can reject a submission with a reason or request additional proof; the farmer can then replace the screenshot on the same payment request without paying again. Review actions and proof resubmissions are recorded in the payment history. Payment proof images are served only through an Admin-authenticated endpoint.

ROOTQ subscription collection names: `subscription_plans`, `platform_settings`, `subscription_payment_submissions`, `farm_subscriptions`, and GridFS bucket `subscriptionPaymentProofs`. Automated bank reconciliation is not configured.

Subscription plans include server-enforced entitlements for booking management, QR check-in, farm shop/orders and analytics, plus an optional maximum product count (blank means unlimited). ROOTQ Admin sets these when creating a plan and can update them later. Updating a plan updates the entitlement snapshot of its existing active/expired subscriptions and any unpaid payment intents for that plan; paid subscriptions therefore follow current plan configuration. Each approved farmer must have an active or expired subscription record to use gated features. Approved farms with no subscription, or without a given feature, cannot use its owner API; farms without booking entitlement are omitted from public farm discovery and booking, and farms without shop entitlement are omitted from the public product catalog and checkout. Existing plan records without entitlement fields retain all four features and unlimited products until Admin configures them. Under the current ROOTQ policy, expiry is shown to the farmer but does not revoke the entitlements; a missing subscription is not treated as an expired subscription.

## Owner setup and farm photographs

The existing ROOTQ Admin approval process now creates the corresponding farm record. The approved owner can sign in to `/farmer/dashboard` to configure adult/child prices, UPI ID, opening days/hours, slot length and slot capacity. Availability slots are materialized from that owner-configured schedule. The same dashboard's UPI payment review section lists pending guest payments; the owner checks the transfer in their bank/UPI app and the customer's WhatsApp screenshot before verifying or rejecting. Rejection cancels the booking and releases its reserved slot capacity.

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
- `GET /api/subscription-plans` — public list of active ROOTQ farmer plans and configured prices
- `GET /api/owners/subscription` — active plans, current subscription and payment state for the signed-in farm
- `POST /api/owners/subscription/payment-intent` — create/reuse a tenant-scoped ROOTQ UPI payment request and amount-specific QR
- `POST /api/owners/subscription/payments/[paymentId]/proof` — upload the signed-in farmer's payment screenshot
- `GET /api/admin/subscriptions` — ROOTQ subscription plans, settings, live summary and latest 100 payment review records
- `POST /api/admin/subscriptions/settings` — configure/clear the ROOTQ subscription UPI ID
- `POST /api/admin/subscription-plans` and `PATCH /api/admin/subscription-plans/[id]` — create plans and activate/pause them
- `POST /api/admin/subscriptions/payments/[id]/ocr` — local OCR assistance for a submitted receipt
- `GET /api/admin/subscriptions/payments/[id]/proof` — private Admin-only proof image
- `POST /api/admin/subscriptions/payments/[id]/review` — manually approve, reject or request more proof; approval requires explicit ROOTQ account-credit and tenant-binding confirmations
- `GET /api/owners/bookings/payment-review` — authenticated farm-scoped pending UPI booking list
- `PATCH /api/owners/bookings/[bookingId]/payment` — authenticated manual verification or rejection; rejection cancels the booking and releases capacity
- `GET /api/tickets/[token]/pdf` — optional downloadable/printable PDF ticket
- `GET /api/images/[id]` — immutable streaming of an image attached to an approved farm or approved product
- `POST /api/farms/[id]/images` — owner/admin-protected GridFS image upload (proxied to the existing API)
- `POST /api/owners/check-in` — owner-authenticated booking QR verification and one-time farm entry check-in
- `GET|PUT /api/owners/profile` — owner-scoped farm profile read/update; changes sync to the public farm record
- `GET|POST /api/owners/products` — list/create products for the signed-in owner's farm
- `PUT|DELETE /api/owners/products/[id]` — update/delete only that owner's product
- `POST|DELETE /api/owners/products/[id]/images[/imageId]` — owner-scoped product photo management in GridFS
- `GET /api/owners/orders` and `PATCH /api/owners/orders/[orderId]` — farm-scoped order processing and manual payment verification
- `GET /api/admin/farms/profile-reviews` and `POST /api/admin/farms/[id]/profile-review` — admin review of public farm identity changes
- `GET /api/admin/orders` — platform-wide order status overview without customer contact details
- `GET /api/owners/dashboard/analytics` — tenant-scoped booking, visitor, payment and stock summaries
- `GET /api/admin/analytics` — admin-only platform aggregates and collection document counts
- `GET /api/admin/products` — admin-only product moderation queue
- `POST /api/admin/products/[id]/review` — approve/reject a pending product
- `GET /api/store/products` and `GET /api/store/products/[id]` — approved product catalog and details
- `POST /api/store/orders` — rate-limited, idempotent multi-farm guest order checkout with server-calculated prices and stock reservation
- `POST /api/store/orders/lookup` — rate-limited checkout reference + phone order lookup

English is the current interface language. `lib/i18n.ts` defines the English/Malayalam/Tamil locale keys with English fallback, ready for translation without changing booking logic.

The booking QR opens `/ticket/[token]` and uses `NEXT_PUBLIC_SITE_URL` when configured; set it to a URL reachable by the phone scanning the ticket. Without it, the QR uses the current request origin, so a `localhost` URL will only work on that same device.

## Existing services and limits

Owner and admin login/approval remain in the existing Node API. Its in-memory sessions are not suitable for horizontally scaled production; use a shared session store before deploying multiple API instances. Farm booking setup, slot generation and public customer APIs use MongoDB directly.

Farm-visit UPI payments and product orders use direct farm-to-customer UPI coordinated through WhatsApp; ROOTQ does not provide a GPay/PhonePe/Razorpay payment gateway or automated bank reconciliation. Booking customers attach payment screenshots themselves in WhatsApp, and farm owners manually verify transfers. SaaS subscription payments go directly to ROOTQ by UPI and require Admin review; local OCR never approves a transfer automatically. There is no courier integration or shipping calculation. QR scanning is available to authenticated farm owners with the QR check-in entitlement; separate staff accounts and offline Flutter synchronization are not implemented.

## Module 1 — Farmer authentication and dashboard

The farmer portal uses the existing owner accounts in `farm_owners` and the existing Node/MongoDB API conventions.

Routes:

- `/register` — submit farm owner and farm details for ROOTQ review
- `/login` — owner sign-in with password visibility, remember-me and forgot-password entry
- `/forgot-password` — server-backed integration status for password reset
- `/dashboard` — approved farmer workspace for farm profile, subscription, bookings, product/photo CRUD and farm orders
- `/shop`, `/shop/cart`, `/shop/checkout`, `/shop/order-status` — public product browsing, cart, order requests and guest order tracking
- `/notifications` — MongoDB-backed notification inbox

Live dashboard data comes from `bookings`, `farm_products`, the approved `farms` record and `farm_notifications`. It does not seed demo records. Forgot-password requests return integration-ready status until `PASSWORD_RESET_SERVICE_URL` and a reset-email provider are configured. Owner sessions are in memory in the existing API and still require a shared persistent session store for horizontal production deployments.

## Phase 2 — Public farm website and farm management

The public farm website uses the approved farm record and its `farm_website_content` document. Set `WEBSITE_FARM_ID` to the approved farm's MongoDB ObjectId in deployments with multiple farms. If it is unset, the site resolves the approved, non-demo farm named Kanthalloor Berries. No sample website content or visitor reviews are seeded.

Public pages:

- `/` — editable homepage, products, published activities, seasons, gallery, location and verified visitor reviews
- `/about`, `/farm`, `/gallery`, `/experiences`, `/seasons`, `/facilities`, `/contact`

Owner and manager pages:

- `/owner/dashboard`, `/owner/farm-profile`, `/owner/gallery`, `/owner/activities`, `/owner/seasons`, `/owner/facilities`, `/owner/website-content`, `/owner/settings`
- `/manager-login` and `/manager-invite/[token]` support manager sign-in and one-time account activation.

Farm profile fields include village, district, state, six-digit PIN code, coordinates and area. Website content, gallery references, activity details, seasonal records and facilities are validated server-side and scoped to the approved farm. Gallery image uploads reuse the existing optimized WebP/GridFS storage and are limited to images already attached to the farm; video links are restricted to HTTPS YouTube/Vimeo URLs. The contact form uses a honeypot and database-backed rate limiting, then stores enquiries in `farm_contact_enquiries`.

Only reviews in `farm_reviews` with `status: "verified"` and `isPublic: true` are shown. Review collection/verification workflows are not part of this phase, so the testimonial section remains absent until verified reviews exist.

Owners can generate 48-hour, single-use manager invitation links and choose permissions for profile, website content, gallery, activities, seasons and facilities. The link must be shared manually; no email provider is configured. Settings and public owner-information approval remain owner-only. Manager and owner sessions currently follow the existing Node API's in-memory session implementation; configure a shared persistent session store before running multiple API instances or relying on horizontal scaling.
