# Repository guidelines

- Repository: `https://github.com/rahawebcompany-ui/festevent.git` (default branch: `main`).
- Frontend (`/src`, `/public`): Expo Router single-page web application styled as a monday.com Work OS experience (`npm run build` -> `dist/`, deployed to Cloudflare Pages at `https://festevent.pages.dev`).
- Backend (`/worker`): Cloudflare Workers + D1 (SQLite) API (`festevent-api`) with Hono routing, PBKDF2 + HMAC-SHA256 JWT authentication, D1 query/RPC handlers, and optional R2 object storage.
- Never commit secrets, JWT signing keys, or R2 credentials into `.env` files or `EXPO_PUBLIC_*` variables. Configure production secrets via `wrangler secret put` and Cloudflare Pages environment variables.
- Validate both the frontend build (`npm run build`) and the Worker (`cd worker && npm run typecheck && npx wrangler deploy --dry-run`) before pushing `main`.
