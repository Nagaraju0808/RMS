# Putting DineFlow online – step by step

DineFlow is one Next.js app and one PostgreSQL database. It runs in two ways:
- **On Vercel** (Option V below) – live updates work by polling the database, or instantly through Pusher.
- **On your own server / Docker** (Options A and B) – live updates use Socket.IO on the same server.

## Option V – Vercel
1. **Database:** in the Vercel dashboard open your project → Storage → create **Neon (Postgres)** and connect it to the
   project (region: Mumbai/Singapore). This adds `DATABASE_URL`. Use the *unpooled* connection string for `DATABASE_URL`
   if Prisma reports connection problems.
   **Or Supabase (what the live DineFlow uses):** create a project (region Mumbai), create a login role with its own
   password, then set `DATABASE_URL` = transaction pooler (port 6543, add `?sslmode=require&pgbouncer=true&connection_limit=1`)
   and `DIRECT_URL` = session pooler (port 5432, `?sslmode=require`). The build runs migrations through `DIRECT_URL`.
   Pooler user name is `<role>.<project-ref>`; copy the pooler host from Supabase → Connect.
   The role also needs `GRANT CREATE ON DATABASE postgres` (the first migration runs `CREATE SCHEMA IF NOT EXISTS`).
   Demo data: set `SEED_DEMO=1` for one build – it loads the demo restaurant only if the database has no restaurants.
2. **Photos:** Storage → create a **Blob** store and connect it (adds `BLOB_READ_WRITE_TOKEN`).
3. **Recommended:** Storage → **Upstash for Redis** (adds `UPSTASH_REDIS_REST_URL` / `_TOKEN`) for login-attempt limits.
4. **Settings → Environment Variables:** add `JWT_SECRET` (output of `openssl rand -hex 32`), `PUBLIC_URL`
   (your Vercel address or domain), and optionally the Razorpay / AI / Pusher settings (see ENVIRONMENT.md).
5. **Import the GitHub repository** (Add New → Project → `Nagaraju0808/RMS`). `vercel.json` already sets the build:
   it creates/updates the database tables (`prisma migrate deploy`) and builds the app. Region: Mumbai (`bom1`).
6. Open the address, sign up your restaurant. Optional demo data (test projects only): run
   `DATABASE_URL=<neon url> npx tsx prisma/seed.ts` from your computer.
7. Every push to `main` deploys automatically; every pull request gets its own preview address.

Notes for Vercel: live updates by polling arrive within about 3 seconds (set up Pusher for instant ones); the
Vercel **Hobby** plan is for non-commercial use, a restaurant needs **Pro**; the print bridge works the same way.

## Option A – Docker (easiest)

1. **Get a server** with Docker installed (Ubuntu 24.04: `curl -fsSL https://get.docker.com | sh`).
2. **Copy the code** to the server: `git clone <your repo> dineflow && cd dineflow`
3. **Create secrets** – make a file called `.env` next to `docker-compose.yml`:
   ```
   POSTGRES_PASSWORD=<a long random password>
   JWT_SECRET=<output of: openssl rand -hex 32>
   PUBLIC_URL=https://your-domain.com
   ```
   (Other settings: see ENVIRONMENT.md.)
4. **Start everything**: `docker compose --profile app up -d --build`
   The app creates its tables on first start. Open `http://SERVER-IP:3000` and sign up your restaurant.
5. **Optional demo data** (only on a test server – it creates the "demo" restaurant):
   `docker compose exec app npx tsx prisma/seed.ts`
6. **Add HTTPS** (needed for the phone app, voice ordering and payments). Simplest is Caddy in front:
   install Caddy, then in `/etc/caddy/Caddyfile`:
   ```
   your-domain.com {
       reverse_proxy localhost:3000
   }
   ```
   `sudo systemctl reload caddy` – Caddy gets the certificate by itself. WebSockets work through it.

## Option B – without Docker

1. Install Node.js 22 and PostgreSQL 16. Create a database and user.
2. `cp .env.example .env` and fill in `DATABASE_URL`, `JWT_SECRET`, `PUBLIC_URL`.
3. `npm ci && npx prisma migrate deploy && npm run build`
4. Start: `npm start` (keep it running with `pm2 start npm --name dineflow -- start` or a systemd service).
5. Put Caddy or Nginx in front for HTTPS (with WebSocket upgrade enabled for `/socket.io`).

## Receipt and kitchen printers
Install the small print bridge on the counter PC (and the kitchen PC if it has its own printer): copy the `print-bridge`
folder there and follow its README (Node.js 18+, `node bridge.mjs`, list your printers, paste the token into
DineFlow → Billing → Printer settings).

## Backups (do this on day one)
- Daily backup at 3 AM, kept 14 days:
  `crontab -e` → `0 3 * * * cd /srv/dineflow && DATABASE_URL=postgresql://... ./scripts/backup.sh >> backups/backup.log 2>&1`
  With Docker: `docker compose exec -T db pg_dump -U postgres dineflow | gzip > backups/dineflow-$(date +%F).sql.gz`
- **Copy backups off the server** (another machine, Google Drive, S3). A backup on the same disk is lost with the disk.
- **Test a restore** once a month into an empty database: `DATABASE_URL=.../dineflow_test ./scripts/restore.sh backups/<file>.sql.gz`
- Also back up the uploaded photos folder `public/uploads` (Docker volume `uploads`).

## Updating to a new version
`git pull && docker compose --profile app up -d --build` (back up first). New database migrations are applied on start
(`prisma migrate deploy`); without Docker run `npx prisma migrate deploy` before `npm start`.

## Health and logs
- Health check: `https://your-domain.com/api/health` → `{"ok":true}` when the app and database are fine.
- Logs: `docker compose logs -f app`

## Before going live – checklist
- [ ] `JWT_SECRET` and database password are long and random, and not in git.
- [ ] HTTPS works; `PUBLIC_URL` uses https; table QR codes printed after setting it.
- [ ] Daily backups run and a restore was tested.
- [ ] `DEMO_LOGIN` is not set (or `0`). Demo restaurant not loaded on the live server.
- [ ] Payments: still `mock` or Razorpay **test** keys until you are ready (see TODO.md for going live).
- [ ] Each staff member has their own login and PIN; the owner password is strong.
