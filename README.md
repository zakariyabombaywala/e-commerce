# VESTRA — Fashion E-commerce

Fashion store for India (₹ INR via **Razorpay**: UPI, cards, netbanking, wallets, COD) and international customers ($ USD via **Stripe**: cards, Apple Pay, Google Pay).

| Part | Stack |
|---|---|
| `client/` | React 19 (Vite), Tailwind CSS v4, React Router 7, Zustand |
| `server/` | Node 24, Express 5, **MongoDB + Mongoose**, Zod, JWT (httpOnly cookie), bcrypt, Stripe SDK, Nodemailer, PDFKit |

A **MERN** stack: MongoDB, Express, React, Node.

## Run it locally

```bash
# 1) API — first time only: creates server/.env (random secrets + admin login) and loads demo data
cd server
npm install
npm run setup
npm run dev          # http://localhost:4000

# 2) Storefront + admin (second terminal)
cd client
npm install
npm run dev          # http://localhost:5173
```

No MongoDB installation needed: when `MONGODB_URI` is empty, the API starts a private local MongoDB on port 27117 and keeps its data in `~/.vestra/mongo` (your user folder). The first run downloads the MongoDB server (once, about 800 MB). To use Atlas locally instead, put your connection string in `MONGODB_URI`.

Logins for local testing are in `server/.env` (`ADMIN_*` opens **/admin**, `DEMO_CUSTOMER_*` has past orders).
`npm run db:seed` resets the demo data. With `PAYMENTS_MODE=mock` (default) payments are simulated.

---

## Free deploy: Cloudflare Pages + Render + MongoDB Atlas

| Piece | Free service | What it runs |
|---|---|---|
| Storefront + admin UI | **Cloudflare Pages** | `client/` (static React build + small proxy functions) |
| API | **Render** (free web service) | `server/` (Express) |
| Database + product images | **MongoDB Atlas** (free M0, 512 MB) | data persists across restarts |

Visitors only ever open the **Cloudflare** address. Cloudflare forwards `/api/*`, `/uploads/*`, `/sitemap.xml` and `/robots.txt` to Render (`client/functions/`), so the login cookie is first-party and there's no CORS. Product pages get real titles, images and Google Product data injected at the edge.

**Demo mode** (`DEMO_MODE=true`, set in `render.yaml`):
- "Try as Admin / Try as Customer" buttons on `/login`, with no passwords shared
- demo data restores itself every 3 hours (`DEMO_RESET_HOURS`); the shared demo accounts can't be edited and uploads are off
- a banner explains it's a demo; payments are simulated, or Razorpay **test mode** if you add test keys

### Step 1 — MongoDB Atlas (database)
1. Sign up at mongodb.com/atlas → create a **free M0** cluster (any region near your Render region).
2. **Database Access** → add a user with a strong password (role: *Read and write to any database*).
3. **Network Access** → *Add IP address* → `0.0.0.0/0`. Render's free plan has no fixed IP; access is still protected by the user/password.
4. **Connect → Drivers** → copy the `mongodb+srv://…` string and put your password in it.

### Step 2 — Render (API)
1. render.com → sign in with GitHub → **New → Blueprint** → choose this repo → it reads `render.yaml`.
2. Fill in the values it asks for:
   - `MONGODB_URI`: the Atlas string from step 1
   - `PROXY_SECRET`: any long random text (also used in step 3)
   - `CLIENT_URL`: leave as `https://vestra.pages.dev` for now and update it after step 3
   - `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`: optional **test** keys
3. **Apply**. When it's live, open `https://YOUR-API.onrender.com/api/health`. It should say `"db":"connected"`. The first start loads the demo data automatically.

### Step 3 — Cloudflare (storefront)
Cloudflare's dashboard may create a **Worker** instead of a Pages project. Both work:
- **Worker** ( + ): Root directory  · Build command  · Deploy command 
╭─────────────────────────────────╮
│ Did you mean "wrangler deploy"? │
╰─────────────────────────────────╯

wrangler

COMMANDS
  wrangler docs [search..]        📚 Open Wrangler's command documentation in your browser
  wrangler complete [shell]       ⌨️ Generate and handle shell completions

  wrangler email                  Manage Cloudflare Email services [open beta]

ACCOUNT
  wrangler auth                   🔐 Manage authentication
  wrangler login                  🔓 Login to Cloudflare
  wrangler logout                 🚪 Logout from Cloudflare
  wrangler whoami                 🕵️ Retrieve your user information

COMPUTE & AI
  wrangler agent-memory           🧠 Manage Agent Memory namespaces [private beta]
  wrangler ai                     🤖 Manage AI models
  wrangler ai-search              🔍 Manage AI Search instances [open beta]
  wrangler browser                🌐 Manage Browser Run sessions [open beta]
  wrangler containers             📦 Manage Containers
  wrangler delete [name]          🗑️ Delete a Worker from Cloudflare
  wrangler deploy [path]          🆙 Deploy a Worker to Cloudflare
  wrangler deployments            🚢 List and view the current and past deployments for your Worker
  wrangler dev [script]           👂 Start a local server for developing your Worker
  wrangler dispatch-namespace     🏗️ Manage dispatch namespaces
  wrangler flagship               🚩 Manage Flagship apps and feature flags [open beta]
  wrangler init [name]            📥 Initialize a basic Worker
  wrangler pages                  ⚡️ Configure Cloudflare Pages
  wrangler preview [script]       👀 Create a Preview deployment of the current Worker [open beta]
  wrangler queues                 📬 Manage Workers Queues
  wrangler rollback [version-id]  🔙 Rollback a deployment for a Worker
  wrangler secret                 🤫 Generate a secret that can be referenced in a Worker
  wrangler setup                  🪄 Setup a project to work on Cloudflare
  wrangler tail [worker]          🦚 Start a log tailing session for a Worker
  wrangler triggers               🎯 Updates the triggers of your current deployment [experimental]
  wrangler types [path]           📝 Generate types from your Worker configuration
  wrangler versions               🫧 List, view, upload and deploy Versions of your Worker to Cloudflare
  wrangler vpc                    🌐 Manage VPC [open beta]
  wrangler workflows              🔁 Manage Workflows

STORAGE & DATABASES
  wrangler artifacts              🧱 Manage Artifacts namespaces and repos [open beta]
  wrangler basin                  🏞️ Manage Basin products
  wrangler d1                     🗄️ Manage Workers D1 databases
  wrangler hyperdrive             🚀 Manage Hyperdrive databases
  wrangler k2                     ⛰️ Manage K2 streams [open beta]
  wrangler kv                     🗂️ Manage Workers KV Namespaces
  wrangler r2                     📦 Manage R2 buckets & objects
  wrangler secrets-store          🔐 Manage the Secrets Store [open beta]
  wrangler vectorize              🧮 Manage Vectorize indexes

NETWORKING & SECURITY
  wrangler cert                   🪪 Manage client mTLS certificates and CA certificate chains used for secured connections [open beta]
  wrangler mtls-certificate       🪪 Manage certificates used for mTLS connections
  wrangler tunnel                 🚇 Manage Cloudflare Tunnels [experimental]
  wrangler turnstile              🛡️ Manage Turnstile widgets [alpha]

GLOBAL FLAGS
  -c, --config          Path to Wrangler configuration file  [string]
      --cwd             Run as if Wrangler was started in the specified directory instead of the current working directory  [string]
  -e, --env             Environment to use for operations, and for selecting .env and .dev.vars files  [string]
      --env-file        Path to an .env file to load - can be specified multiple times - values from earlier files are overridden by values in later files  [array]
  -h, --help            Show help  [boolean]
      --install-skills  Install Cloudflare skills for detected AI coding agents before running the command  [boolean] [default: false]
      --profile         Use a specific auth profile  [string]
  -v, --version         Show version number  [boolean]

Please report any issues to https://github.com/cloudflare/workers-sdk/issues/new/choose. Then **Settings → Variables and secrets**:  (Text) and  (Secret). Custom domain: **Settings → Domains & Routes → Add → Custom domain**. The Worker name must match  in  ().
- **Pages** (): steps below.

#### Pages
1. dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** → choose this repo.
2. Build settings: **Framework preset** *None* · **Root directory** `client` · **Build command** `npm run build` · **Output directory** `dist`.
3. **Environment variables**: `API_ORIGIN` = `https://YOUR-API.onrender.com`, `PROXY_SECRET` = the same text as on Render, `NODE_VERSION` = `24`.
4. **Save and Deploy** → your demo URL is `https://<project>.pages.dev`.
5. Back on Render, set `CLIENT_URL` to that exact URL (it's used in emails, Stripe redirects and the sitemap) and save.

**Free-plan notes:** Render sleeps after ~15 minutes without visitors. Pages load instantly from Cloudflare, but the first product/API request then takes ~30–60 s while the API wakes. To keep it awake while clients review your proposal, ping `https://YOUR-API.onrender.com/api/health` every 10 minutes with a free monitor (UptimeRobot, cron-job.org).
Every `git push` to `main` redeploys both automatically.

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
MongoDB Atlas: set `MONGODB_URI`. Indexes are created automatically on start; no migrations needed. For a real store, upgrade from the free M0 cluster to one with automatic backups. **Never run `db:seed` in production** (it refuses to unless `DEMO_MODE=true`).

### 4. Deploy (one server hosts the API + storefront)
```bash
docker build -t vestra .
docker run -p 4000:4000 --env-file server/.env.production \
  vestra                                    # server/.env.production must include MONGODB_URI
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
- [ ] Database backups (Atlas paid tiers include them; images are stored in the database too)
- [ ] Google Search Console: submit `/sitemap.xml`

## Ideas for later
Shiprocket/Delhivery shipping API (auto AWB + tracking), WhatsApp/SMS notifications (MSG91, Gupshup, Twilio), Cloudinary image hosting, credit notes for refunds, abandoned-cart emails, loyalty points, product videos, wishlists synced to accounts.
