import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ApiError, handler, ok, parseBody, requireSession } from "@/lib/api";
import { getGateway } from "@/lib/services/payments";
import { confirmGatewayPayment, startGatewayPayment } from "@/lib/gateway-service";

/** Online payment through the gateway (Razorpay test mode or mock). POST {} → start; POST {verify:{…}} → confirm. */
export const POST = handler(async (req: NextRequest, { params }) => {
  const s = await requireSession("billing.manage"); const { id } = await params;
  const d = await parseBody(req, z.object({ verify: z.object({ orderId: z.string(), paymentId: z.string().optional(), signature: z.string().optional() }).optional() }));
  const bill = await prisma.bill.findFirst({ where: { id, restaurantId: s.restaurantId } });
  if (!bill) throw new ApiError(404, "Bill not found.");
  if (!d.verify) return ok(await startGatewayPayment(bill.id));
  if (!(await prisma.payment.findFirst({ where: { billId: bill.id, gatewayOrderId: d.verify.orderId } }))) throw new ApiError(404, "Payment not found for this bill.");
  const v = await getGateway().verify(d.verify);
  if (!v.ok) throw new ApiError(400, "Payment could not be verified.");
  return ok(await confirmGatewayPayment(d.verify.orderId, v.ref));
});
