// Live events (kitchen tickets, table alerts, "food ready"…). One API, three ways to deliver:
//  - "socketio": the custom server (server.ts) is running – push over Socket.IO (self-hosted / Docker).
//  - "pusher":   Pusher Channels (hosted, instant) – set PUSHER_APP_ID/KEY/SECRET/CLUSTER.
//  - "poll":     write the event to the RealtimeEvent table; screens poll /api/public/realtime/poll (Vercel default,
//                needs nothing but the database).
import { after } from "next/server";
import { prisma } from "./db";
import { pusherPublish, pusherConfigured, toPusherChannel } from "./services/pusher";

export type LiveEvent =
  | "order:new" | "order:updated" | "kot:new" | "item:status" | "item:ready"
  | "table:updated" | "table:request" | "qr:pending" | "waitlist:updated"
  | "delivery:updated" | "feedback:low" | "stock:low";

export type RealtimeProvider = "socketio" | "pusher" | "poll";
export function realtimeProvider(): RealtimeProvider {
  const want = process.env.REALTIME_PROVIDER as RealtimeProvider | undefined;
  if (want === "pusher" && pusherConfigured()) return "pusher";
  if (want === "poll") return "poll";
  if ((globalThis as any).__io) return "socketio";
  return pusherConfigured() ? "pusher" : "poll";
}

/** Run work after the response is sent (serverless-safe); outside a request (tests, scripts) just run it. */
function background(task: () => Promise<unknown>) {
  const safe = () => task().catch((e) => console.error("live event not delivered:", (e as Error).message));
  try { after(safe); } catch { void safe(); }
}

let lastCleanup = 0;
function publish(channel: string, event: string, data: unknown) {
  const p = realtimeProvider();
  if (p === "socketio") { (globalThis as any).__io?.to(channel).emit(event, data); return; }
  if (p === "pusher") { background(() => pusherPublish(toPusherChannel(channel), event, data)); return; }
  background(async () => {
    await prisma.realtimeEvent.create({ data: { channel, event, data: (data ?? null) as any } });
    if (Date.now() - lastCleanup > 60_000) { lastCleanup = Date.now(); await prisma.realtimeEvent.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 10 * 60_000) } } }); }
  });
}
export function emitToBranch(branchId: string, event: LiveEvent, data: unknown) { publish(`branch:${branchId}`, event, data); }
export function emitToRoom(room: string, event: string, data: unknown) { publish(room, event, data); }
