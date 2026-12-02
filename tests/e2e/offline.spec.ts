import { test } from "@playwright/test";
import { login, expect } from "./helpers";

test("POS keeps taking orders offline and sends each exactly once when back online", async ({ page, context }) => {
  await login(page, "cashier@demo.com");
  await page.goto("/pos");
  await expect(page.getByRole("button", { name: /Masala Dosa/ })).toBeVisible();
  const count = async () => (await (await page.request.get("/api/orders?type=TAKEAWAY&limit=500")).json()).length;
  const before = await count();

  await context.setOffline(true);
  await page.getByRole("button", { name: "TAKEAWAY" }).click();
  await page.getByRole("button", { name: /Butter Naan/ }).click();
  await page.getByRole("button", { name: "Send KOT" }).click();
  await expect(page.getByText(/order saved on this device/)).toBeVisible();
  await expect(page.getByText(/1 change is saved on this device/)).toBeVisible();
  // the same screen keeps working for the next order
  await page.getByRole("button", { name: "TAKEAWAY" }).click();
  await page.getByRole("button", { name: /Tandoori Roti/ }).click();
  await page.getByRole("button", { name: "Send KOT" }).click();
  await expect(page.getByText(/2 changes are saved on this device/)).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText(/saved on this device/)).toHaveCount(0, { timeout: 30000 });
  expect(await count()).toBe(before + 2);
  // a second sync attempt must not create duplicates
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(1500);
  expect(await count()).toBe(before + 2);
});


test("items added to an open order offline are sent once", async ({ page, context }) => {
  await login(page, "cashier@demo.com");
  await page.goto("/pos");
  await page.getByRole("button", { name: "TAKEAWAY" }).click();
  await page.getByRole("button", { name: /Butter Naan/ }).click();
  await page.getByRole("button", { name: "Send KOT" }).click();
  await expect(page.getByText(/Order #\d+/)).toBeVisible();
  const orderNo = Number((await page.getByText(/Order #\d+/).first().innerText()).match(/\d+/)![0]);
  const items = async () => { const list = await (await page.request.get("/api/orders?active=1")).json(); return list.find((o: any) => o.orderNo === orderNo).items.length; };
  expect(await items()).toBe(1);
  await context.setOffline(true);
  await page.getByRole("button", { name: /Tandoori Roti/ }).click();
  await page.getByRole("button", { name: "Send KOT" }).click();
  await expect(page.getByText(/items saved on this device/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/saved on this device/)).toHaveCount(0, { timeout: 30000 });
  expect(await items()).toBe(2);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(1500);
  expect(await items()).toBe(2);
});

test("a takeaway paid in cash while offline is billed and paid once when back online", async ({ page, context }) => {
  await login(page, "cashier@demo.com");
  await page.goto("/pos");
  await expect(page.getByRole("button", { name: /Masala Dosa/ })).toBeVisible();
  const start = Date.now() - 1000;
  const paidSinceStart = async () => (await (await page.request.get("/api/orders?status=PAID&limit=20")).json()).filter((o: any) => new Date(o.createdAt).getTime() >= start);
  await context.setOffline(true);
  await page.getByRole("button", { name: "TAKEAWAY" }).click();
  await page.getByRole("button", { name: /Butter Naan/ }).click();
  await page.getByRole("button", { name: "Cash", exact: true }).click();
  await expect(page.getByText(/by cash saved on this device/)).toBeVisible();
  await expect(page.getByText(/2 changes are saved on this device/)).toBeVisible(); // the order + its payment
  await context.setOffline(false);
  await expect(page.getByText(/saved on this device/)).toHaveCount(0, { timeout: 30000 });
  const fresh = await paidSinceStart();
  expect(fresh).toHaveLength(1);
  const latest = fresh[0];
  expect(latest.bills.filter((b: any) => b.status === "PAID")).toHaveLength(1);
  expect(latest.bills[0].payments).toHaveLength(1);
  expect(latest.bills[0].payments[0].mode).toBe("CASH");
});
