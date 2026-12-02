// Runs once when the server starts (also on Vercel, which runs in UTC). Business dates – today's orders, day-end,
// token numbers, reports – must follow the restaurant's clock, so pin Node's time zone here.
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") process.env.TZ = process.env.APP_TZ || "Asia/Kolkata";
}
