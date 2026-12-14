# Cloudflare Pages Deployment (`festevent.pages.dev`)

Festevent is an Expo Router single-page web application (`output: "single"`). Cloudflare Pages serves the generated `dist/` directory. Because there is no top-level `dist/404.html`, Cloudflare Pages automatically falls back to `dist/index.html` for client-side SPA routes (such as `/login`, `/dashboard`, `/participants`, `/team/login`, `/judge`) while honoring `public/_redirects`, `public/_headers`, and `functions/`.

## Connect the GitHub Repository

Create a Cloudflare Pages project connected to `rahawebcompany-ui/festevent` with:

- **Production branch**: `main`
- **Root directory**: `/`
- **Build command**: `npm run build` (or `npm run build:web`)
- **Build output directory**: `dist`
- **Node.js version**: `22` (`NODE_VERSION=22` in Pages environment variables)

## Cloudflare DNS and custom domains

For Cloudflare-managed DNS, add the domain to the same Cloudflare account and point its nameservers to the nameservers Cloudflare assigns. Then add the hostname in **Workers & Pages → festevent → Custom domains** and let Cloudflare provision HTTPS. Do not change nameservers until all existing DNS records (mail, verification, and other services) have been copied to Cloudflare.

Use the Pages custom-domain flow for the frontend hostname. If using a custom API hostname, add it as a Worker custom domain for `festevent-api` and set `EXPO_PUBLIC_API_URL` and `FESTEVENT_API_URL` to that hostname. Keep the existing `workers.dev` and `pages.dev` hostnames available as fallback until custom-domain DNS and HTTPS have been verified.

To preview the built site locally with Pages Functions:

```bash
npm run build
npx wrangler pages dev dist --compatibility-date=2025-04-01
```

## Build & Runtime Environment Variables

Set these in the Cloudflare Pages project's **Production** and **Preview** environment settings. Note that Expo inlines `EXPO_PUBLIC_*` values into the browser bundle—never place private keys or `JWT_SECRET` here.

- `EXPO_PUBLIC_API_URL` — Public base URL of your deployed `festevent-api` Cloudflare Worker (e.g., `https://festevent-api.<subdomain>.workers.dev`)
- `FESTEVENT_API_URL` — Same Worker URL used server-side by Pages Functions (`functions/api/*`)
- `EXPO_PUBLIC_APP_ORIGIN` — `https://festevent.pages.dev`
- `EXPO_PUBLIC_ENABLE_ONBOARDING` — `true` or `false` (optional)
- `EXPO_PUBLIC_ENABLE_COMMUNICATION_CENTER` — `false` or `true` (optional)
- `EXPO_PUBLIC_CUSTOM_RENDERER_ENABLED` — `false` or `true` (optional)
- `EXPO_PUBLIC_STORAGE_PROVIDER` — `r2` (optional; falls back to D1 `storage_objects` in local dev)
- `EXPO_PUBLIC_R2_BUCKET` — `festevent-assets` (optional)
- `EXPO_PUBLIC_R2_PUB_DOMAIN` — Public R2 custom domain (recommended for fast public media delivery; configure the same hostname as the Worker `R2_PUBLIC_DOMAIN` variable)
- `EXPO_PUBLIC_ADMIN_WEB_PUSH_VAPID_PUBLIC_KEY` — Public VAPID key for web push (optional)

## Verify Before Launch

1. Run `npm ci` and `npm run build`.
2. Confirm `dist/index.html`, `dist/_redirects`, `dist/_headers`, and `dist/app-build-info.json` exist, and confirm there is **no** `dist/404.html`.
3. Ensure your `festevent-api` Worker `CORS_ORIGINS` includes `https://festevent.pages.dev` (plus preview `*.festevent.pages.dev` subdomains, which are automatically allowed by `worker/src/utils/cors.ts`).
