# Gina Haya — Production Deployment Guide

## Pre-deploy checklist

- [ ] All environment variables set in Cloudflare Pages dashboard
- [ ] All environment variables set in Railway dashboard
- [ ] Supabase production project created (separate from dev)
- [ ] All migrations run on production DB (`pnpm db:migrate`)
- [ ] Calendar data seeded (`pnpm db:seed-calendar-placeholder`)
- [ ] Plants data seeded (`pnpm db:seed-plants`)
- [ ] Google OAuth configured with production domain (`https://gina-haya.com`)
- [ ] Migration `046_dodo_payments.sql` run on the production DB
- [ ] Dodo Payments webhook configured with production URL (`https://api.gina-haya.com/api/billing/dodo/webhook`)
- [ ] Resend domain verified (`gina-haya.com`)
- [ ] Custom domain configured in Cloudflare Pages

---

## Environment variables

### Cloudflare Pages (web frontend)

| Variable | Description |
|---|---|
| `SKIP_DEPENDENCY_INSTALL` | `true` — skip Cloudflare's automatic install; the build command installs with pnpm itself |
| `VITE_API_URL` | Production API base URL, e.g. `https://api.gina-haya.com` |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable key |
| `VITE_ADMIN_EMAIL` | Admin account email |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `VITE_WEB_CHECKOUT_ENABLED` | `true` shows website Subscribe / Buy buttons (Dodo Payments); anything else shows the Google Play buttons |

### Railway (API backend)

| Variable | Description |
|---|---|
| `PORT` | Port to bind (Railway sets this automatically) |
| `NODE_ENV` | `production` |
| `ANTHROPIC_API_KEY` | Anthropic API key for Moosh |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side only) |
| `JWT_SECRET` | Secret for signing JWTs |
| `RESEND_API_KEY` | Resend API key for transactional email |
| `WEB_CHECKOUT_ENABLED` | `true` allows new website checkouts / plan changes (Dodo); anything else → 503 `web_checkout_disabled` |
| `DODO_PAYMENTS_API_KEY` | Dodo Payments API key |
| `DODO_PAYMENTS_WEBHOOK_SECRET` | Signing secret of the Dodo webhook endpoint (Standard Webhooks) |
| `DODO_PAYMENTS_ENVIRONMENT` | `test_mode` or `live_mode` |
| `WEB_BASE_URL` | Optional. Website base for checkout return URLs (default `https://www.gina-haya.com`) |
| `APP_URL` | `https://gina-haya.com` |

---

## Step-by-step deployment

### 1. Supabase — production project

1. Create a new Supabase project at [supabase.com](https://supabase.com) (keep dev and prod separate).
2. Copy the project URL and keys into Railway + Cloudflare Pages dashboards.
3. Run migrations against the production DB:
   ```bash
   # Set env vars locally pointing at prod DB, then:
   pnpm db:migrate
   ```
4. Seed initial data:
   ```bash
   pnpm db:seed-calendar-placeholder
   pnpm db:seed-plants
   ```
5. In Supabase dashboard → Authentication → Providers → Google: enable and paste your Google OAuth credentials.
6. Add `https://gina-haya.com` and `https://gina-haya.com/**` to the allowed redirect URLs.

### 2. Railway — API backend

Build and deploy are configured in code by **`/railway.toml`** (the only Railway
config file). It uses the **Dockerfile builder** with `packages/api/Dockerfile`:

- Base image `node:22-alpine`, pnpm `9.15.0` (same as `packageManager` in the root `package.json`).
- Installs the workspace (`shared`, `api`, `i18n` manifests), then builds `shared` → `i18n` → `api`.
- Starts with `node packages/api/dist/index.js` (`startCommand` in `railway.toml`).
- `watchPatterns` in `railway.toml` limit redeploys to changes under `packages/api/**`,
  `packages/shared/**`, `packages/i18n/**` and the Dockerfile — web-only commits don't redeploy the API.
- `.dockerignore` (repo root) keeps `packages/web`, `node_modules` and `.env*` out of the build context.
- To force a full rebuild when a deploy seems to run stale code, bump `ARG CACHE_BUST` in the Dockerfile.

Setup:

1. Create a Railway project and connect this GitHub repo; keep the root directory at `/` (monorepo root).
2. Railway picks up `/railway.toml` automatically (service → Settings → Build shows the Dockerfile builder).
3. Add all Railway environment variables from the table above in the Railway dashboard.
4. Set a custom domain in Railway → Settings → Domains: `api.gina-haya.com`.
5. Confirm the API is up: `curl https://api.gina-haya.com/health`

### 3. Cloudflare Pages — web frontend

1. In Cloudflare → Workers & Pages → Create → Pages → connect this GitHub repo.
2. Build settings:
   - Framework preset: None
   - Build command:
     ```
     npx pnpm@9.15.0 install --no-frozen-lockfile && npx pnpm@9.15.0 --filter @gina-haya/web build
     ```
   - Build output directory: `packages/web/dist`
   - Root directory: `/` (repo root)
3. Add the Cloudflare Pages environment variables from the table above (`SKIP_DEPENDENCY_INSTALL=true`, `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable key), `VITE_ADMIN_EMAIL`).
4. Set `VITE_API_URL` to `https://api.gina-haya.com`.
5. Deploy. The project is also reachable at `https://gina-haya.pages.dev` (allowed in the API's default CORS origins).
6. Add custom domains in Pages → Custom domains: `gina-haya.com` + `www.gina-haya.com`.
7. DNS: `gina-haya.com` DNS is hosted on Cloudflare (nameservers were changed at the registrar, JetServer, to Cloudflare's).
8. `gina-haya.com` redirects to `www.gina-haya.com` via a Cloudflare redirect rule (Rules → Redirect Rules).

### 4. Dodo Payments — website payments and webhook

Dodo Payments is the Merchant of Record for purchases made on the WEBSITE (plans via
`POST /api/billing/checkout`, report packs via `POST /api/shop/checkout`). Google Play
Billing in the Android app is separate and unchanged.

1. Run `packages/api/src/db/migrations/046_dodo_payments.sql` in the Supabase SQL Editor.
2. In Dodo, the 12 products must exist with these names (matched case-insensitively;
   any dash type): `Grower – Monthly`, `Grower – Yearly`, `Gardener – Monthly`,
   `Gardener – Yearly`, `Professional – Monthly`, `Professional – Yearly`,
   `Analysis And Full Report – 3 Pack` / `6 Pack` / `12 Pack`,
   `Tracker Report – 3 Pack` / `6 Pack` / `12 Pack`. Product IDs are looked up by name
   on API startup and every 6 h; if any is missing, the log lists it and both checkout
   endpoints answer `503 payments_unavailable` (the rest of the API is unaffected).
3. Developer → Webhooks → add endpoint `https://api.gina-haya.com/api/billing/dodo/webhook`;
   copy its signing secret to Railway `DODO_PAYMENTS_WEBHOOK_SECRET`. Events handled:
   `payment.succeeded`, `payment.failed`, `refund.succeeded`, `subscription.active`,
   `subscription.renewed`, `subscription.plan_changed`, `subscription.updated`,
   `subscription.on_hold`, `subscription.failed`, `subscription.past_due`,
   `subscription.paused`, `subscription.cancelled`, `subscription.expired`.
4. Turn it on with `WEB_CHECKOUT_ENABLED=true` (Railway) and `VITE_WEB_CHECKOUT_ENABLED=true`
   (Cloudflare Pages). After paying, Dodo returns the user to `/billing?status=success`
   (plans) or `/shop?status=success` (packs).

### Guided manuals — clips and voice (local, after a manual changes)

Manual data ships with the API (`packages/shared/data/manuals/`). Clips, posters and
voice lines live in the public Supabase Storage bucket `manuals`, produced locally by
`packages/manual-studio` (render → voice → upload; see its README). That package is
never built by Cloudflare Pages or Railway. Optional: to skip installing its Remotion
dependencies on Cloudflare, the install step can be narrowed to
`npx pnpm@9.15.0 install --no-frozen-lockfile --filter @gina-haya/web...`.

### 5. Resend — transactional email

1. In the Resend dashboard → Domains → Add `gina-haya.com`.
2. Add the DNS records Resend provides (MX + TXT/DKIM).
3. Wait for verification (usually minutes).
4. Copy the API key into Railway as `RESEND_API_KEY`.

### 6. Google OAuth — production credentials

1. In Google Cloud Console → Credentials → OAuth 2.0 Client:
   - Authorised JavaScript origins: `https://gina-haya.com`
   - Authorised redirect URIs: `https://<supabase-project>.supabase.co/auth/v1/callback`
2. Copy the client ID into Cloudflare Pages as `VITE_GOOGLE_CLIENT_ID`.

---

## Post-deploy smoke tests

Run these manually after every production deploy:

- [ ] `GET https://api.gina-haya.com/health` → `{ "status": "ok", "db": "ok" }`
- [ ] `GET https://gina-haya.com/` → landing page loads, Hebrew RTL
- [ ] `GET https://gina-haya.com/plants` → plants encyclopedia loads
- [ ] Sign up with email → onboarding wizard appears
- [ ] Sign in with Google → redirects to `/calendar`
- [ ] `/calendar` → today's biodynamic score visible
- [ ] `/moosh` → chat sends a message, Moosh responds
- [ ] Railway logs show `[dodo/catalog] all 12 products mapped`
- [ ] (web checkout on) Upgrade flow → Dodo checkout opens; after paying, `/billing?status=success` shows the new plan
- [ ] (web checkout on) Shop → buy a credit pack → Dodo checkout opens; `/shop?status=success` shows the credits
- [ ] Railway logs show `[dodo/webhook] …` lines for those purchases (no `verification failed`)
- [ ] Daily tip email → verify test send in Resend dashboard

---

## Possible later cleanup

- `users.stripe_customer_id` (migration 035) is no longer read or written by any code (Stripe was
  replaced by Lemon Squeezy, now Dodo Payments). It can be dropped in a future migration.

## Rollback

Cloudflare Pages: instant rollback via Workers & Pages → project → Deployments → select a previous deployment → Rollback.

Railway: redeploy a previous deployment from the Railway dashboard or push a revert commit to `main`.
