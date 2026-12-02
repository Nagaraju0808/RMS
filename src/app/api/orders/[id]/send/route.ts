import { NextRequest } from "next/server";
import { handler, ok, requireSession } from "@/lib/api";
import { idempotent } from "@/lib/idempotency";
import { sendKot } from "@/lib/order-service";
export const POST = handler(async (req: NextRequest, { params }) => {
  const s = await requireSession("orders.create"); const { id } = await params;
  return idempotent(req, s.restaurantId, async () => ok(await sendKot(s, id)));
});
