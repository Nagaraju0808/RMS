import { describe, it, expect } from "vitest";
import { NextResponse } from "next/server";
import { idempotent } from "@/lib/idempotency";
import { sessionFor } from "./helpers";

const req = (key: string | null, path = "/api/orders/x/items") => new Request(`http://local${path}`, { method: "POST", headers: key ? { "Idempotency-Key": key } : {} });

describe("Idempotency-Key (database)", () => {
  it("runs once; a repeat gets the first answer", async () => {
    const s = await sessionFor("cashier@demo.com");
    let runs = 0;
    const run = async () => NextResponse.json({ n: ++runs }, { status: 201 });
    const key = `test-${crypto.randomUUID()}`;
    const a = await idempotent(req(key), s.restaurantId, run);
    const b = await idempotent(req(key), s.restaurantId, run);
    expect(runs).toBe(1);
    expect(await a.json()).toEqual({ n: 1 });
    expect(b.status).toBe(201);
    expect(await b.json()).toEqual({ n: 1 });
    expect(b.headers.get("Idempotent-Replay")).toBe("true");
  });
  it("two copies at the same moment still run once", async () => {
    const s = await sessionFor("cashier@demo.com");
    let runs = 0;
    const run = async () => { runs++; await new Promise((r) => setTimeout(r, 150)); return NextResponse.json({ ok: true }); };
    const key = `test-${crypto.randomUUID()}`;
    const res = await Promise.allSettled([idempotent(req(key), s.restaurantId, run), idempotent(req(key), s.restaurantId, run)]);
    expect(runs).toBe(1); // the second is told to retry later (503) – the offline queue keeps it and retries
  });
  it("a key reused for another action is refused; no key runs every time; failures can be retried", async () => {
    const s = await sessionFor("cashier@demo.com");
    const key = `test-${crypto.randomUUID()}`;
    await idempotent(req(key), s.restaurantId, async () => NextResponse.json({}));
    await expect(idempotent(req(key, "/api/bills"), s.restaurantId, async () => NextResponse.json({}))).rejects.toThrow(/different action/);
    let runs = 0;
    await idempotent(req(null), s.restaurantId, async () => NextResponse.json({ r: ++runs }));
    await idempotent(req(null), s.restaurantId, async () => NextResponse.json({ r: ++runs }));
    expect(runs).toBe(2);
    const k2 = `test-${crypto.randomUUID()}`;
    await expect(idempotent(req(k2), s.restaurantId, async () => { throw new Error("db down"); })).rejects.toThrow();
    const ok = await idempotent(req(k2), s.restaurantId, async () => NextResponse.json({ second: true }));
    expect(await ok.json()).toEqual({ second: true });
  });
});
