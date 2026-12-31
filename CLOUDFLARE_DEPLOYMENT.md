# Cloudflare Workers Deployment Guide (NewtonBotics Frontend)

This frontend (`Newtonbotics-frontend`) deploys to **Cloudflare Workers** using **OpenNext (`@opennextjs/cloudflare`)** and **Wrangler**, communicating with the Render-hosted Express backend (`https://api.newtonbotics.in`).

## 1. Cloudflare Dashboard Settings
- **Repository:** `Newtonbotics-Org/Newtonbotics-frontend`
- **Production branch:** `main`
- **Worker name:** `newtonbotics-frontend-01` (must match `name` and `WORKER_SELF_REFERENCE.service` in `wrangler.jsonc`)
- **Build command:** `npm run build:cloudflare`
- **Deploy command:** `npm run deploy`
- **Root directory:** Repository root (`/`)

## 2. Environment Variables & Secrets
Configure the following in **Cloudflare Workers → Settings → Variables and Secrets** (and in Build Variables for `NEXT_PUBLIC_*` so Next.js inlines them during `npm run build:cloudflare`):

### Build-time / Public Variables
- `NEXT_PUBLIC_API_URL`: `https://api.newtonbotics.in/api`
- `NEXT_PUBLIC_SITE_URL`: `https://newtonbotics.in`
- `NEXT_PUBLIC_ADMIN_URL`: `https://admin.newtonbotics.in`
- `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`: Cloudinary cloud name
- `NEXT_PUBLIC_CLOUDINARY_API_KEY`: Cloudinary API key

### Runtime Secrets (configure as Encrypted Secrets, never commit)
- `CLOUDINARY_API_SECRET`
- `CLOUDINARY_URL` (optional fallback if cloud name/key/secret are not set individually)

## 3. Render Backend Integration & Custom Domain
- Ensure the Render backend (`https://api.newtonbotics.in`) includes `https://newtonbotics.in` (and any `*.workers.dev` preview origin during testing) in `FRONTEND_URL` / `CORS_ORIGIN`.
- In Cloudflare Workers → **Domains & Routes**, attach custom domain `newtonbotics.in` (and `www.newtonbotics.in` if needed) after verifying the `*.workers.dev` preview.

## 4. Free-Tier Compatibility Notes
- **Worker Bundle Size:** Cloudflare Workers Free plan enforces a **3 MiB** compressed Worker size limit (10 MiB on Paid). Verify bundle size with `npx wrangler deploy --dry-run`.
- **Daily Requests:** Workers Free includes `100,000` requests/day and `10 ms` CPU time per invocation.
- **No Paid Add-ons Required:** `open-next.config.ts` uses the default zero-cost configuration (no R2 bucket, KV, or Durable Objects provisioned).

## 5. Local Preview & Validation
1. Create `.dev.vars` locally (gitignored) with non-public test values if needed.
2. Build and preview locally:
   ```bash
   npm run preview
   ```
3. Run a deployment dry-run:
   ```bash
   npm run build:cloudflare
   npx wrangler deploy --dry-run --outdir=.wrangler/dry-run
   ```

## 6. Troubleshooting & Rollback
- **Error 10143 (`WORKER_SELF_REFERENCE` not found):** Confirm `name` and `services[0].service` in `wrangler.jsonc` both equal `newtonbotics-frontend-01`, and that the Worker in Cloudflare Dashboard is also named `newtonbotics-frontend-01`.
- **Rollback:** In Cloudflare Dashboard → **Workers & Pages → `newtonbotics-frontend-01` → Deployments**, select the previous healthy deployment and click **Rollback to this version**, or revert the commit on `main`.
