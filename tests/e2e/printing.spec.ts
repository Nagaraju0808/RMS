import { test } from "@playwright/test";
import net from "node:net";
import { login, expect } from "./helpers";
import path from "node:path";
import { pathToFileURL } from "node:url";
const loadBridge = () => import(/* @vite-ignore */ pathToFileURL(path.resolve("print-bridge/bridge.mjs")).href) as Promise<{ startBridge: (c: any) => Promise<net.Server> }>;

function fakePrinter() {
  const jobs: Buffer[] = [];
  const server = net.createServer((s) => { const parts: Buffer[] = []; s.on("data", (d) => parts.push(Buffer.from(d))); s.on("end", () => jobs.push(Buffer.concat(parts))); });
  return new Promise<{ port: number; jobs: Buffer[]; close: () => void }>((r) => server.listen(0, "127.0.0.1", () => r({ port: (server.address() as net.AddressInfo).port, jobs, close: () => server.close() })));
}

test("KOT prints on the kitchen printer and the bill on the counter printer through the bridge", async ({ page, baseURL }) => {
  const { startBridge } = await loadBridge();
  const kitchen = await fakePrinter(), counter = await fakePrinter();
  const bridge = await startBridge({ port: 0, token: "e2e-bridge-token", allowedOrigins: [new URL(baseURL!).origin], printers: { kitchen: { type: "tcp", host: "127.0.0.1", port: kitchen.port }, counter: { type: "tcp", host: "127.0.0.1", port: counter.port } } });
  const bridgeUrl = `http://127.0.0.1:${(bridge.address() as net.AddressInfo).port}`;
  try {
    await login(page, "cashier@demo.com");
    await page.evaluate((url) => localStorage.setItem("df-printer", JSON.stringify({ url, token: "e2e-bridge-token", width: "58", autoKot: true })), bridgeUrl);
    await page.goto("/pos");
    await page.getByRole("button", { name: "TAKEAWAY" }).click();
    await page.getByRole("button", { name: /Dal Makhani/ }).click();
    await page.getByRole("button", { name: "Send KOT" }).click();
    await expect.poll(() => kitchen.jobs.length, { timeout: 15000 }).toBe(1);
    const kot = kitchen.jobs[0].toString("latin1");
    expect(kot).toContain("KOT 1");
    expect(kot).toContain("1 x Dal Makhani");
    expect(kitchen.jobs[0].subarray(-4)).toEqual(Buffer.from([0x1d, 0x56, 0x42, 0x00])); // paper cut

    await page.getByRole("button", { name: "Bill / Pay" }).click();
    await page.getByRole("button", { name: "Make bill" }).click();
    await page.getByRole("button", { name: "Thermal printer" }).click();
    await expect(page.getByText("Sent to the receipt printer")).toBeVisible();
    await expect.poll(() => counter.jobs.length, { timeout: 15000 }).toBe(1);
    const bill = counter.jobs[0].toString("latin1");
    expect(bill).toContain("TAX INVOICE");
    expect(bill).toContain("Dal Makhani");
    for (const line of bill.split("\n")) expect(line.replace(/[\x00-\x1f]/g, "").length).toBeLessThanOrEqual(32 + 2); // 58mm paper
  } finally { bridge.close(); kitchen.close(); counter.close(); }
});
