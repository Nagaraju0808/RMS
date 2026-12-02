import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handler, requireSession } from "@/lib/api";
import { receiptBytes } from "@/lib/escpos";
import { localParts } from "@/lib/tz";

/** Kitchen order ticket as ESC/POS bytes for the kitchen printer (?width=58|80). */
export const GET = handler(async (req: NextRequest, { params }) => {
  const s = await requireSession("orders.view"); const { id } = await params;
  const width = req.nextUrl.searchParams.get("width") === "58" ? 58 : 80;
  const kot = await prisma.kot.findFirst({ where: { id, order: { restaurantId: s.restaurantId } }, include: { items: { where: { status: { not: "CANCELLED" } }, include: { station: true } }, order: { include: { table: true } } } });
  if (!kot) throw new ApiError(404, "KOT not found.");
  const o = kot.order;
  const where = o.table ? `TABLE ${o.table.name}` : o.tokenNo ? `TOKEN ${o.tokenNo}` : o.type.replace("_", "-");
  const bytes = receiptBytes({
    header: [`KOT ${kot.kotNo}  ·  ${where}`, `Order #${o.orderNo}  ${localParts(kot.createdAt).hhmm}`],
    lines: kot.items.flatMap((i) => [
      { left: `${i.quantity} x ${i.name}`, right: i.station?.name ?? "" },
      ...((i.addons as any[]) || []).map((a) => ({ left: `   + ${a.name}`, right: "" })),
      ...(i.notes ? [{ left: `   NOTE: ${i.notes}`, right: "" }] : []),
    ]),
    totals: o.notes ? [{ left: `Order note: ${o.notes}`, right: "" }] : [],
    footer: [],
  }, width);
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/octet-stream" } });
});
