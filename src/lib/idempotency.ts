// Safe retries: a request with an "Idempotency-Key" header runs once; repeats get the stored answer.
// Used by the order, bill and payment actions that the offline outbox may send more than once.
import { NextResponse } from "next/server";
import { prisma } from "./db";
import { ApiError } from "./api";

const KEY_RE = /^[A-Za-z0-9:_\-.]{8,100}$/;
export const KEEP_DAYS = 7;

export async function idempotent(req: Request, restaurantId: string, run: () => Promise<Response>): Promise<Response> {
  const key = req.headers.get("idempotency-key");
  if (!key) return run();
  if (!KEY_RE.test(key)) throw new ApiError(400, "Idempotency-Key must be 8–100 letters, digits or : _ - .");
  const path = new URL(req.url).pathname;
  // Claim the key first (unique per restaurant). If someone already claimed it, return their answer.
  try {
    await prisma.idempotencyKey.create({ data: { restaurantId, key, method: req.method, path } });
  } catch (e: any) {
    if (e?.code !== "P2002") throw e;
    const prev = await prisma.idempotencyKey.findUnique({ where: { restaurantId_key: { restaurantId, key } } });
    if (!prev) throw new ApiError(503, "Please try again.");
    if (prev.path !== path || prev.method !== req.method) throw new ApiError(422, "This Idempotency-Key was already used for a different action.");
    if (prev.status === 0) {
      // still running (or crashed): ask the caller to retry later – the outbox keeps it and tries again
      if (Date.now() - prev.createdAt.getTime() > 120_000) await prisma.idempotencyKey.delete({ where: { id: prev.id } }).catch(() => {});
      throw new ApiError(503, "The same request is still being processed. Trying again shortly.");
    }
    return NextResponse.json(prev.response, { status: prev.status, headers: { "Idempotent-Replay": "true" } });
  }
  let res: Response;
  try { res = await run(); }
  catch (e) { await prisma.idempotencyKey.deleteMany({ where: { restaurantId, key } }); throw e; } // errors (incl. 4xx from ApiError) can be retried
  if (res.status >= 500) { await prisma.idempotencyKey.deleteMany({ where: { restaurantId, key } }); return res; }
  const body = await res.clone().json().catch(() => null);
  await prisma.idempotencyKey.update({ where: { restaurantId_key: { restaurantId, key } }, data: { status: res.status, response: body as any } });
  // tidy old keys now and then
  if (Math.random() < 0.01) await prisma.idempotencyKey.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86400_000) } } });
  return res;
}
