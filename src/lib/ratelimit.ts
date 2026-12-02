// Fixed-window rate limiter. With UPSTASH_REDIS_REST_URL/TOKEN set it is shared by every server instance (needed on
// Vercel, where each request may run on a different copy); otherwise it is kept in this process's memory.
const buckets = new Map<string, { count: number; reset: number }>();

function memory(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { count: 1, reset: now + windowMs }); return true; }
  b.count++;
  return b.count <= limit;
}

async function upstash(key: string, limit: number, windowMs: number) {
  const url = process.env.UPSTASH_REDIS_REST_URL!, token = process.env.UPSTASH_REDIS_REST_TOKEN!;
  const k = `rl:${key}:${Math.floor(Date.now() / windowMs)}`; // one counter per window
  const r = await fetch(`${url.replace(/\/$/, "")}/pipeline`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify([["INCR", k], ["PEXPIRE", k, String(windowMs)]]) });
  if (!r.ok) throw new Error(`Upstash ${r.status}`);
  const [[, count]] = (await r.json()).map((x: any) => [x.error, x.result]);
  return Number(count) <= limit;
}

/** true = allowed. If the shared store cannot be reached, fall back to memory rather than locking everyone out. */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    try { return await upstash(key, limit, windowMs); } catch (e) { console.error("rate limit store unreachable:", (e as Error).message); }
  }
  return memory(key, limit, windowMs);
}
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}
