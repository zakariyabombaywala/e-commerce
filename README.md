# VESTRA — Fashion E-commerce

Fashion store for India (₹ INR via **Razorpay**: UPI, cards, netbanking, wallets, COD) and international customers ($ USD via **Stripe**: cards, Apple Pay, Google Pay).

| Part | Stack |
|---|---|
| `client/` | React 19 (Vite), Tailwind CSS v4, React Router 7, Zustand |
| `server/` | Node 24, Express 5, Drizzle ORM, SQLite/libSQL, Zod, JWT (httpOnly cookie), bcrypt, Stripe SDK, Nodemailer, PDFKit |

## Run it locally

```bash
# 1) API — first time only: creates server/.env (random secrets + admin login), database and demo data
cd server
npm install
npm run setup
npm run dev          # http://localhost:4000

# 2) Storefront + admin (second terminal)
cd client
npm install
npm run dev          # http://localhost:5173
```

Logins for local testing are in `server/.env` (`ADMIN_*` opens **/admin**, `DEMO_CUSTOMER_*` has past orders).
`npm run db:seed` resets the demo data. With `PAYMENTS_MODE=mock` (default) payments are simulated.

---

## Free public demo (Render)

`render.yaml` deploys the whole app (storefront + admin + API) as **one free web service** with `DEMO_MODE=true`:
- demo data is re-seeded on every start and **every 3 hours** (`DEMO_RESET_HOURS`)
- **"Try as Admin / Try as Customer"** buttons on `/login` (no passwords shared)
- the shared demo accounts can't be edited or deleted; image uploads are off (paste image URLs instead)
- a banner tells visitors it's a demo; payments are simulated, or use **Razorpay test mode** if you add test keys

**Deploy:**
1. Sign in at render.com with GitHub.
2. **New → Blueprint** → choose this repository → **Apply**.
3. Optional: when asked for `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`, paste your **test** keys (or leave them blank for simulated payments).
4. The first build takes ~3–5 minutes. Your demo URL looks like `https://vestra-store.onrender.com`.

Free-plan notes: the service sleeps after ~15 minutes without visitors, and the next visit takes ~30–60 s to wake it.
To keep it awake for client reviews, ping `https://YOUR-URL/api/health` every 10 minutes with a free monitor (UptimeRobot, cron-job.org).
Every `git push` to `main` redeploys automatically.

---

## Phase 3 — Payments, emails, invoices, go-live ✅

### How payments work
1. Checkout sends the bag to `POST /api/orders`. The server re-prices everything, reserves stock and creates the order as **Awaiting payment**.
2. `POST /api/payments/:id/start` tells the browser which gateway to open:
   - **INR → Razorpay Checkout** modal (UPI, cards, netbanking, wallets). On success the server checks the **signature**, fetches the payment from Razorpay, confirms amount and currency, and captures it if needed.
   - **USD → Stripe Checkout** hosted page. On return the server retrieves the session and confirms it's paid.
3. **Webhooks** (`/api/webhooks/razorpay`, `/api/webhooks/stripe`) confirm payments even if the shopper closes the tab. They're signature-checked and idempotent, so retries are safe.
4. Unpaid orders are cancelled after `PENDING_ORDER_MINUTES` (default 30) and their stock is released. Before cancelling, the server asks the gateway whether money actually arrived.
5. **Refunds**: from **Admin → Order → Payment → Refund** (full or partial, through the gateway). When a customer cancels a paid order, it's refunded automatically.

Card numbers never touch this server: the gateways' PCI-DSS compliant pages handle them.

### Emails
Order confirmation, shipping/status updates (when "Email the customer" is ticked in admin), refunds and password reset.
Set **either** SMTP (Gmail Workspace, Zoho, Amazon SES, Brevo…) **or** `RESEND_API_KEY`. With neither set, emails print in the server console.

### GST invoices
- PDF from **My account → Order → Invoice** and **Admin → Order → GST invoice**.
- Invoice numbers are consecutive per financial year: `VST/26-27/00001` (max 16 characters, as GST rules require).
- Tax is worked back out of GST-inclusive prices. Delivery in your own state → CGST + SGST; other states → IGST; USD orders → export invoice (zero-rated under LUT).
- Rates and HSN codes are in `server/src/config.js` → `gst` (apparel/footwear 5% ≤ ₹2,500 per piece, else 18%). You can override the HSN code per product in the admin editor. **Have your CA confirm the rates before launch.**

### SEO & analytics
- When the server hosts the storefront, it adds real `<title>`, description, Open Graph and **Product JSON-LD** to every product page, so Google and WhatsApp/Instagram link previews show product info.
- `/sitemap.xml` and `/robots.txt` are generated from the catalog.
- Google Analytics 4 (`VITE_GA_ID` in `client/.env.local`) loads **only after** the visitor accepts cookies.

---

## Going live — step by step

### 1. Payment gateways (start with TEST keys)
**Razorpay** (India): sign up → complete KYC → **Settings → API Keys** → copy `rzp_test_…` key id + secret.
**Webhooks** → add `https://YOUR-DOMAIN/api/webhooks/razorpay`, choose a secret, and enable `payment.captured`, `payment.failed`, `order.paid` and `refund.processed`.

**Stripe** (international): **Developers → API keys** → `sk_test_…`. **Developers → Webhooks** → add `https://YOUR-DOMAIN/api/webhooks/stripe` with `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired` and `charge.refunded` → copy the signing secret `whsec_…`.
For local webhook testing: `stripe listen --forward-to localhost:4000/api/webhooks/stripe`.

Then in `server/.env`:
```
PAYMENTS_MODE=live
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```
Test with Razorpay's test UPI ID / cards and Stripe's `4242 4242 4242 4242`. When everything works, switch to **live** keys.

### 2. Business & email details
Fill in `BUSINESS_*` (legal name, GSTIN, address, **state**, LUT number for exports), `MAIL_FROM` and SMTP/Resend in `server/.env`.
Update `client/src/config/site.js` (name, contact, grievance officer) and have a lawyer review the legal pages.

### 3. Database
SQLite works well on a single server with a persistent disk. To use a managed database instead:
- **Turso** (same code): `DATABASE_URL=libsql://your-db.turso.io` + `DATABASE_AUTH_TOKEN`
- **PostgreSQL**: port `server/src/db/schema.js` to `drizzle-orm/pg-core` (the routes don't change)

Run `npm run db:migrate` on deploy (the Docker image does this automatically). **Never run `db:seed` in production** (it refuses to).

### 4. Deploy (one server hosts the API + storefront)
```bash
docker build -t vestra .
docker run -p 4000:4000 --env-file server/.env.production \
  -v vestra-data:/app/server/data -v vestra-uploads:/app/server/uploads vestra
```
Works on Railway, Render, Fly.io, DigitalOcean, AWS Lightsail or any VPS. Put it behind HTTPS (the platform's TLS, Caddy or Nginx) and set:
```
NODE_ENV=production
CLIENT_URL=https://www.yourstore.com
SERVE_CLIENT=true
JWT_SECRET=<48+ random characters>
```
Production refuses to start with mock payments or a missing `JWT_SECRET`.

### Launch checklist
- [ ] Test keys: successful, failed and cancelled payments for UPI, card and Stripe; refunds; webhooks show "200" in both dashboards
- [ ] Live keys swapped in, webhooks re-created for live mode
- [ ] Real business details, GSTIN, HSN/GST rates confirmed by your CA
- [ ] Email delivery: SPF/DKIM set up for your sending domain
- [ ] Legal pages reviewed; grievance officer details filled in
- [ ] Real product photos uploaded (the demo uses Unsplash)
- [ ] Backups for `server/data` + `server/uploads` (or a managed DB + Cloudinary/S3)
- [ ] Google Search Console: submit `/sitemap.xml`

## Ideas for later
Shiprocket/Delhivery shipping API (auto AWB + tracking), WhatsApp/SMS notifications (MSG91, Gupshup, Twilio), Cloudinary image hosting, credit notes for refunds, abandoned-cart emails, loyalty points, product videos, wishlists synced to accounts.
