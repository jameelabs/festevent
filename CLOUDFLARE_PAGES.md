# Cloudflare Pages, R2 Storage & DNS Deployment (`festevent.pages.dev`)

Festevent deploys automatically on every `git push` to `main` via `.github/workflows/deploy.yml`:
1. **`festevent-api` Cloudflare Worker** — connects D1 (`festevent-db`) and **Cloudflare R2 (`festevent-assets`)**, serves edge-cached media, and runs tenant-scoped BYOK AI endpoints (`/api/ai/*`).
2. **Cloudflare Pages (`festevent`)** — serves the Expo Router SPA (`dist/`) with edge security headers (`public/_headers`), redirects (`public/_redirects`), and Pages Functions (`functions/`).

## Automatic GitHub Push Deployment

Your existing `CLOUDFLARE_API_TOKEN` repository secret deploys both the Worker and Pages on push to `main`.

### Optional GitHub Repository Variables (Settings → Secrets and variables → Actions → Variables)

All variables below are optional — defaults work immediately out of the box:

| Variable | Default | Purpose |
| --- | --- | --- |
| `CLOUDFLARE_CUSTOM_DOMAIN` | `ourdomain.com` | Your Cloudflare DNS root domain (automatically allowed in Worker CORS for root & `*.domain` tenant subdomains) |
| `CLOUDFLARE_APP_ORIGIN` | `https://festevent.pages.dev` | Public web origin (e.g. `https://festevent.yourdomain.com`) |
| `CLOUDFLARE_API_ORIGIN` | `https://festevent-api.rahawebcompany.workers.dev` | Custom Worker API origin (e.g. `https://api.yourdomain.com`) |
| `R2_PUBLIC_DOMAIN` | *(empty — served via Worker edge `/api/storage/object/*`)* | Custom R2 public CDN domain (e.g. `assets.yourdomain.com`) |
| `CORS_ORIGINS` | *(default in `worker/wrangler.toml`)* | Comma-separated extra allowed origins |

## Cloudflare R2 Object Storage

- `worker/wrangler.toml` binds `ASSETS_BUCKET` directly to the `festevent-assets` R2 bucket.
- `.github/workflows/deploy.yml` ensures the `festevent-assets` bucket exists before deploying the Worker and builds the frontend with `EXPO_PUBLIC_STORAGE_PROVIDER=r2` and `EXPO_PUBLIC_R2_BUCKET=festevent-assets`.
- Uploads and deletes require authenticated requests (or short-lived HMAC-signed presigned URLs), while public reads are served with `Cache-Control: public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400`, `ETag` / `304`, and `X-Content-Type-Options: nosniff`.
- To serve media directly from Cloudflare R2's edge CDN, attach a custom domain (for example `assets.yourdomain.com`) to the `festevent-assets` bucket in the Cloudflare R2 dashboard and set the `R2_PUBLIC_DOMAIN` GitHub repository variable.

## Cloudflare DNS, Security & Speed Setup

When attaching your custom domain in Cloudflare DNS (orange-cloud **Proxied** enabled):

1. **Web app (Pages)**: Add a Custom Domain in Cloudflare Pages (`yourdomain.com` / `www.yourdomain.com` and optional wildcard `*.yourdomain.com` for tenant portals) → proxied `CNAME` to `festevent.pages.dev`.
2. **API Worker**: Add a Custom Domain in the `festevent-api` Worker settings (`api.yourdomain.com`) — Cloudflare automatically creates the proxied DNS record and TLS certificate.
3. **R2 Assets CDN (optional)**: Connect `assets.yourdomain.com` in R2 → `festevent-assets` → Settings → Public Access → Custom Domains.
4. **Cloudflare Zone Security & Speed Settings**:
   - **SSL/TLS → Overview**: Set encryption mode to **Full (strict)**.
   - **SSL/TLS → Edge Certificates**: Enable **Always Use HTTPS**, **Automatic HTTPS Rewrites**, and **TLS 1.3**.
   - **Speed → Optimization**: Enable **Brotli**, **HTTP/3 (with QUIC)**, and **Early Hints**.
   - **Security Headers & Caching**: Already configured in `public/_headers` (HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and 1-year immutable caching for static assets).

## Tenant BYOK AI (Zero Platform API Key Usage)

- **No platform or owner Gemini API key** is bundled or read from environment variables (`EXPO_PUBLIC_GEMINI_API_KEY` and `GEMINI_API_KEY` fallbacks have been removed).
- Each tenant can attach their own **Gemini**, **OpenAI**, or **Anthropic** API key in **Admin → Settings → API Keys**.
- Keys are encrypted server-side with AES-256-GCM before storage in Cloudflare D1, strictly scoped by `tenant_id`, masked on read (`AIza••••1234`), and never exposed to browsers or other tenants.
