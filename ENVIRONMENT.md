# Environment variables (settings)

Put these in a file called `.env` (copy `.env.example`), or set them in your server / Docker.
**Never commit real secrets to git.**

| Name | Needed? | Example | What it does |
|---|---|---|---|
| `DATABASE_URL` | **yes** | `postgresql://dineflow:STRONGPASS@localhost:5432/dineflow` | Where the PostgreSQL database is. |
| `DIRECT_URL` | no | Supabase session pooler URL (port 5432) | Vercel only: used by `prisma migrate deploy` during the build when `DATABASE_URL` points at a transaction pooler (port 6543, `?pgbouncer=true`). |
| `SEED_DEMO` | no | `1` | Vercel only: the build loads the demo restaurant if the database has **no** restaurants yet. Remove it after the first deploy. |
| `JWT_SECRET` | **yes (production)** | output of `openssl rand -hex 32` | Signs logins. Must be long and random. The app refuses to start in production without a proper one. Changing it logs everyone out. |
| `PUBLIC_URL` | recommended | `https://order.spicegarden.in` | The address customers use. Printed in table QR codes. If empty, the address of the current request is used. |
| `APP_TZ` | no (default `Asia/Kolkata`) | `Asia/Dubai` | Restaurant time zone for day-end, tokens and reports. Also set `TZ` to the same value on the server. |
| `PORT` | no (default 3000) | `3000` | Port the app listens on. |
| `PAYMENT_GATEWAY` | no (default `mock`) | `razorpay` | `mock` = pretend online payments (for testing). `razorpay` = Razorpay **test mode**. |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | only with Razorpay | `rzp_test_…` | Razorpay keys. Only `rzp_test_` keys are accepted (live payments are switched off until the app is fully checked). |
| `RAZORPAY_WEBHOOK_SECRET` | recommended with Razorpay | long random text | Secret you also type into Razorpay → Webhooks (URL `https://your-domain/api/public/payments/razorpay`, events payment.captured, order.paid, payment.failed). Confirms online payments even if the customer closes the page. |
| `MESSAGE_PROVIDER` | no (default `mock`) | `mock` | SMS / WhatsApp / email sender. `mock` saves messages in the Message log instead of sending. |
| `AI_PROVIDER` | no (default `off`) | `anthropic` | Turns on AI explanations in Smart insights. Everything works with it off. |
| `ANTHROPIC_API_KEY` | only with AI on | `sk-ant-…` | Key for Claude. |
| `AI_MODEL` | no | `claude-opus-5-5` | Which Claude model writes the explanations. |
| `AGGREGATOR_SECRET` | if Swiggy/Zomato webhooks are used | long random text | Shared secret the platform sends in `x-aggregator-secret`. |
| `REALTIME_PROVIDER` | no | `poll` / `pusher` / `socketio` | How live updates (kitchen, alerts) travel. Default: Socket.IO when the app runs with `npm start` (own server); polling the database on Vercel; Pusher if its keys are set. |
| `PUSHER_APP_ID` / `PUSHER_KEY` / `PUSHER_SECRET` / `PUSHER_CLUSTER` | optional | from pusher.com → Channels app → App keys (`ap2` = Mumbai) | Instant live updates through Pusher instead of polling. |
| `BLOB_READ_WRITE_TOKEN` | **yes on Vercel** | added automatically when you connect a Vercel Blob store | Where menu photos and logos are stored. Without it they go to `public/uploads` (fine on your own server, lost on Vercel). |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | recommended on Vercel | added when you connect Upstash Redis | Shares login-attempt limits between server copies. Without it each copy counts on its own. |
| `DEMO_LOGIN` | **keep `0`** | `0` | Development only: `1` enables a demo login link for screenshots. Never works in production. |
