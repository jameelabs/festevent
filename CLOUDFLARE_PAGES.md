# Cloudflare Pages, R2 Storage & DNS Deployment (`festevent.pages.dev`)

Festevent deploys automatically on every `git push` to `main` via `.github/workflows/deploy.yml`:
1. **`festevent-api` Cloudflare Worker** — connects D1 (`festevent-db`) and **Cloudflare R2 (`festevent-assets`)**, serves edge-cached media, and runs tenant-scoped BYOK AI endpoints (`/api/ai/*`).
2. **Cloudflare Pages (`festevent`)** — serves the Expo Router SPA (`dist/`) with edge security headers (`public/_headers`), redirects (`public/_redirects`), and Pages Functions (`functions/`).

## Automatic GitHub Push Deployment

Your existing `CLOUDFLARE_API_TOKEN` repository secret deploys both the Worker and Pages on push to `main`.

### Optional GitHub Repository Variables (Settings → Secrets and variables → Actions → Variables)

## Cloudflare DNS and custom domains

For Cloudflare-managed DNS, add the domain to the same Cloudflare account and point its nameservers to the nameservers Cloudflare assigns. Then add the hostname in **Workers & Pages → festevent → Custom domains** and let Cloudflare provision HTTPS. Do not change nameservers until all existing DNS records (mail, verification, and other services) have been copied to Cloudflare.

Use the Pages custom-domain flow for the frontend hostname. If using a custom API hostname, add it as a Worker custom domain for `festevent-api` and set `EXPO_PUBLIC_API_URL` and `FESTEVENT_API_URL` to that hostname. Keep the existing `workers.dev` and `pages.dev` hostnames available as fallback until custom-domain DNS and HTTPS have been verified.

All variables below are optional — defaults work immediately out of the box:

| Variable | Default | Purpose |
| --- | --- | --- |
| `CLOUDFLARE_CUSTOM_DOMAIN` | `ourdomain.com` | Your Cloudflare DNS root domain (automatically allowed in Worker CORS for root & `*.domain` tenant subdomains) |
| `CLOUDFLARE_APP_ORIGIN` | `https://festevent.pages.dev` | Public web origin (e.g. `https://festevent.yourdomain.com`) |
| `CLOUDFLARE_API_ORIGIN` | `https://festevent-api.rahawebcompany.workers.dev` | Custom Worker API origin (e.g. `https://api.yourdomain.com`) |
| `R2_PUBLIC_DOMAIN` | *(empty — served via Worker `/api/storage/object/*`)* | Leave empty for the mixed-visibility `festevent-assets` bucket. A custom R2 domain exposes every object in its bucket publicly. |
| `CORS_ORIGINS` | *(default in `worker/wrangler.toml`)* | Comma-separated extra allowed origins |

## Cloudflare R2 Object Storage

- `worker/wrangler.toml` binds `ASSETS_BUCKET` directly to the `festevent-assets` R2 bucket.
- `.github/workflows/deploy.yml` ensures the `festevent-assets` bucket exists before deploying the Worker and builds the frontend with `EXPO_PUBLIC_STORAGE_PROVIDER=r2` and `EXPO_PUBLIC_R2_BUCKET=festevent-assets`.
- Uploads and deletes require authenticated requests (or short-lived HMAC-signed URLs). Public reads are allowed only for objects marked public in tenant file metadata or published generated assets; private reads require tenant authorization or a short-lived signed URL. Public responses use cache validators and public cache headers; private responses use `private, no-store`.
- `festevent-assets` contains both public and private objects. Do not attach a public custom domain to this bucket or set `R2_PUBLIC_DOMAIN`; Cloudflare R2 custom domains make the entire bucket publicly readable. For direct R2 CDN delivery, first move public objects to a separate public-only bucket and bind it independently.

- `EXPO_PUBLIC_API_URL` — Public base URL of your deployed `festevent-api` Cloudflare Worker (e.g., `https://festevent-api.<subdomain>.workers.dev`)
- `FESTEVENT_API_URL` — Same Worker URL used server-side by Pages Functions (`functions/api/*`)
- `EXPO_PUBLIC_APP_ORIGIN` — `https://festevent.pages.dev`
- `EXPO_PUBLIC_ENABLE_ONBOARDING` — `true` or `false` (optional)
- `EXPO_PUBLIC_ENABLE_COMMUNICATION_CENTER` — `false` or `true` (optional)
- `EXPO_PUBLIC_CUSTOM_RENDERER_ENABLED` — `false` or `true` (optional)
- `EXPO_PUBLIC_STORAGE_PROVIDER` — `r2` (optional; falls back to D1 `storage_objects` in local dev)
- `EXPO_PUBLIC_R2_BUCKET` — `festevent-assets` (optional)
- `EXPO_PUBLIC_R2_PUB_DOMAIN` — Leave unset for the mixed-visibility bucket; only configure with a separate public-only R2 bucket.
- `EXPO_PUBLIC_ADMIN_WEB_PUSH_VAPID_PUBLIC_KEY` — Public VAPID key for web push (optional)
## Cloudflare DNS, Security & Speed Setup

When attaching your custom domain in Cloudflare DNS (orange-cloud **Proxied** enabled):

1. **Web app (Pages)**: Add a Custom Domain in Cloudflare Pages (`yourdomain.com` / `www.yourdomain.com` and optional wildcard `*.yourdomain.com` for tenant portals) → proxied `CNAME` to `festevent.pages.dev`.
2. **API Worker**: Add a Custom Domain in the `festevent-api` Worker settings (`api.yourdomain.com`) — Cloudflare automatically creates the proxied DNS record and TLS certificate.
3. **R2 Assets CDN (optional)**: Do not connect a public domain directly to the mixed-visibility `festevent-assets` bucket. Use a separate public-only bucket if direct R2 CDN delivery is required.
4. **Cloudflare Zone Security & Speed Settings**:
   - **SSL/TLS → Overview**: Set encryption mode to **Full (strict)**.
   - **SSL/TLS → Edge Certificates**: Enable **Always Use HTTPS**, **Automatic HTTPS Rewrites**, and **TLS 1.3**.
   - **Speed → Optimization**: Enable **Brotli**, **HTTP/3 (with QUIC)**, and **Early Hints**.
   - **Security Headers & Caching**: Already configured in `public/_headers` (HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and 1-year immutable caching for static assets). If adding a Worker cache rule for `/api/storage/object/*`, respect origin cache headers so private responses marked `private, no-store` are never cached.

## Tenant BYOK AI (Zero Platform API Key Usage)

- **No platform or owner AI API key** is bundled or read from environment variables.
- Each tenant can attach their own **Gemini, OpenAI, or Anthropic API keys** in **Admin → Settings → Workspace AI Keys**.
- Keys are encrypted server-side with AES-256-GCM before storage in Cloudflare D1, strictly scoped by `tenant_id`, masked on read, and never exposed in full to browsers or other tenants.
