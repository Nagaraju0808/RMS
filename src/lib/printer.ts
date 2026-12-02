"use client";
// Thermal printing through the DineFlow print bridge (print-bridge/ on the shop PC). Settings are per device.
export type PrinterSettings = { url: string; token: string; width: "58" | "80"; autoKot: boolean };
const KEY = "df-printer";
export function getPrinterSettings(): PrinterSettings | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v?.token ? v : null; } catch { return null; }
}
export function savePrinterSettings(p: PrinterSettings) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} }

/** Fetch ESC/POS bytes from DineFlow and hand them to the bridge. printer = "counter" (bills) or "kitchen" (KOTs). */
export async function printVia(bytesUrl: string, printer: "counter" | "kitchen", settings = getPrinterSettings()) {
  if (!settings) throw new Error("Set up the printer first (Billing → Printer settings).");
  const sep = bytesUrl.includes("?") ? "&" : "?";
  const job = await fetch(`${bytesUrl}${sep}width=${settings.width}`);
  if (!job.ok) throw new Error("Could not prepare the print.");
  let r: Response;
  try { r = await fetch(`${settings.url.replace(/\/$/, "")}/print?printer=${printer}`, { method: "POST", headers: { "x-bridge-token": settings.token }, body: await job.arrayBuffer() }); }
  catch { throw new Error("Print bridge is not running on this computer."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Printing failed.");
}
export async function bridgeStatus(settings: PrinterSettings) {
  const r = await fetch(`${settings.url.replace(/\/$/, "")}/status`, { headers: { "x-bridge-token": settings.token } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Bridge refused.");
  return d as { ok: true; printers: string[] };
}
