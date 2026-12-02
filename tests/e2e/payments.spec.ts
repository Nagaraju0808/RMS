import { test, expect } from "@playwright/test";
import crypto from "crypto";

// Needs the server started with RAZORPAY_WEBHOOK_SECRET=test_webhook_secret_123 (see playwright.config.ts).
const SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "test_webhook_secret_123";
const sign = (body: string) => crypto.createHmac("sha256", SECRET).update(body).digest("hex");

test("Razorpay webhook confirms an online payment once; forged webhooks are refused", async ({ request }) => {
  await request.post("/api/auth/login", { data: { email: "cashier@demo.com", password: "password123" } });
  const menu = await (await request.get("/api/menu")).json();
  const naan = menu.items.find((i: any) => i.name === "Butter Naan");
  const order = await (await request.post("/api/orders", { data: { type: "TAKEAWAY", items: [{ menuItemId: naan.id, quantity: 1 }], send: true } })).json();
  const [bill] = await (await request.post("/api/bills", { data: { orderId: order.id } })).json();
  const go = await (await request.post(`/api/bills/${bill.id}/gateway`, { data: {} })).json();
  expect(go.orderId).toBeTruthy();

  const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_TEST123", order_id: go.orderId, amount: bill.total } } } });
  const forged = await request.post("/api/public/payments/razorpay", { data: body, headers: { "content-type": "application/json", "x-razorpay-signature": "0".repeat(64) } });
  expect(forged.status()).toBe(401);
  let b = await (await request.get(`/api/bills/${bill.id}`)).json();
  expect(b.paid).toBe(0);

  const ok1 = await request.post("/api/public/payments/razorpay", { data: body, headers: { "content-type": "application/json", "x-razorpay-signature": sign(body) } });
  expect(ok1.status()).toBe(200);
  const ok2 = await request.post("/api/public/payments/razorpay", { data: body, headers: { "content-type": "application/json", "x-razorpay-signature": sign(body) } });
  expect((await ok2.json()).alreadyRecorded).toBe(true);
  // the customer's browser arriving late is also safe
  const late = await request.post(`/api/bills/${bill.id}/gateway`, { data: { verify: { orderId: go.orderId } } });
  expect((await late.json()).alreadyRecorded).toBe(true);

  b = await (await request.get(`/api/bills/${bill.id}`)).json();
  expect(b.status).toBe("PAID");
  expect(b.payments.filter((p: any) => p.status === "SUCCESS")).toHaveLength(1);
  expect(b.receipt80).toContain("Paid ONLINE");
});
