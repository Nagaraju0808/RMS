import { describe, it, expect, afterAll } from "vitest";
import net from "node:net";
// @ts-expect-error plain JS module
import { startBridge } from "../../print-bridge/bridge.mjs";

describe("print bridge", async () => {
  const received: Buffer[] = [];
  const printer = net.createServer((s) => { const parts: Buffer[] = []; s.on("data", (d) => parts.push(Buffer.from(d))); s.on("end", () => received.push(Buffer.concat(parts))); });
  await new Promise<void>((r) => printer.listen(0, "127.0.0.1", () => r()));
  const printerPort = (printer.address() as net.AddressInfo).port;
  const bridge = await startBridge({ port: 0, token: "secret-token-123", allowedOrigins: ["https://dineflow.test"], printers: { counter: { type: "tcp", host: "127.0.0.1", port: printerPort }, dead: { type: "tcp", host: "127.0.0.1", port: 1, timeoutMs: 500 } } });
  const base = `http://127.0.0.1:${(bridge.address() as net.AddressInfo).port}`;
  afterAll(() => { bridge.close(); printer.close(); });
  const post = (q: string, body: Uint8Array, headers: Record<string, string>) => fetch(`${base}/print?${q}`, { method: "POST", body: Buffer.from(body), headers });

  it("passes the bytes to the printer unchanged", async () => {
    const job = Uint8Array.from([0x1b, 0x40, 0x48, 0x69, 0x0a, 0x1d, 0x56, 0x42, 0x00]);
    const r = await post("printer=counter", job, { "x-bridge-token": "secret-token-123", origin: "https://dineflow.test" });
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBe("https://dineflow.test");
    await new Promise((res) => setTimeout(res, 100));
    expect(Array.from(received.at(-1)!)).toEqual(Array.from(job));
  });
  it("refuses other websites and wrong tokens", async () => {
    expect((await post("printer=counter", new Uint8Array([1]), { "x-bridge-token": "secret-token-123", origin: "https://evil.test" })).status).toBe(403);
    expect((await post("printer=counter", new Uint8Array([1]), { "x-bridge-token": "wrong", origin: "https://dineflow.test" })).status).toBe(401);
  });
  it("reports an unknown or unreachable printer", async () => {
    expect((await post("printer=nope", new Uint8Array([1]), { "x-bridge-token": "secret-token-123" })).status).toBe(404);
    const r = await post("printer=dead", new Uint8Array([1]), { "x-bridge-token": "secret-token-123" });
    expect(r.status).toBe(502);
    expect((await r.json()).error).toMatch(/Printer 127.0.0.1/);
  });
});
