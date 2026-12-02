import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { createOrder } from "@/lib/order-service";
import { createBills } from "@/lib/bill-service";
import { confirmGatewayPayment, startGatewayPayment } from "@/lib/gateway-service";
import { sessionFor, item } from "./helpers";

async function billForTest() {
  const s = await sessionFor("cashier@demo.com");
  const naan = await item(s.restaurantId, "Butter Naan");
  const { order } = await createOrder(s, { type: "TAKEAWAY", items: [{ menuItemId: naan.id, quantity: 2, addonIds: [] }], send: true, hold: false, guests: 1 });
  const [bill] = await createBills(s, order.id, { mode: "none" });
  return { bill, order };
}
describe("online payments (database, mock gateway)", () => {
  it("browser and webhook both confirming record the payment once", async () => {
    const { bill, order } = await billForTest();
    const go = await startGatewayPayment(bill.id);
    expect((await prisma.bill.findUniqueOrThrow({ where: { id: bill.id } })).paid).toBe(0); // pending does not count
    const [a, b] = await Promise.all([confirmGatewayPayment(go.orderId, "pay_1"), confirmGatewayPayment(go.orderId, "pay_1", bill.total)]);
    expect([a.alreadyRecorded, b.alreadyRecorded].sort()).toEqual([false, true]);
    const pays = await prisma.payment.findMany({ where: { billId: bill.id } });
    expect(pays).toHaveLength(1);
    expect(pays[0]).toMatchObject({ status: "SUCCESS", amount: bill.total, gatewayRef: "pay_1", gatewayOrderId: go.orderId });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PAID");
    expect((await confirmGatewayPayment(go.orderId, "pay_1")).alreadyRecorded).toBe(true); // a late third call
  });
  it("a webhook with the wrong amount is refused", async () => {
    const { bill } = await billForTest();
    const go = await startGatewayPayment(bill.id);
    await expect(confirmGatewayPayment(go.orderId, "pay_x", bill.total + 100)).rejects.toThrow(/does not match/);
    expect((await prisma.bill.findUniqueOrThrow({ where: { id: bill.id } })).paid).toBe(0);
  });
});
