import { NextRequest } from "next/server";
import crypto from "crypto";
import { ApiError, handler, ok } from "@/lib/api";
import { confirmGatewayPayment, failGatewayPayment } from "@/lib/gateway-service";

/**
 * Razorpay webhook (set it in the Razorpay dashboard → Webhooks, events payment.captured, order.paid, payment.failed).
 * The body is signed with RAZORPAY_WEBHOOK_SECRET (HMAC-SHA256, header X-Razorpay-Signature). Confirms the payment even
 * if the customer closed the page. Safe to receive more than once.
 */
export const POST = handler(async (req: NextRequest) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) throw new ApiError(404, "Webhook not configured.");
  const raw = await req.text();
  if (raw.length > 1_000_000) throw new ApiError(413, "Too large.");
  const given = req.headers.get("x-razorpay-signature") || "";
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  if (given.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))) throw new ApiError(401, "Bad signature.");
  let ev: any;
  try { ev = JSON.parse(raw); } catch { throw new ApiError(400, "Bad JSON."); }
  const p = ev?.payload?.payment?.entity;
  if (!p?.order_id) return ok({ ignored: true });
  if (ev.event === "payment.failed") { await failGatewayPayment(p.order_id); return ok({ ok: true }); }
  if (ev.event === "payment.captured" || ev.event === "order.paid") {
    try { return ok(await confirmGatewayPayment(p.order_id, p.id, Number(p.amount))); }
    catch (e) { if (e instanceof ApiError && e.status === 404) return ok({ ignored: true, reason: "unknown order" }); throw e; }
  }
  return ok({ ignored: true });
});
