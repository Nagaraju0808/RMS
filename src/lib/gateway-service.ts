// Online payments: start (pending row), then confirm exactly once – from the customer's browser OR the gateway webhook.
import { prisma } from "./db";
import { ApiError } from "./api";
import { getGateway } from "./services/payments";
import { recordPayments } from "./bill-service";


/** Create the gateway order and remember it as a PENDING payment on the bill (not counted until confirmed). */
export async function startGatewayPayment(billId: string) {
  const bill = await prisma.bill.findUniqueOrThrow({ where: { id: billId } });
  const due = bill.total - bill.paid;
  if (due <= 0) throw new ApiError(400, "This bill is already paid.");
  const g = getGateway();
  const go = await g.createOrder(due, bill.billNo);
  await prisma.payment.create({ data: { billId, mode: "ONLINE", amount: due, status: "PENDING", gateway: g.name, gatewayOrderId: go.orderId } });
  return go;
}

/**
 * Confirm a gateway payment. Safe to call twice (browser + webhook): the pending row is claimed atomically, so only
 * the first caller records the payment; later callers get { alreadyRecorded: true }.
 */
export async function confirmGatewayPayment(gatewayOrderId: string, paymentRef: string, amount?: number, tip?: number) {
  const pending = await prisma.payment.findFirst({ where: { gatewayOrderId, status: "PENDING" }, include: { bill: true } });
  if (!pending) {
    // Someone else is recording it right now (claimed) or already did (SUCCESS).
    const other = await prisma.payment.findFirst({ where: { gatewayOrderId, OR: [{ status: "SUCCESS" }, { gatewayRef: "claimed" }] } });
    if (other) return { alreadyRecorded: true, billId: other.billId };
    throw new ApiError(404, "Payment not found.");
  }
  if (amount != null && amount !== pending.amount) throw new ApiError(400, "Paid amount does not match the bill.");
  // Atomic claim: only one caller can mark the pending row as "claimed".
  const claimed = await prisma.payment.updateMany({ where: { id: pending.id, status: "PENDING", gatewayRef: null }, data: { gatewayRef: "claimed" } });
  if (!claimed.count) return { alreadyRecorded: true, billId: pending.billId };
  try {
    const r = await recordPayments(pending.bill.restaurantId, pending.billId, [{ mode: "ONLINE", amount: pending.amount, tip, gateway: pending.gateway ?? undefined, gatewayRef: paymentRef, gatewayOrderId }]);
    await prisma.payment.delete({ where: { id: pending.id } });
    return { ...r, billId: pending.billId, alreadyRecorded: false };
  } catch (e) {
    await prisma.payment.update({ where: { id: pending.id }, data: { gatewayRef: null } }); // let a retry try again
    throw e;
  }
}
export async function failGatewayPayment(gatewayOrderId: string) {
  await prisma.payment.updateMany({ where: { gatewayOrderId, status: "PENDING", gatewayRef: null }, data: { status: "FAILED" } });
}
