# Festevent

**Festevent** (`rahawebcompany-ui/festevent`) is a festival operations & competition management Work OS built with **Expo Router** (React 19 + React Native Web + NativeWind), designed with a crisp **monday.com Work OS** interface, and powered by **Cloudflare Workers + Cloudflare D1** (`festevent-api`) for deployment on **Cloudflare Pages** (`festevent.pages.dev`).

## Live Environments & Auto-Deploy

- **Live Frontend (Cloudflare Pages)**: `https://festevent.pages.dev`
- **Live Backend (Cloudflare Workers + D1)**: `https://festevent-api.rahawebcompany.workers.dev`
- **Automatic Deployment on Push**: Configured via [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml), triggered automatically on push to `main` (and manual `workflow_dispatch`), requiring only the `CLOUDFLARE_API_TOKEN` GitHub Actions repository secret.

---

## Architecture Overview

- **Frontend (`/src`, `/public`)**: Expo Router single-page web application (`output: "single"`) exporting a static bundle to `dist/`. Includes Admin Work OS boards, Team Leader Portal, Judge Scoring Portal, Stage Management, Smart Announcer, Candidate Profiles, and Public Live Leaderboards.
- **API & Database (`/worker`)**: Standalone Cloudflare Worker (`festevent-api`) built with Hono + TypeScript, backed by **Cloudflare D1** (SQLite) for auth, tenancy, participants, schedules, judging, scoring, results, and media, with optional **Cloudflare R2** object storage.
- **Pages Functions (`/functions`)**: Lightweight Cloudflare Pages Functions proxying public snapshot/media/standings endpoints and dynamic portal manifests.

---

## Local Development

### Prerequisites
- Node.js `22+` and `npm`

### 1. Start the Cloudflare Worker + Local D1 API

```bash
cd worker
npm install

# Initialize local D1 schema and seed demo data
npx wrangler d1 execute festevent-db --local --file=./schema.sql
npx wrangler d1 execute festevent-db --local --file=./seed.sql

# Run local Worker API on http://127.0.0.1:8787
npm run dev
```

Seeded demo accounts (from `worker/seed.sql`):
- **Admin**: `admin@festevent.app` / `admin123`
- **Superadmin**: `superadmin@festevent.app` / `super123`
- **Team Leader**: `tl_demo` / `team123`

### 2. Run the Frontend Web App

In the repository root:

```bash
npm install
cp .env.example .env.local
# Ensure EXPO_PUBLIC_API_URL=http://127.0.0.1:8787 in .env.local

npm run web
```

### 3. Production Build & Typechecks

```bash
# Frontend production bundle -> dist/
npm run build

# Worker typecheck & dry-run bundle check
cd worker
npm run typecheck
npx wrangler deploy --dry-run --outdir=/tmp/festevent-worker-check
```

---

## Cloudflare D1 & Worker Deployment (`festevent-api`)

1. **Create the D1 database**:
   ```bash
   cd worker
   npx wrangler d1 create festevent-db
   ```
   Copy the returned `database_id` into `worker/wrangler.toml` under `[[d1_databases]]`.

2. **Apply schema (and optional seed) to remote D1**:
   ```bash
   npx wrangler d1 execute festevent-db --remote --file=./schema.sql
   # Optional demo seed:
   # npx wrangler d1 execute festevent-db --remote --file=./seed.sql
   ```

3. **Set production secrets & deploy the Worker**:
   ```bash
   npx wrangler secret put JWT_SECRET
   npx wrangler deploy
   ```
   Note the deployed Worker URL (e.g., `https://festevent-api.<your-subdomain>.workers.dev`).
   The Worker uses a D1 session per request and returns its `X-D1-Bookmark`; the API client sends that bookmark on the next request to keep reads consistent with prior writes.

4. **R2 media storage**:
   The Worker binds the R2 bucket named by `bucket_name` in `worker/wrangler.toml`. The deploy workflow checks the configured Cloudflare account and creates the bucket if it is missing. For local development, Wrangler emulates the configured bucket; the Worker retains a D1 fallback when the binding is unavailable.

5. **Tenant AI keys**:
   Tenant administrators add their own Gemini, OpenAI, or Anthropic API key under Admin → Settings → Workspace AI Keys. AI requests use only that tenant's keys; the application does not use a shared provider key. The Worker encrypts tenant keys in D1 using `JWT_SECRET`. Do not put AI provider keys in `EXPO_PUBLIC_*` variables.

6. **Cloudflare DNS and public media**:
   For custom domains, move DNS to Cloudflare only after copying existing records, then connect the frontend/API hostnames through Cloudflare Pages and Workers custom-domain settings. The `festevent-assets` bucket holds both public and private uploads, so do not attach a public R2 custom domain to it: a custom domain makes every object in that bucket publicly readable. Leave `R2_PUBLIC_DOMAIN` empty; public objects are served through the Worker with visibility-aware caching. Use a separate public-only bucket before enabling a direct R2 CDN domain.

---

## Cloudflare Pages Deployment (`festevent.pages.dev`)

See [CLOUDFLARE_PAGES.md](./CLOUDFLARE_PAGES.md) for full details.

1. Connect `rahawebcompany-ui/festevent` in Cloudflare Pages:
   - **Production branch**: `main`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Environment variable**: `NODE_VERSION=22`
2. Set runtime/build variables in Cloudflare Pages:
   - `EXPO_PUBLIC_API_URL` = your deployed `festevent-api` Worker URL
   - `FESTEVENT_API_URL` = your deployed `festevent-api` Worker URL
   - `EXPO_PUBLIC_APP_ORIGIN` = `https://festevent.pages.dev`
   - `EXPO_PUBLIC_POSTHOG_KEY` = the PostHog project key (optional; public project key)
   - `EXPO_PUBLIC_POSTHOG_HOST` = PostHog host, e.g. `https://us.i.posthog.com`
3. Deploy via Git push or manually:
   ```bash
   npm run build
   npx wrangler pages deploy dist --project-name=festevent
   ```
