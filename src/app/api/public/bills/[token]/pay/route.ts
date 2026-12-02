import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ApiError, handler, ok, parseBody } from "@/lib/api";
import { getGateway } from "@/lib/services/payments";
import { confirmGatewayPayment, startGatewayPayment } from "@/lib/gateway-service";
import { clientIp, rateLimit } from "@/lib/ratelimit";
/** Customer pays from their phone. POST {} → start gateway payment; POST {verify} → confirm (the webhook may confirm first). */
export const POST = handler(async (req: NextRequest, { params }) => {
  if (!(await rateLimit(`pubpay:${clientIp(req)}`, 30, 60_000))) throw new ApiError(429, "Too many requests.");
  const { token } = await params;
  const d = await parseBody(req, z.object({ verify: z.object({ orderId: z.string(), paymentId: z.string().optional(), signature: z.string().optional() }).optional(), tip: z.number().int().min(0).max(1_000_000).optional() }));
  const bill = await prisma.bill.findUnique({ where: { publicToken: token } });
  if (!bill || bill.status === "VOID") throw new ApiError(404, "Bill not found.");
  if (!d.verify) return ok(await startGatewayPayment(bill.id));
  // the gateway order must belong to THIS bill
  if (!(await prisma.payment.findFirst({ where: { billId: bill.id, gatewayOrderId: d.verify.orderId } }))) throw new ApiError(404, "Payment not found for this bill.");
  const v = await getGateway().verify(d.verify);
  if (!v.ok) throw new ApiError(400, "Payment could not be verified.");
  return ok(await confirmGatewayPayment(d.verify.orderId, v.ref, undefined, d.tip));
});
