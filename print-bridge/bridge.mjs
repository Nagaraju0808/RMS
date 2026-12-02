#!/usr/bin/env node
// DineFlow print bridge – runs on the shop PC next to the receipt printers.
// The DineFlow page in the browser sends ready-made ESC/POS bytes here; the bridge passes them to the printer.
// No npm packages needed: just Node.js 18+.   Start:  node bridge.mjs   (settings in printers.json next to this file)
import http from "node:http";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const MAX_JOB = 512 * 1024; // a receipt is a few KB

/** Send bytes to one printer. type "tcp" = network printer (port 9100), type "file" = USB device or shared printer path. */
export function sendToPrinter(p, bytes) {
  return new Promise((resolve, reject) => {
    if (p.type === "tcp") {
      const sock = net.createConnection({ host: p.host, port: p.port || 9100 });
      sock.setTimeout(p.timeoutMs || 5000);
      sock.on("connect", () => sock.end(bytes));
      sock.on("close", (hadErr) => (hadErr ? null : resolve()));
      sock.on("timeout", () => { sock.destroy(); reject(new Error(`Printer ${p.host} did not answer`)); });
      sock.on("error", (e) => reject(new Error(`Printer ${p.host}: ${e.message}`)));
    } else if (p.type === "file") {
      fs.writeFile(p.path, bytes, (e) => (e ? reject(new Error(`Printer ${p.path}: ${e.message}`)) : resolve()));
    } else reject(new Error(`Unknown printer type "${p.type}"`));
  });
}

/** Start the bridge. config = { port, token, allowedOrigins: [...], printers: { name: {...} } } */
export function startBridge(config) {
  const safeEq = (a, b) => typeof a === "string" && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const server = http.createServer((req, res) => {
    const origin = req.headers.origin || "";
    const allowed = config.allowedOrigins.includes(origin);
    const cors = allowed ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "content-type, x-bridge-token", "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Private-Network": "true", Vary: "Origin" } : {};
    const send = (status, body) => { res.writeHead(status, { "content-type": "application/json", ...cors }); res.end(JSON.stringify(body)); };
    if (req.method === "OPTIONS") { res.writeHead(allowed ? 204 : 403, cors); return res.end(); }
    if (origin && !allowed) return send(403, { error: "This website is not allowed to print here." });
    if (!safeEq(req.headers["x-bridge-token"], config.token)) return send(401, { error: "Wrong bridge token." });
    const url = new URL(req.url, "http://bridge");
    if (req.method === "GET" && url.pathname === "/status") return send(200, { ok: true, printers: Object.keys(config.printers) });
    if (req.method === "POST" && url.pathname === "/print") {
      const p = config.printers[url.searchParams.get("printer") || "counter"];
      if (!p) return send(404, { error: "No such printer in printers.json." });
      const chunks = []; let size = 0;
      req.on("data", (c) => { size += c.length; if (size > MAX_JOB) req.destroy(); else chunks.push(c); });
      req.on("end", async () => {
        try { await sendToPrinter(p, Buffer.concat(chunks)); send(200, { ok: true, bytes: size }); }
        catch (e) { send(502, { error: e.message }); }
      });
      return;
    }
    send(404, { error: "Not found." });
  });
  return new Promise((resolve) => server.listen(config.port ?? 9123, "127.0.0.1", () => resolve(server)));
}

// ── command line ──
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const file = path.join(dir, "printers.json");
  if (!fs.existsSync(file)) {
    const example = { port: 9123, token: crypto.randomBytes(16).toString("hex"), allowedOrigins: ["https://your-dineflow-domain.com", "http://localhost:3000"],
      printers: { counter: { type: "tcp", host: "192.168.1.50", port: 9100 }, kitchen: { type: "tcp", host: "192.168.1.51", port: 9100 } } };
    fs.writeFileSync(file, JSON.stringify(example, null, 2));
    console.log(`Created ${file}. Put your printers' addresses and your DineFlow address in it, then start again.`);
    process.exit(0);
  }
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  await startBridge(config);
  console.log(`DineFlow print bridge on http://127.0.0.1:${config.port ?? 9123}  printers: ${Object.keys(config.printers).join(", ")}`);
  console.log(`Bridge token (enter it once in DineFlow → Billing → Printer): ${config.token}`);
}
