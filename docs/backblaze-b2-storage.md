# Private Backblaze B2 storage

The Worker uses Backblaze's S3-compatible API for uploads, verification, downloads, and deletion. Keep the B2 bucket private; the Worker signs requests with AWS Signature Version 4, so no public bucket or browser-visible B2 key is needed.

## Worker configuration

Set `B2_BUCKET_NAME`, `B2_REGION`, and optionally `B2_CDN_DOMAIN` in `worker/wrangler.toml` or the matching Cloudflare/GitHub deployment variables. `B2_CDN_DOMAIN` must be a Cloudflare-routed hostname for this Worker (for example, `assets.example.com`), not a direct B2 URL. Requests to `/file/:key` are served only when D1 marks that object public.

The GitHub deployment workflow requires a `B2_REGION` repository variable and accepts optional `B2_BUCKET_NAME` and `B2_CDN_DOMAIN` variables. Configure the Worker secrets below in Cloudflare before deploying the Worker.

Set the B2 application key as Worker secrets; do not put credentials in `wrangler.toml`, `.dev.vars`, frontend variables, or Git:

```sh
cd worker
npx wrangler secret put B2_KEY_ID
npx wrangler secret put B2_APPLICATION_KEY
```

Use an application key restricted to the intended bucket with the read, write, and delete capabilities required by this API. Configure the bucket's actual region in `B2_REGION`; the example `festevent-assets` name in the config must match the private B2 bucket.

Apply the D1 schema with `npm run db:migrate:remote` for a new database. Deployments apply the additive public-file lookup indexes from `migrations/0002_public_file_cache_indexes.sql`.

## CDN behavior

`GET /file/:key` verifies the D1 public-visibility record before consulting `caches.default`, preventing private objects from being made public by a cache hit. On a miss it fetches the object from private B2 using a signed request, responds with `Cache-Control: public, max-age=31536000`, and stores successful responses at the edge. Upload and delete operations invalidate the matching edge cache entry. Keep object keys content-addressed or otherwise immutable when possible because clients may cache public URLs for one year.

Signed and private downloads continue to use `/api/storage/object/:key`; they are not stored in the shared edge cache.
