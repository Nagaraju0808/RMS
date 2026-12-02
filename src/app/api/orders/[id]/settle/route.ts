import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ApiError, handler, ok, parseBody, requireSession } from "@/lib/api";
import { idempotent } from "@/lib/idempotency";
import { createBills, recordPayments } from "@/lib/bill-service";
import { audit } from "@/lib/audit";

/** POST /api/orders/<order id or clientId>/settle – one step "make the bill and take the whole amount by one mode" – used by the POS offline (sent later with an
 *  Idempotency-Key, so it can never charge twice). The amount is always what the server's bill says is due. */
export const POST = handler(async (req: NextRequest, { params }) => {
  const s = await requireSession("billing.manage"); const { id } = await params;
  return idempotent(req, s.restaurantId, async () => {
    const d = await parseBody(req, z.object({ mode: z.enum(["CASH", "CARD", "UPI", "WALLET"]), tip: z.number().int().min(0).max(1_000_000).optional() }));
    const found = await prisma.order.findFirst({ where: { OR: [{ id }, { clientId: id }], restaurantId: s.restaurantId, branchId: s.branchId ?? undefined }, include: { bills: true } });
    const o = found; // an order queued offline is addressed by its clientId
    if (!o) throw new ApiError(404, "Order not found.");
    if (o.status === "PAID") throw new ApiError(400, "This order is already paid.");
    let bills = o.bills.filter((b) => b.status === "OPEN" || b.status === "PARTIALLY_PAID");
    if (!bills.length) bills = await createBills(s, o.id, { mode: "none" });
    const results = [];
    for (const [i, b] of bills.entries()) {
      const fresh = await prisma.bill.findUniqueOrThrow({ where: { id: b.id } });
      results.push(await recordPayments(s.restaurantId, b.id, [{ mode: d.mode, amount: fresh.total - fresh.paid, tip: i === 0 ? d.tip : undefined }]));
    }
    const total = bills.reduce((a, b) => a + b.total, 0);
    await audit(s, "PAYMENT", "Order", o.id, { settled: true, mode: d.mode, total });
    return ok({ ok: true, total, bills: bills.map((b) => ({ id: b.id, billNo: b.billNo, total: b.total })), orderPaid: results.at(-1)?.orderPaid ?? false });
  });
});
