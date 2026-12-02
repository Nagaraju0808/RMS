# TODO / known gaps
(Items are added here when a feature is stuck or intentionally left simple.)
- Thermal printing: the print bridge is built (`print-bridge/`); it must be installed on each shop PC that has a printer
  (Node.js + `node bridge.mjs`). Tested with simulated network printers, not yet with a physical printer.
- Real SMS/WhatsApp/email providers (MSG91 / Gupshup / SES) – interface ready in `src/lib/services/messaging.ts`.
- Dependency upgrades flagged by `npm audit` (need major versions): Next 16, Prisma 7, Zod 4, exceljs. See SECURITY.md.
- Move the in-memory rate limiter to Redis when running more than one app server.
- Offline: split bills, refunds and online (gateway) payments still need internet. (New orders, extra items and
  "paid in full" by cash/UPI/card at the counter now work offline.)
- Switch from `prisma db push` to `prisma migrate` (versioned migration files) before several developers work on the schema.
- Before taking real payments: Razorpay live keys (the webhook is built – set RAZORPAY_WEBHOOK_SECRET and register the URL),
  and a legal GST invoice review by an accountant.
- Docker image: the Dockerfile passes `docker build --check`, and the same production steps (`npm run build` + `npx tsx server.ts`)
  were run and tested directly, but the full image build could not run in the cloud build sandbox (no access to Debian package
  servers). Run `docker compose --profile app up -d --build` once on a normal machine to confirm.
