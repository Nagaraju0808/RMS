import { handler, ok } from "@/lib/api";
import { realtimeProvider } from "@/lib/realtime";
/** Tells the browser how live updates are delivered on this server (public: no secrets). */
export const GET = handler(async () => {
  const p = realtimeProvider();
  return ok({ provider: p, ...(p === "pusher" ? { key: process.env.PUSHER_KEY || process.env.NEXT_PUBLIC_PUSHER_KEY, cluster: process.env.PUSHER_CLUSTER || process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2" } : {}) });
});
